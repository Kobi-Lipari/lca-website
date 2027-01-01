// functions/api/registrations/[id]/pay.ts
import type { Env } from '../../../types'
import {
  isResponse,
  requireAuthedMember,
  requireTournamentManager,
} from '../../../utils/auth'
import { canActFor } from '../../../utils/family'
import { createCheckoutSession } from '../../../utils/stripe'
import { errorResponse, handleOptions, jsonResponse } from '../../../utils/response'
import { markCheckoutStarted } from '../../../utils/payments/checkoutStarted'
import { expireCheckoutsLater, madeByFamilyCheckout } from '../../../utils/payments/staleCheckouts'
import { pauseRefusal } from '../../../utils/pauses'
import { eventIsCancelled } from '../../../utils/events/cancelColumn'
import { CANCELLED_REFUSALS } from '../../../../domain/events/cancelled'
import { noPlaceFor } from '../../../utils/registration/seats'
import { membershipRefusal } from '../../../utils/registration/membershipGate'

/** Pay now for an entry that was removed while its checkout was being made. */
export const ENTRY_GONE = 'This entry is no longer on the site, so nothing can be paid for it.'

/** Pay now for an entry that has been withdrawn. */
export const WITHDRAWN = 'This entry has been withdrawn, so nothing is due for it. Ask the tournament director to reinstate it first.'

/** Pay now for an entry that belongs to a household order that is waiting for payment or being checked. */
export const IN_ORDER = 'This entry is part of a household order. Pay for it with the order, or cancel the order first.'

