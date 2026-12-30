// functions/api/stripe/webhook.ts
import type { Env } from '../../types'
import { jsonResponse, errorResponse } from '../../utils/response'
import { verifyStripeSignature } from '../../utils/stripe'
import { activateMembershipPayment } from '../../utils/membership/membershipActivation'
import { sendMembershipConfirmation } from '../../utils/membership/confirmationEmail'
import { resolveSiteUrl } from '../../utils/site'
import { settleFamilyCheckout, settleSingleCheckout } from '../../utils/payments/settleTournament'
import { releaseHouseholdOrder, settleHouseholdOrder } from '../../utils/registration/householdOrders'
import { isReturnEvent, noteMoneyReturned, type ReturnedObject } from '../../utils/payments/moneyReturned'
import { isRefundEvent, recordRefund, type RefundObject } from '../../utils/payments/stripeRefunds'

/**
 * The answer to a delivery that could not be recorded yet: a payment row
 * moved while it was being settled, or a family checkout's lines could not
 * be read. Stripe delivers an event again after an answer that is not 2xx.
 */
export const NOT_RECORDED_YET = 'The payment could not be recorded yet. Please send it again.'

/** Re-exported so the route keeps its published surface; the implementation
 *  now lives with the activation logic that uses it. */
export { renewalExpiry } from '../../utils/membership/membershipActivation'

/**
 * The part of a Stripe event this handler reads.
 *
 * Deliberately narrow rather than a full Stripe type: everything here is
 * optional because it arrives from the network, and writing it out is what
 * forces the metadata lookups below to be guarded instead of assumed.
 */
interface StripeWebhookEvent {
  /** The event's own id (evt_…), recorded once an order is settled. */
  id?: string
  type?: string
  data?: {
    object?: {
      /** The Checkout Session id (cs_…). */
      id?: string
      payment_intent?: string | null
      /** 'paid' once the money is in; 'unpaid' for a payment (a bank debit) that is still on its way. */
      payment_status?: string
      /** What the checkout charged, in cents. */
      amount_total?: number | null
      metadata?: {
        payment_id?: string
        type?: string
        member_id?: string
        registration_id?: string
        order_id?: string
      }
    }
  }
}

/** What settling one paid checkout came to: done (or nothing to do), or not recorded yet, which Stripe is asked to send again. */
type PaidOutcome = 'ok' | 'retry'

/**
 * Settles a checkout Stripe says is paid, by its type. Reached from "checkout completed" when the money is already
 * in, and from "async payment succeeded" when a payment that was still on its way (a bank debit) has now come in, so
 * every type is settled by the same code whichever event brought it. Each settle function is idempotent, so the two
 * events, or a retry of either, never settle a checkout twice.
 */
