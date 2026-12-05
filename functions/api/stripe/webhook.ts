// functions/api/stripe/webhook.ts
import type { Env } from '../../types'
import { jsonResponse, errorResponse } from '../../utils/response'
import { verifyStripeSignature } from '../../utils/stripe'
import { activateMembershipPayment } from '../../utils/membership/membershipActivation'
import { sendRegistrationConfirmations } from '../../utils/registration/registrationEmails'
import { resolveSiteUrl } from '../../utils/site'
import { escapeHtml } from '../../utils/email'
import { sendKept } from '../../utils/mail/kept'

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
  type?: string
  data?: {
    object?: {
      /** The Checkout Session id (cs_…). */
      id?: string
      payment_intent?: string | null
      metadata?: {
        payment_id?: string
        type?: string
        member_id?: string
        registration_id?: string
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

    // Tournament entries: complete the payment and confirm the registration
    if (type === 'tournament') {
      const registrationId = session.metadata?.registration_id
      if (paymentId && registrationId) {
        const payment = await context.env.DB.prepare(
          `SELECT status FROM payments WHERE id = ?`
        ).bind(paymentId).first<{ status: string }>()

        // Idempotency guard: Stripe retries delivery, and the retry-pay flow
        // can produce multiple sessions for one payment
        if (payment && payment.status !== 'completed') {
          await context.env.DB.batch([
            context.env.DB.prepare(
              `UPDATE payments SET status = 'completed', stripe_payment_intent = ? WHERE id = ?`
            ).bind(session.payment_intent ?? null, paymentId),
            context.env.DB.prepare(
              `UPDATE registrations SET payment_status = 'paid' WHERE id = ?`
            ).bind(registrationId),
          ])
          // Inside the guard, so Stripe's retries don't send it twice.
          await sendRegistrationConfirmations(
            context.env, resolveSiteUrl(context.env, context.request), [registrationId],
          )
          await noteLatePayments(context.env, [paymentId])
        }
      }
      return jsonResponse({ received: true })
    }

    // Family / group entries: one checkout paid for several registrations.
    // Every payment row from that checkout carries the session id; settle
    // the ones not yet completed (Stripe retries, so this must be idempotent).
    if (type === 'tournament_batch') {
      if (session.id) {
        // Which entries this delivery settles — read first, so a retry
        // (where they're already settled) doesn't email anyone again.
        const pending = await context.env.DB.prepare(
          `SELECT id, reference_id FROM payments
            WHERE stripe_session_id = ? AND type = 'tournament' AND status != 'completed'`
        ).bind(session.id).all<{ id: string; reference_id: string }>()
        await context.env.DB.batch([
          context.env.DB.prepare(
            `UPDATE registrations SET payment_status = 'paid'
              WHERE id IN (SELECT reference_id FROM payments
                            WHERE stripe_session_id = ? AND type = 'tournament' AND status != 'completed')`
          ).bind(session.id),
          context.env.DB.prepare(
            `UPDATE payments SET status = 'completed', stripe_payment_intent = ?
              WHERE stripe_session_id = ? AND type = 'tournament' AND status != 'completed'`
          ).bind(session.payment_intent ?? null, session.id),
        ])
        await sendRegistrationConfirmations(
          context.env,
          resolveSiteUrl(context.env, context.request),
          (pending.results ?? []).map((r) => r.reference_id),
        )
        await noteLatePayments(context.env, (pending.results ?? []).map((r) => r.id))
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

  return jsonResponse({ received: true })
}

/**
 * Tells the organizers of each payment just recorded whose entry was
 * withdrawn, or is no longer on the site, by the time the money came in.
 *
 * The payment is still recorded, completed with its payment intent, so it can
 * be refunded from the Stripe dashboard; the withdrawn entry gets no
 * confirmation (sendRegistrationConfirmations leaves withdrawn entries out).
 * This happens when a family checkout is paid after one child withdrew: that
 * checkout is shared by the other children's entries, so it is left open on
 * a withdrawal (functions/utils/payments/staleCheckouts.ts). It also covers a
 * checkout Stripe did not close in time. The callers run this inside their
 * idempotency guards, so a retried delivery sends nothing again.
 */
async function noteLatePayments(env: Env, paymentIds: readonly string[]): Promise<void> {
  if (paymentIds.length === 0 || !env.CONTACT_EMAIL) return
  const { results } = await env.DB.prepare(
    `SELECT p.id, p.amount, r.id AS registration_id, m.full_name, t.name AS event
       FROM payments p
       LEFT JOIN registrations r ON r.id = p.reference_id
       LEFT JOIN members m ON m.id = p.member_id
       LEFT JOIN tournaments t ON t.id = r.tournament_id
      WHERE p.id IN (SELECT value FROM json_each(?)) AND p.amount > 0
        AND (r.id IS NULL OR r.withdrawn_at IS NOT NULL)
      ORDER BY p.id`,
  ).bind(JSON.stringify(paymentIds)).all<{
    id: string
    amount: number
    registration_id: string | null
    full_name: string | null
    event: string | null
  }>()
  for (const row of results ?? []) {
    if (row.registration_id) {
      const label = `${row.full_name ?? 'Player'} (${row.event ?? 'event'})`
      await sendKept(env, 'refund_note', {
        to: env.CONTACT_EMAIL,
        subject: `Paid after withdrawal: ${label}, $${row.amount}`,
        html: `<p>${escapeHtml(label)} was withdrawn before a card payment of $${row.amount} for the entry came in.</p><p>Decide on a refund in the Stripe dashboard. An admin can mark it refunded on the event's Registration tab.</p>`,
        text: `${label} was withdrawn before a card payment of $${row.amount} for the entry came in. Decide on a refund in Stripe; an admin can mark it refunded on the event's Registration tab.`,
      })
    } else {
      await sendKept(env, 'refund_note', {
        to: env.CONTACT_EMAIL,
        subject: `Paid for a removed entry: $${row.amount}`,
        html: `<p>A card payment of $${row.amount} came in for an entry that is no longer on the site (payment ${escapeHtml(row.id)}).</p><p>Decide on a refund in the Stripe dashboard. The payment stays on the site as a record.</p>`,
        text: `A card payment of $${row.amount} came in for an entry that is no longer on the site (payment ${row.id}). Decide on a refund in Stripe; the payment stays on the site as a record.`,
      })
    }
  }
}
