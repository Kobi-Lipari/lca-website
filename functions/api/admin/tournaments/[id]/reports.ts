// functions/api/admin/tournaments/[id]/reports.ts
//
// The director's Reported results queue (WS07, resultReports): the open reports of an event, oldest first, with the
// board, both names and whether the other player reported something different. Only whoever requireTournamentManager
// admits for the event. Private and no-store; 404 after the guard while RESULT_REPORTS_ON is unset.
import type { Env } from '../../../../types'
import { isResponse, requireTournamentManager } from '../../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse } from '../../../../utils/response'
import { REPORT_NOT_FOUND, RESULT_REPORTS_ON } from '../../../../utils/live/reports'
import type { ReportQueueResponse } from '../../../../../domain/contracts/resultReports'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

interface QueueRow {
  id: number
  game_id: string
  round: number
  board: number
  section: string
  reporter_side: 'white' | 'black'
  result: ReportQueueResponse['reports'][number]['result']
  reported_at: string
  white_name: string | null
  black_name: string | null
  reporter_name: string | null
  other_result: string | null
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const tournamentId = String(context.params.id)
  // The guard comes first, as on every handler of Admin (test/integration/media-manager-reach.test.ts sweeps them),
  // so only a director or admin is ever told the page is not there yet.
  const authed = await requireTournamentManager(context.request, context.env, tournamentId)
  if (isResponse(authed)) return authed
  if (!RESULT_REPORTS_ON) return errorResponse(REPORT_NOT_FOUND, 404)

  const found = await context.env.DB.prepare(
    `SELECT r.id, r.game_id, g.round, g.board, g.section, r.reporter_side, r.result, r.reported_at,
            w.full_name AS white_name, b.full_name AS black_name, p.full_name AS reporter_name,
            (SELECT o.result FROM result_reports o
              WHERE o.game_id = r.game_id AND o.status = 'open' AND o.reporter_member_id <> r.reporter_member_id
              ORDER BY o.id DESC LIMIT 1) AS other_result
     FROM result_reports r
     JOIN tournament_games g ON g.id = r.game_id
     LEFT JOIN members w ON w.id = g.white_member_id
     LEFT JOIN members b ON b.id = g.black_member_id
     LEFT JOIN members p ON p.id = r.reporter_member_id
     WHERE r.tournament_id = ? AND r.status = 'open'
     ORDER BY r.reported_at, r.id`,
  )
    .bind(tournamentId)
    .all<QueueRow>()

  const reports = found.results.map((r) => ({
    id: r.id,
    gameId: r.game_id,
    round: r.round,
    board: r.board,
    section: r.section,
    whiteName: r.white_name ?? '',
    blackName: r.black_name ?? '',
    reporterName: r.reporter_name ?? '',
    reporterSide: r.reporter_side,
    result: r.result,
    reportedAt: r.reported_at,
    disagrees: r.other_result !== null && r.other_result !== r.result,
  }))
  const answer: ReportQueueResponse = { reports, total: reports.length }
  return jsonResponse(answer, 200, { 'Cache-Control': 'private, no-store' })
}
