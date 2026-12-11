// functions/api/tournaments/[id]/games/[gameId]/report.ts
//
// A player's report of a game's result (WS07, resultReports). GET reads the caller's view of the game's reports and
// POST sends or changes one. Only the signed-in White or Black player of the game, or a parent of one of them (a
// profile whose guardian_id is theirs), may use either, and anyone else gets 403; the round must be published and started, and no director's result may exist
// yet (409). A report never writes tournament_games, so no public answer moves. Private and no-store. While
// RESULT_REPORTS_ON is unset both methods answer 404 before reading anything.
import type { Env } from '../../../../../types'
import { isResponse, requireAuthedMember } from '../../../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../../../utils/response'
import { limit } from '../../../../../utils/rateLimit'
import { recordAdminAction } from '../../../../../utils/admin/audit'
import { reportRequestSchema, type GameReportResponse } from '../../../../../../domain/contracts/resultReports'
import {
  REPORTS_AN_HOUR,
  REPORT_CONFIRMED,
  REPORT_NOT_FOUND,
  REPORT_NOT_STARTED,
  REPORT_NOT_YOUR_GAME,
  REPORT_NO_OPPONENT,
  REPORT_ROUTE,
  REPORT_TOO_MANY,
  RESULT_REPORTS_ON,
  hasDirectorResult,
  loadGame,
  reportsFor,
  roundStarted,
  REPORT_CHANGED,
  reportingSide,
  sideOf,
  writeReport,
  type GameRow,
  type ReportSide,
} from '../../../../../utils/live/reports'

const PRIVATE = { 'Cache-Control': 'private, no-store' }

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

async function answer(env: Env, game: GameRow, memberId: string, side: ReportSide): Promise<GameReportResponse> {
  const rows = await reportsFor(env.DB, game.id)
  const confirmed = game.result_confirmed_at !== null
  return {
    gameId: game.id,
    side,
    confirmed,
    result: confirmed ? game.result : null,
    reports: rows.map((r) => ({
      result: r.result as GameReportResponse['reports'][number]['result'],
      status: r.status as GameReportResponse['reports'][number]['status'],
      reportedAt: r.reported_at,
      // Anything said for this caller's side, by the player or by a parent, is theirs.
      mine: r.reporter_side === side,
    })),
  }
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!RESULT_REPORTS_ON) return errorResponse(REPORT_NOT_FOUND, 404)
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const game = await loadGame(context.env.DB, String(context.params.id), String(context.params.gameId))
  if (!game) return errorResponse(REPORT_NOT_FOUND, 404)
  const side = await reportingSide(context.env.DB, game, authed.member.id)
  if (!side) return errorResponse(REPORT_NOT_YOUR_GAME, 403)
  return jsonResponse(await answer(context.env, game, authed.member.id, side), 200, PRIVATE)
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  if (!RESULT_REPORTS_ON) return errorResponse(REPORT_NOT_FOUND, 404)
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed

  const tournamentId = String(context.params.id)
  const game = await loadGame(context.env.DB, tournamentId, String(context.params.gameId))
  if (!game) return errorResponse(REPORT_NOT_FOUND, 404)
  const side = await reportingSide(context.env.DB, game, authed.member.id)
  if (!side) return errorResponse(REPORT_NOT_YOUR_GAME, 403)

  const body = await parseBody(context.request, reportRequestSchema)
  if (isResponse(body)) return body

  if (!game.white_member_id || !game.black_member_id) return errorResponse(REPORT_NO_OPPONENT, 409)
  if (hasDirectorResult(game)) return errorResponse(REPORT_CONFIRMED, 409)
  if (!(await roundStarted(context.env.DB, game))) return errorResponse(REPORT_NOT_STARTED, 409)

  const counted = await limit(context.env, context.request, REPORT_ROUTE, { perHour: REPORTS_AN_HOUR, key: authed.member.id })
  if (!counted.ok) return errorResponse(counted.status === 429 ? REPORT_TOO_MANY : counted.error, counted.status)

  if (!(await writeReport(context.env.DB, game, authed.member.id, side, body.result))) {
    // The game moved between the checks above and the write: say what changed, and write nothing.
    const now = await loadGame(context.env.DB, tournamentId, game.id)
    return errorResponse(now && hasDirectorResult(now) ? REPORT_CONFIRMED : REPORT_CHANGED, 409)
  }
  await recordAdminAction(context.env.DB, authed.member, {
    action: 'result_reported',
    detail: { tournamentId, round: game.round, board: game.board, side, byParent: sideOf(game, authed.member.id) === null },
  })
  return jsonResponse(await answer(context.env, game, authed.member.id, side), 200, PRIVATE)
}
