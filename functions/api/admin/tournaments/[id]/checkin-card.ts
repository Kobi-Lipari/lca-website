// functions/api/admin/tournaments/[id]/checkin-card.ts
//
// POST /api/admin/tournaments/:id/checkin-card { token } (memberCardQr): the
// console's scan of a member's card. A tournament manager of this event only
// (requireTournamentManager). The token is read first, for its signature, its
// purpose ('member-card') and its expiry; nothing is looked up for a token
// that fails, and all three failures that are not an expiry read alike. Then
// the member's active entry in THIS event is marked checked in, once: a second
// scan finds it already done and changes nothing. A member with no active entry
// in this event gets one 404 that names no one. What comes back is a name and a
// membership status and nothing else a manager does not already hold for a
// player of their event. While MEMBER_CARD_QR_ON is unset it answers 404 before
// it reads anything.
import type { Env } from '../../../../types'
import { hasActiveMembershipOn } from '../../../../../domain/membership/requirement'
import { scanDay } from '../../../../../domain/scanner/scanDay'
import { checkInCardRequestSchema } from '../../../../../domain/contracts/memberCard'
import { isResponse, requireTournamentManager } from '../../../../utils/auth'
import { MEMBER_CARD_QR_ON } from '../../../../utils/memberCard'
import { readMemberCardToken } from '../../../../utils/memberCardToken'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

function noStore(response: Response): Response {
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

interface EntryRow {
  id: string
  checked_in_at: string | null
  full_name: string
  membership_status: string
  membership_expiry: string | null
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  if (!MEMBER_CARD_QR_ON) return noStore(errorResponse('Not found', 404))
  const tournamentId = context.params.id as string
  const authed = await requireTournamentManager(context.request, context.env, tournamentId)
  if (isResponse(authed)) return noStore(authed)

  const body = await parseBody(context.request, checkInCardRequestSchema)
  if (isResponse(body)) return noStore(body)

  const now = new Date()
  const read = await readMemberCardToken(context.env, body.token.trim(), now)
  if (!read.ok) {
    if (read.reason === 'expired') return noStore(errorResponse('This card has expired. Ask the member to open their card again.', 400))
    if (read.reason === 'key_missing') return noStore(errorResponse('Cards cannot be read right now.', 503))
    return noStore(errorResponse('This is not a valid LCA card.', 400))
  }

  const entry = await context.env.DB.prepare(
    `SELECT r.id, r.checked_in_at, m.full_name, m.membership_status, m.membership_expiry
       FROM registrations r JOIN members m ON m.id = r.member_id
      WHERE r.tournament_id = ? AND r.member_id = ? AND r.withdrawn_at IS NULL AND r.waitlisted_at IS NULL
      ORDER BY r.id LIMIT 1`,
  ).bind(tournamentId, read.memberId).first<EntryRow>()
  if (!entry) return noStore(errorResponse('This member has no entry in this event.', 404))

  // Only an entry not yet checked in is written, and by the same statement that tests it, so two scans at once change one row once.
  const written = await context.env.DB.prepare(
    `UPDATE registrations SET checked_in_at = ?
      WHERE tournament_id = ? AND member_id = ? AND withdrawn_at IS NULL AND waitlisted_at IS NULL AND checked_in_at IS NULL`,
  ).bind(now.toISOString(), tournamentId, read.memberId).run()

  const active = hasActiveMembershipOn(entry, scanDay(now))
  return noStore(jsonResponse({
    name: entry.full_name,
    membership: active ? 'active' : entry.membership_status === 'none' ? 'none' : 'expired',
    alreadyHere: (written.meta.changes ?? 0) === 0,
  }))
}