async function settlePaidCheckout(
  context: Parameters<PagesFunction<Env>>[0],
  event: StripeWebhookEvent,
  session: NonNullable<NonNullable<StripeWebhookEvent['data']>['object']>,
): Promise<PaidOutcome> {
  const paymentId = session.metadata?.payment_id
  const type = session.metadata?.type
  const paymentIntent = session.payment_intent ?? null

  // Donations: mark the payment completed, no other records to update
  if (type === 'donation') {
    if (paymentId) {
      await context.env.DB.prepare(
        `UPDATE payments SET status = 'completed', stripe_payment_intent = ? WHERE id = ?`
      ).bind(paymentIntent, paymentId).run()
    }
    return 'ok'
  }

  // What the checkout charged, checked against what each row is due now
  // (functions/utils/payments/settleTournament.ts). An event without it is
  // settled as each row stands.
  const chargedCents = typeof session.amount_total === 'number' && Number.isInteger(session.amount_total)
    ? session.amount_total
    : null

  // Tournament entries: complete the payment and confirm the registration.
  // Stripe retries delivery, and Pay now can make several checkouts for one
  // payment, so a payment already recorded is left alone.
  if (type === 'tournament') {
    const registrationId = session.metadata?.registration_id
    if (paymentId && registrationId) {
      return settleSingleCheckout(context.env, resolveSiteUrl(context.env, context.request), {
        paymentId, registrationId, paymentIntent, chargedCents,
      })
    }
    return 'ok'
  }

  // Family / group entries: one checkout paid for several registrations.
  // Every payment row from that checkout carries the session id; each one
  // not yet completed is settled, once (Stripe retries).
  if (type === 'tournament_batch') {
    if (session.id) {
      return settleFamilyCheckout(context.env, resolveSiteUrl(context.env, context.request), {
        sessionId: session.id, paymentIntent, chargedCents,
      })
    }
    return 'ok'
  }

  // A household order: one payment for entries and memberships together. Settled whether or not the household
  // checkout is on: the switch gates making orders, never money that was already taken for one.
  if (type === 'household_order') {
    const orderId = session.metadata?.order_id
    if (orderId) {
      return settleHouseholdOrder(context.env, resolveSiteUrl(context.env, context.request), {
        orderId, paymentIntent, chargedCents, eventId: event.id ?? null,
      })
    }
    return 'ok'
  }

  // Memberships: activate the member on successful payment.
  // Explicit type check so unknown types no-op safely.
  if (type === 'membership') {
    const memberId = session.metadata?.member_id
    if (!paymentId || !memberId) return 'ok'

    // Idempotency, and the race against the success page, are both
    // handled by the conditional claim inside this.
    const activation = await activateMembershipPayment(context.env.DB, { paymentId, memberId, paymentIntent })
    if (activation === 'activated') await sendMembershipConfirmation(context.env, resolveSiteUrl(context.env, context.request), paymentId)
  }
  return 'ok'
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const signature = context.request.headers.get('stripe-signature')
  const rawBody = await context.request.text()

  if (!signature || !(await verifyStripeSignature(rawBody, signature, context.env.STRIPE_WEBHOOK_SECRET))) {
    return errorResponse('Invalid signature', 400)
  }

  const event = JSON.parse(rawBody) as StripeWebhookEvent

  // A finished checkout, and a delayed payment that has now come in. Only a checkout Stripe says is paid settles
  // anything, whatever its type: "completed" also arrives for a payment still on its way (a bank debit, if one is ever
  // turned on in the dashboard), and that one settles when checkout.session.async_payment_succeeded says it is paid.
  // A completed-checkout event with no session object is not something we can act on; it is acknowledged so Stripe
  // stops retrying rather than inviting the same malformed delivery back.
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const session = event.data?.object
    if (!session || session.payment_status !== 'paid') return jsonResponse({ received: true })
    const outcome = await settlePaidCheckout(context, event, session)
    if (outcome === 'retry') return errorResponse(NOT_RECORDED_YET, 503)
    return jsonResponse({ received: true })
  }

  // A household order's checkout that lapsed unpaid, or whose delayed payment failed: its entries and membership
  // payments are given back. Any other checkout that lapsed or failed leaves its rows pending, as they were, so Pay
  // now still asks for the fee.
  if (event.type === 'checkout.session.expired' || event.type === 'checkout.session.async_payment_failed') {
    const lapsed = event.data?.object
    if (lapsed?.metadata?.type === 'household_order' && lapsed.metadata.order_id) {
      await releaseHouseholdOrder(context.env.DB, lapsed.metadata.order_id, 'expired')
    }
  }

  // Money that went back, or may: a refund made in the Stripe dashboard, or a cardholder's dispute. The organizers
  // are told, and an entry whose whole charge went back is marked refunded (functions/utils/payments/moneyReturned.ts).
  if (isReturnEvent(event.type)) {
    const object = event.data?.object as ReturnedObject | undefined
    if (object) await noteMoneyReturned(context.env, event.type, event.id ?? null, object)
  }

  // Each refund itself, for the Money page (functions/utils/payments/stripeRefunds.ts).
  if (isRefundEvent(event.type)) {
    const refund = event.data?.object as RefundObject | undefined
    if (refund) await recordRefund(context.env.DB, refund)
  }

  return jsonResponse({ received: true })
}
