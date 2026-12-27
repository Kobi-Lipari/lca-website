// functions/api/admin/tournaments/[id]/registration.ts
import type { Env, TournamentRow } from '../../../../types'
import { isResponse, requireTournamentManager } from '../../../../utils/auth'
import { recordAdminAction } from '../../../../utils/admin/audit'
import { notifyRegistrationOpen } from '../../../../utils/registration/registrationOpenNotify'
import {
  errorResponse,
  handleOptions,
  jsonResponse,
  parseBody,
} from '../../../../utils/response'
import { getDb } from '../../../../db/client'
import { loadSections, toTournamentResponse } from '../../../../utils/events/sectionsRepo'
import { loadSchedules } from '../../../../utils/events/schedulesRepo'
import { registrationSettingsRequestSchema } from '../../../../../domain/contracts/events'
import { WAITING_FOR_APPROVAL, mayList, type ApprovalEvent } from '../../../../../domain/events/approval'
import { CANCEL_WORDS, isCancelled } from '../../../../../domain/events/cancel'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const tournamentId = context.params.id as string

  const authResult = await requireTournamentManager(context.request, context.env, tournamentId)
  if (isResponse(authResult)) return authResult

  const body = await parseBody(context.request, registrationSettingsRequestSchema)
  if (isResponse(body)) return body

  const tournament = await context.env.DB.prepare(
    'SELECT * FROM tournaments WHERE id = ?',
  ).bind(tournamentId).first<{ registration_status: string; name: string; cancelled_at?: string | null }>()

  if (!tournament) return errorResponse('Tournament not found', 404)

  // Entry opens only once LCA has approved an event that waits for it, as its listing does; nothing is written.
  if (body.registration_status === 'open' && !mayList(tournament as unknown as ApprovalEvent)) {
    return errorResponse(WAITING_FOR_APPROVAL, 409)
  }

  // A cancelled event takes no entries: a save that would open its registration, or put it back to draft, from where
  // it opens by itself at its opening time, is refused until the event is restored, and nothing is written. The row
  // is read whole, so a database migration 0113 has not reached has no such key and holds nothing back.
  if (isCancelled(tournament.cancelled_at) && body.registration_status !== undefined && body.registration_status !== 'closed') {
    return errorResponse(CANCEL_WORDS.registrationHeld, 409)
  }

  await context.env.DB.prepare(
    `UPDATE tournaments SET
      registration_status = COALESCE(?, registration_status),
      registration_opens_at = CASE WHEN ? IS NOT NULL THEN ? ELSE registration_opens_at END,
      reminder_1_days_before = COALESCE(?, reminder_1_days_before),
      reminder_1_enabled = COALESCE(?, reminder_1_enabled),
      reminder_2_days_before = COALESCE(?, reminder_2_days_before),
      reminder_2_enabled = COALESCE(?, reminder_2_enabled)
     WHERE id = ?`,
  ).bind(
    body.registration_status ?? null,
    body.registration_opens_at !== undefined ? 1 : null,
    body.registration_opens_at ?? null,
    body.reminder_1_days_before ?? null,
    body.reminder_1_enabled !== undefined ? (body.reminder_1_enabled ? 1 : 0) : null,
    body.reminder_2_days_before ?? null,
    body.reminder_2_enabled !== undefined ? (body.reminder_2_enabled ? 1 : 0) : null,
    tournamentId,
  ).run()

  const updated = await context.env.DB.prepare(
    'SELECT * FROM tournaments WHERE id = ?',
  ).bind(tournamentId).first<TournamentRow>()
  if (!updated) return errorResponse('Tournament not found', 404)

  // Fire the registration-open notification only on the transition INTO
  // 'open' — never on a re-save of an already-open tournament. Runs via
  // waitUntil so a slow batch of subscriber emails doesn't hold up the
  // admin's save request.
  const wasOpen = tournament.registration_status === 'open'
  const isNowOpen = body.registration_status === 'open'
  if (!wasOpen && isNowOpen) {
    // The counts go to the activity log in plain words, once the send is over; nothing is written when nobody was waiting.
    context.waitUntil(notifyRegistrationOpen(context.env, tournamentId, tournament.name).then(async (tally) => {
      if (tally.sent + tally.failed + tally.left === 0) return
      await recordAdminAction(context.env.DB, authResult.member, {
        action: 'registration_open_emailed',
        targetLabel: tournament.name,
        detail: { tournament_id: tournamentId, sent: tally.sent, failed: tally.failed, left: tally.left },
      })
    }))
  }

  // The page reloads the event after saving and reads nothing from this
  // answer; it is the tournament as every endpoint answers it.
  const db = getDb(context.env.DB)
  return jsonResponse({ tournament: toTournamentResponse(updated, await loadSections(db, tournamentId), await loadSchedules(db, tournamentId)) })
}
