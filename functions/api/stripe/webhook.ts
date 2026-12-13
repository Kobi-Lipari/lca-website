// functions/api/stripe/webhook.ts
import type { Env } from '../../types'
import { jsonResponse, errorResponse } from '../../utils/response'
import { verifyStripeSignature } from '../../utils/stripe'
import { activateMembershipPayment } from '../../utils/membership/membershipActivation'
import { resolveSiteUrl } from '../../utils/site'
import { settleFamilyCheckout, settleSingleCheckout } from '../../utils/payments/settleTournament'
import { releaseHouseholdOrder, settleHouseholdOrder } from '../../utils/registration/householdOrders'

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

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const signature = context.request.headers.get('stripe-signature')
  const rawBody = await context.request.text()

  if (!signature || !(await verifyStripeSignature(rawBody, signature, context.env.STRIPE_WEBHOOK_SECRET))) {
    return errorResponse('Invalid signature', 400)
  }

  const event = JSON.parse(rawBody) as StripeWebhookEvent

  if (event.type === 'checkout.session.completed') {
    const session = event.data?.object
    // A completed-checkout event with no session object is not something we
    // can act on. Acknowledge it so Stripe stops retrying rather than
    // throwing and inviting the same malformed delivery back.
    if (!session) return jsonResponse({ received: true })
    const paymentId = session.metadata?.payment_id
    const type = session.metadata?.type

    // Donations: mark the payment completed, no other records to update
    if (type === 'donation') {
      if (paymentId) {
        await context.env.DB.prepare(
          `UPDATE payments SET status = 'completed', stripe_payment_intent = ? WHERE id = ?`
        ).bind(session.payment_intent ?? null, paymentId).run()
      }
      return jsonResponse({ received: true })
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
        const outcome = await settleSingleCheckout(context.env, resolveSiteUrl(context.env, context.request), {
          paymentId, registrationId, paymentIntent: session.payment_intent ?? null, chargedCents,
        })
        if (outcome === 'retry') return errorResponse(NOT_RECORDED_YET, 503)
      }
      return jsonResponse({ received: true })
    }

    // Family / group entries: one checkout paid for several registrations.
    // Every payment row from that checkout carries the session id; each one
    // not yet completed is settled, once (Stripe retries).
    if (type === 'tournament_batch') {
      if (session.id) {
        const outcome = await settleFamilyCheckout(context.env, resolveSiteUrl(context.env, context.request), {
          sessionId: session.id, paymentIntent: session.payment_intent ?? null, chargedCents,
        })
        if (outcome === 'retry') return errorResponse(NOT_RECORDED_YET, 503)
      }
      return jsonResponse({ received: true })
    }

    // A household order: one payment for entries and memberships together. Settled whether or not the household
    // checkout is on: the switch gates making orders, never money that was already taken for one. Only a payment
    // Stripe says is paid settles it; one still on its way waits for checkout.session.async_payment_succeeded.
    if (type === 'household_order') {
      const orderId = session.metadata?.order_id
      if (orderId && session.payment_status === 'paid') {
        const outcome = await settleHouseholdOrder(context.env, resolveSiteUrl(context.env, context.request), {
          orderId, paymentIntent: session.payment_intent ?? null, chargedCents, eventId: event.id ?? null,
        })
        if (outcome === 'retry') return errorResponse(NOT_RECORDED_YET, 503)
      }
      return jsonResponse({ received: true })
    }

    // Memberships: activate the member on successful payment.
    // Explicit type check so unknown types no-op safely.
    if (type === 'membership') {
      const memberId = session.metadata?.member_id
      if (!paymentId || !memberId) {
        return jsonResponse({ received: true })
      }

      // Idempotency, and the race against the success page, are both
      // handled by the conditional claim inside this.
      await activateMembershipPayment(context.env.DB, {
        paymentId,
        memberId,
        paymentIntent: session.payment_intent ?? null,
      })
    }
  }

  // A household order's checkout that lapsed unpaid, or whose delayed payment failed: its entries and membership
  // payments are given back.
  if (event.type === 'checkout.session.expired' || event.type === 'checkout.session.async_payment_failed') {
    const lapsed = event.data?.object
    if (lapsed?.metadata?.type === 'household_order' && lapsed.metadata.order_id) {
      await releaseHouseholdOrder(context.env.DB, lapsed.metadata.order_id, 'expired')
    }
  }

  // A household order whose delayed payment has now come in settles as a paid one does.
  if (event.type === 'checkout.session.async_payment_succeeded') {
    const late = event.data?.object
    if (late?.metadata?.type === 'household_order' && late.metadata.order_id) {
      const outcome = await settleHouseholdOrder(context.env, resolveSiteUrl(context.env, context.request), {
        orderId: late.metadata.order_id,
        paymentIntent: late.payment_intent ?? null,
        chargedCents: typeof late.amount_total === 'number' && Number.isInteger(late.amount_total) ? late.amount_total : null,
        eventId: event.id ?? null,
      })
      if (outcome === 'retry') return errorResponse(NOT_RECORDED_YET, 503)
    }
  }

  return jsonResponse({ received: true })
}
