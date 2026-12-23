// functions/api/tournaments/[id]/payment-check.ts
//
// POST /api/tournaments/:id/payment-check: the event page calls this when a
// payer comes back from Stripe (?payment=success), before it reads the event,
// so an entry that was paid shows as paid even when the webhook has not come.
//
// It asks Stripe only about the caller's own unpaid entries in this event and
// their children's (the people the caller may pay for), and settles a checkout
// Stripe says is paid exactly as the webhook would
// (functions/utils/payments/reconcileTournament.ts). It answers how many
// checkouts it looked at and how many were recorded; the page then reads the
// event as usual. Never cached.
import type { Env } from '../../../types'
import { isResponse, requireAuthedMember } from '../../../utils/auth'
import { handleOptions, jsonResponse } from '../../../utils/response'
import { limit } from '../../../utils/rateLimit'
import { resolveSiteUrl } from '../../../utils/site'
import { pendingTournamentCheckouts, reconcileTournamentCheckouts } from '../../../utils/payments/reconcileTournament'

/** The most of the caller's checkouts one return asks about: a parent with several children's entries is the most. */
const OWN_LIMIT = 10

/** How many times one member's returns are looked up in an hour. */
export const CHECKS_AN_HOUR = 30

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const tournamentId = context.params.id as string

  // Past the hour's count the page is answered as if nothing were waiting; the webhook still records a payment.
  const counted = await limit(context.env, context.request, 'tournaments/payment-check', { perHour: CHECKS_AN_HOUR, key: authed.member.id })
  if (!counted.ok && counted.status === 429) return jsonResponse({ checked: 0, settled: 0 }, 200, { 'Cache-Control': 'private, no-store' })

  const { results } = await context.env.DB.prepare(
    `SELECT r.id FROM registrations r JOIN members m ON m.id = r.member_id
      WHERE r.tournament_id = ? AND r.payment_status = 'pending'
        AND (r.member_id = ? OR m.guardian_id = ?)`,
  ).bind(tournamentId, authed.member.id, authed.member.id).all<{ id: string }>()
  const registrationIds = (results ?? []).map((r) => r.id)

  const sessions = await pendingTournamentCheckouts(context.env.DB, { registrationIds, limit: OWN_LIMIT })
  const report = await reconcileTournamentCheckouts(
    context.env, resolveSiteUrl(context.env, context.request), sessions,
  )
  return jsonResponse(
    { checked: report.checked, settled: report.settled },
    200,
    { 'Cache-Control': 'private, no-store' },
  )
}
