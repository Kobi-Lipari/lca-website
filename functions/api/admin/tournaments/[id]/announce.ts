// functions/api/admin/tournaments/[id]/announce.ts
import type { Env } from '../../../../types'
import { isObserver, isResponse, requireTournamentView } from '../../../../utils/auth'
import { canManageTournament } from '../../../../utils/admin/permissions'
import {
  errorResponse,
  handleOptions,
  jsonResponse,
  parseJsonBody,
} from '../../../../utils/response'
import { countsOf, runStartedSend, startEntrantSend } from '../../../../utils/mail/entrantSends'
import { ENTRANT_SEND_REFUSED_WORDS } from '../../../../../domain/mail/groupSendWords'
import { recordAdminAction } from '../../../../utils/admin/audit'

interface AnnounceBody {
  subject?: string
  body?: string
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const tournamentId = context.params.id as string
  const authResult = await requireTournamentView(context.request, context.env, tournamentId)
  if (isResponse(authResult)) return authResult
  // Officers see the event like an observer but don't have the mailing tools.
  // A role that only reads emails no entrants, unless the person runs this event in their own right (its director, say).
  if (isObserver(authResult.member) && !(await canManageTournament(context.env.DB, authResult.member, tournamentId))) {
    return errorResponse('Emailing entrants is limited to admins and the event\'s organizers', 403)
  }

  const body = await parseJsonBody<AnnounceBody>(context.request)
  const subject = body?.subject?.trim()
  const message = body?.body?.trim()
  if (!subject || !message) return errorResponse('subject and body are required', 400)
  if (subject.length > 200 || message.length > 10000) {
    return errorResponse('subject or body is too long', 400)
  }

  const tournament = await context.env.DB.prepare(
    'SELECT name FROM tournaments WHERE id = ?',
  ).bind(tournamentId).first<{ name: string }>()
  if (!tournament) return errorResponse('Tournament not found', 404)

  // Active entrants with real addresses: not withdrawn, not walk-in guests.
  // Both guest filters are belt-and-suspenders. A child's entry goes to the
  // parent's address as it is now, as the entry's confirmation does
  // (functions/utils/registration/registrationEmails.ts).
  const recipients = await context.env.DB.prepare(
    `SELECT DISTINCT COALESCE(g.email, m.email) AS email
     FROM registrations r
     JOIN members m ON m.id = r.member_id
     LEFT JOIN members g ON g.id = m.guardian_id
     WHERE r.tournament_id = ?
       AND r.withdrawn_at IS NULL
       AND r.waitlisted_at IS NULL
       AND m.role != 'guest'
       AND m.email NOT LIKE '%@walkin.lca.invalid'`,
  ).bind(tournamentId).all<{ email: string }>()

  // Each address once, whatever its letter case: a parent who entered three
  // children, and perhaps themselves, gets one email, not four.
  const seen = new Set<string>()
  const list: string[] = []
  for (const row of recipients.results ?? []) {
    const address = (row.email ?? '').trim()
    const key = address.toLowerCase()
    if (!address || seen.has(key)) continue
    seen.add(key)
    list.push(address)
  }
  if (list.length === 0) {
    return errorResponse('No entrants with email addresses to notify', 400)
  }

  // One row for each entrant, sent one at a time, never one blind-copied email: one address's failure stays its own,
  // and no address is shown to another. A second press while a send is going out, the same message again within a
  // few minutes, or a sixth send by the same person for the event in 24 hours is refused (../../../../utils/mail/entrantSends).
  const started = await startEntrantSend(context.env.DB, {
    tournamentId,
    startedBy: authResult.member.id,
    subject,
    body: message,
    emails: list,
  })
  if ('refused' in started) {
    return errorResponse(ENTRANT_SEND_REFUSED_WORDS[started.refused], started.refused === 'cap' ? 429 : 409)
  }

  // Paced within the mail service's rate; whatever the request cannot send in its time, the five-minute run finishes.
  const { counts } = await runStartedSend(context.env, started.id, context.request)

  await recordAdminAction(context.env.DB, authResult.member, {
    action: 'announcement_sent',
    targetLabel: tournament.name,
    detail: { tournament_id: tournamentId, subject, sent: counts.sent, failed: counts.failed, left: counts.left },
  })

  return jsonResponse(counts)
}

/** The event's last send to its entrants, with its counts and words, or null when there has been none. */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const tournamentId = context.params.id as string
  const authResult = await requireTournamentView(context.request, context.env, tournamentId)
  if (isResponse(authResult)) return authResult
  // A role that only reads emails no entrants, unless the person runs this event in their own right (its director, say).
  if (isObserver(authResult.member) && !(await canManageTournament(context.env.DB, authResult.member, tournamentId))) {
    return errorResponse('Emailing entrants is limited to admins and the event\'s organizers', 403)
  }
  const last = await context.env.DB.prepare(
    `SELECT subject, status, started_at, total, sent_count, failed_count, left_count
       FROM entrant_sends WHERE tournament_id = ? ORDER BY started_at DESC, rowid DESC LIMIT 1`,
  ).bind(tournamentId).first<{ subject: string; status: string; started_at: string; total: number; sent_count: number; failed_count: number; left_count: number }>()
  if (!last) return jsonResponse({ last: null })
  return jsonResponse({ last: { subject: last.subject, sending: last.status === 'sending', startedAt: last.started_at, ...countsOf(last) } })
}
