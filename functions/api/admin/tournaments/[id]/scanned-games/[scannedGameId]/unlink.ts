// functions/api/admin/tournaments/[id]/scanned-games/[scannedGameId]/unlink.ts
//
// POST /api/admin/tournaments/:id/scanned-games/:scannedGameId/unlink (WS15
// part 7): the event's directors and LCA admins (requireTournamentManager)
// take any game off their event's crosstable. The game stays in its owner's
// My games, private, and still tied to its tournament game; only the link
// goes. Each removal writes one row in the activity log
// (scanned_game_unlinked) naming the event, the game's id, its round and
// board. A game that is not linked from this event answers 404, and writes
// nothing. (/api/admin/tournaments/:id/games is today's results path, so the
// scanner's routes use scanned-games beside it.)

import type { Env } from '../../../../../../types'
import { WORDS } from '../../../../../../../domain/scanner/words'
import { recordAdminAction } from '../../../../../../utils/admin/audit'
import { isResponse, requireTournamentManager } from '../../../../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse } from '../../../../../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const tournamentId = typeof context.params.id === 'string' ? context.params.id : ''
  const scannedGameId = typeof context.params.scannedGameId === 'string' ? context.params.scannedGameId : ''
  const authed = await requireTournamentManager(context.request, context.env, tournamentId)
  if (isResponse(authed)) return authed
  const db = context.env.DB

  const game = await db
    .prepare(`SELECT s.id, s.member_id, tg.round, tg.board, tg.section, t.name AS tournament_name
                FROM scanned_games s
                JOIN tournament_games tg ON tg.id = s.game_id
                JOIN tournaments t ON t.id = tg.tournament_id
               WHERE s.id = ? AND tg.tournament_id = ? AND s.linked_at IS NOT NULL`)
    .bind(scannedGameId, tournamentId)
    .first<{ id: string; member_id: string; round: number; board: number; section: string; tournament_name: string }>()
  if (!game) return errorResponse(WORDS.notFound, 404)

  await db.prepare(`UPDATE scanned_games SET linked_at = NULL, linked_by = NULL, hidden_by_opponent_at = NULL, hidden_by = NULL,
                    updated_at = datetime('now') WHERE id = ?`).bind(game.id).run()
  await recordAdminAction(db, authed.member, {
    action: 'scanned_game_unlinked',
    targetMemberId: game.member_id,
    targetLabel: game.tournament_name,
    detail: { tournament_id: tournamentId, scanned_game_id: game.id, section: game.section, round: game.round, board: game.board },
  })
  return jsonResponse({ unlinked: true, id: game.id })
}