/** Pay now for an entry that holds no place in an event that has since filled. */
export const FULL_TO_PAY = 'This tournament is full now, so no payment was started and nothing was charged. Ask the tournament director about a spot.'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const registrationId = context.params.id as string

  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed

  const registration = await context.env.DB.prepare(
    'SELECT * FROM registrations WHERE id = ?',
  ).bind(registrationId).first<{
    id: string
    tournament_id: string
    member_id: string
    section: string
    payment_status: string
    withdrawn_at: string | null
  }>()

  if (!registration) return errorResponse('Registration not found', 404)

  // A parent acts for their children's entries as if they were their own.
  const isOwner = await canActFor(context.env.DB, authed.member.id, registration.member_id)
  if (!isOwner) {
    const managerResult = await requireTournamentManager(
      context.request,
      context.env,
      registration.tournament_id,
    )
    if (isResponse(managerResult)) return errorResponse('Forbidden', 403)
  }

  // A cancelled event takes no money: no payment page is started or handed back, whatever the entry still shows.
  if (await eventIsCancelled(context.env.DB, registration.tournament_id)) return errorResponse(CANCELLED_REFUSALS.pay, 409)

  if (registration.payment_status !== 'pending') {
    return errorResponse('This registration does not have a pending payment', 400)
  }

  // A withdrawn entry is not playing, so nothing is due for it until it is reinstated.
  if (registration.withdrawn_at) return errorResponse(WITHDRAWN, 409)

  // An entry in a household order is paid through its order, once: a second checkout would charge it twice.
  // A lagging migration (no orders table yet) means no order holds it.
  const inOrder = await context.env.DB.prepare(
    `SELECT o.id, o.status, o.payer_member_id FROM registration_order_lines l JOIN registration_orders o ON o.id = l.order_id
      WHERE l.registration_id = ? AND l.kind = 'entry' AND o.status IN ('pending', 'review') LIMIT 1`,
  ).bind(registrationId).first<{ id: string; status: string; payer_member_id: string }>().catch(() => null)
  // Whoever made the order is sent back to it, where it can be paid or cancelled; it is the only way back to an order
  // whose payment page was closed.
  if (inOrder && inOrder.status === 'pending' && inOrder.payer_member_id === authed.member.id) {
    const { origin } = new URL(context.request.url)
    return jsonResponse({ paymentUrl: `${origin}/tournaments/${registration.tournament_id}/register?order=${encodeURIComponent(inOrder.id)}` })
  }
  if (inOrder) return errorResponse(IN_ORDER, 409)

  // Amount comes from the payment row, not recomputed from the section —
  // this automatically honors any fee reconciliation from a section change.
  const payment = await context.env.DB.prepare(
    `SELECT id, amount, status FROM payments
     WHERE reference_id = ? AND type = 'tournament'`,
  ).bind(registrationId).first<{ id: string; amount: number; status: string }>()

  if (!payment) return errorResponse('No payment record found for this registration', 404)
  if (payment.status === 'completed') {
    return errorResponse('This payment has already been completed', 400)
  }
  if (payment.amount <= 0) {
    return errorResponse('No payment is due for this registration', 400)
  }

  const tournament = await context.env.DB.prepare(
    'SELECT name FROM tournaments WHERE id = ?',
  ).bind(registration.tournament_id).first<{ name: string }>()

  if (!tournament) return errorResponse('Tournament not found', 404)

  // An unpaid online entry takes no place (utils/registration/seats.ts), so the event may have filled since it was
  // made: then no payment page is started. One that already takes a place can always be paid.
  if (await noPlaceFor(context.env.DB, registration.tournament_id, registrationId)) return errorResponse(FULL_TO_PAY, 409)

  // The player's own side pays an entry only with the membership the event asks for (joinAndEnter). A manager
  // taking a payment is not held: directors may enter anyone.
  if (isOwner) {
    const event = await context.env.DB.prepare('SELECT * FROM tournaments WHERE id = ?')
      .bind(registration.tournament_id).first<{ date: string; club_id: string | null; requires_lca_membership: number | null }>()
    const noMembership = event && await membershipRefusal(context.env.DB, event, [registration.member_id], authed.member.id)
    if (noMembership) return noMembership
  }

  // Online payments paused on Admin (sitePauses): no checkout is started and nothing is written.
  const paused = await pauseRefusal(context.env.DB, 'paymentsPaused')
  if (paused) return paused

  // The checkout is marked as begun before Stripe is asked, so an LCA admin's member delete that comes while Stripe
  // answers sees a payment in progress and waits (functions/api/admin/members/[id].ts).
  await markCheckoutStarted(context.env.DB, [payment.id])

  const origin = new URL(context.request.url).origin
  try {
    const session = await createCheckoutSession(context.env.STRIPE_SECRET_KEY, {
      productName: `${tournament.name} — ${registration.section} entry`,
      amountUsd: payment.amount,
      successUrl: `${origin}/tournaments/${registration.tournament_id}?payment=success`,
      cancelUrl: `${origin}/tournaments/${registration.tournament_id}?payment=cancelled`,
      clientReferenceId: payment.id,
      metadata: {
        type: 'tournament',
        payment_id: payment.id,
        registration_id: registrationId,
        member_id: registration.member_id,
      },
    })

    // The row is pointed at this checkout, and the one it pointed at before
    // is closed, so an entry has one open checkout of its own: a later
    // withdrawal or reprice closes the checkout the payer was last sent to.
    //
    // A family checkout is the exception. It settles every row that carries
    // its session id (functions/api/stripe/webhook.ts), so a row on one keeps
    // it, or the entry would stay pending when the family checkout is paid,
    // and it stays open for the other entries on it. A row is on one when
    // another row shares its session id, or when the entry was written by a
    // family checkout (madeByFamilyCheckout). The session made here settles
    // through its own metadata (payment_id, registration_id), so it needs no
    // pointer on such a row. A row with no checkout on record (a waitlist
    // offer, an unpaid walk-in) gets this one either way.
    //
    // The row is written only while the entry is still there and the row
    // still has its member: a member delete that went through before the
    // mark leaves nothing to pay for, and the payer is not sent to the
    // checkout. Both statements run in one batch, so the session read is the
    // one the write replaces.
    const familyEntry = madeByFamilyCheckout(registrationId, registration.tournament_id) ? 1 : 0
    const onFamily = `(?4 = 1 OR EXISTS (SELECT 1 FROM payments o WHERE o.stripe_session_id = payments.stripe_session_id AND o.id <> payments.id))`
    const live = 'id = ?1 AND member_id IS NOT NULL AND EXISTS (SELECT 1 FROM registrations WHERE id = ?3)'
    const [before, written] = await context.env.DB.batch([
      context.env.DB.prepare(
        `SELECT stripe_session_id AS previous, ${onFamily} AS family FROM payments WHERE ${live}`,
      ).bind(payment.id, session.id, registrationId, familyEntry),
      context.env.DB.prepare(
        `UPDATE payments SET stripe_session_id = CASE WHEN ${onFamily} THEN COALESCE(stripe_session_id, ?2) ELSE ?2 END
          WHERE ${live}`,
      ).bind(payment.id, session.id, registrationId, familyEntry),
    ])
    if (!written.meta.changes) {
      // The checkout made above is never handed out; it is closed too.
      expireCheckoutsLater(context, [session.id])
      return errorResponse(ENTRY_GONE, 409)
    }
    const replaced = (before.results as Array<{ previous: string | null; family: number }>)[0]
    if (replaced && !replaced.family && replaced.previous && replaced.previous !== session.id) {
      expireCheckoutsLater(context, [replaced.previous])
    }

    return jsonResponse({ paymentUrl: session.url })
  } catch (err) {
    console.error('Stripe session creation failed:', err)
    // 424, not 502: on the live domain the host puts its own page in place of a 502, and these words would be lost (decision 84).
    return errorResponse('Could not start the payment process. Please try again.', 424)
  }
}
