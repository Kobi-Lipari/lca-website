// functions/api/admin/tournaments/[id]/games/[gameId]/confirm.ts
//
// One tap to confirm a reported result (WS07, resultReports): the director names the result to confirm, so two
// players who reported different things never settle it by themselves. The result is written to tournament_games
// with who confirmed it and when, and the game's open reports are marked accepted where they match and overridden
// where they do not. Only whoever requireTournamentManager admits for the event; 404 after the guard while
// RESULT_REPORTS_ON is unset.
import type { Env } from '../../../../../../types'
import { isResponse, requireTournamentManager } from '../../../../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../../../../utils/response'
import { recordAdminAction } from '../../../../../../utils/admin/audit'
import { confirmRequestSchema, type ConfirmResponse } from '../../../../../../../domain/contracts/resultReports'
import { REPORT_NOT_FOUND, RESULT_REPORTS_ON, confirmStatement, loadGame, resolveStatements } from '../../../../../../utils/live/reports'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const tournamentId = String(context.params.id)
  // The guard first, as on every handler of Admin; the switch's 404 follows it.
  const authed = await requireTournamentManager(context.request, context.env, tournamentId)
  if (isResponse(authed)) return authed
  if (!RESULT_REPORTS_ON) return errorResponse(REPORT_NOT_FOUND, 404)
  const body = await parseBody(context.request, confirmRequestSchema)
  if (isResponse(body)) return body

  const game = await loadGame(context.env.DB, tournamentId, String(context.params.gameId))
  if (!game) return errorResponse('Game not found', 404)
  if (!game.white_member_id || !game.black_member_id) return errorResponse('This board has one player, so it can only take a bye.', 400)

  const db = context.env.DB
  // One batch: the result, who confirmed it, and the settling of every open report, so a report cannot land between them
  // (a report written after the stamp is refused by its own statement's condition).
  const [, , accepted, overridden] = await db.batch([
    db.prepare('UPDATE tournament_games SET result = ? WHERE id = ?').bind(body.result, game.id),
    confirmStatement(db, game.id, authed.member.id),
    ...resolveStatements(db, game.id, body.result, authed.member.id),
  ])
  await recordAdminAction(db, authed.member, {
    action: 'result_confirmed',
    detail: { tournamentId, round: game.round, board: game.board, result: body.result, accepted: accepted.meta.changes ?? 0, overridden: overridden.meta.changes ?? 0 },
  })
  const answer: ConfirmResponse = { gameId: game.id, result: body.result, accepted: accepted.meta.changes ?? 0, overridden: overridden.meta.changes ?? 0 }
  return jsonResponse(answer)
}
