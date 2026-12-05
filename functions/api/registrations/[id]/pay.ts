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

/** Pay now for an entry that was removed while its checkout was being made. */
export const ENTRY_GONE = 'This entry is no longer on the site, so nothing can be paid for it.'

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

  if (registration.payment_status !== 'pending') {
    return errorResponse('This registration does not have a pending payment', 400)
  }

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

    // A row with no checkout on record (a waitlist offer, an unpaid walk-in)
    // gets this one. A row already tied to a checkout keeps it: a family
    // checkout settles every row that carries its session id
    // (functions/api/stripe/webhook.ts), so pointing the row at this session
    // would leave the entry pending when the family checkout is paid. The
    // session made here settles through its own metadata (payment_id,
    // registration_id), so it needs no pointer on the row.
    //
    // The row is written only while the entry is still there and the row
    // still has its member: a member delete that went through before the
    // mark leaves nothing to pay for, and the payer is not sent to the
    // checkout. The COALESCE keeps the statement matching a row that already
    // has a session, so that guard is the only thing that refuses here.
    const written = await context.env.DB.prepare(
      `UPDATE payments SET stripe_session_id = COALESCE(stripe_session_id, ?)
        WHERE id = ? AND member_id IS NOT NULL AND EXISTS (SELECT 1 FROM registrations WHERE id = ?)`,
    ).bind(session.id, payment.id, registrationId).run()
    if (!written.meta.changes) return errorResponse(ENTRY_GONE, 409)

    return jsonResponse({ paymentUrl: session.url })
  } catch (err) {
    console.error('Stripe session creation failed:', err)
    // 424, not 502: on the live domain the host puts its own page in place of a 502, and these words would be lost (decision 84).
    return errorResponse('Could not start the payment process. Please try again.', 424)
  }
}
