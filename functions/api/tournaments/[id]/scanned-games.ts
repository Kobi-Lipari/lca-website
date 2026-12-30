// functions/api/tournaments/[id]/scanned-games.ts
//
// GET /api/tournaments/:id/scanned-games (WS15 part 7): the games linked
// from an event's crosstable, the one public place a scanned game shows
// (D28), for "Games from this event", the "Game" line in both players'
// cells and the game sheet. By section, round and board, each with the
// players' names as the pairings give them (full names, juniors included,
// D3), the result, the move count, the PGN and the final position, and
// which players' rows show it: the opponent may hide it from their own row.
// Never the photo, the reading or who scanned it. With the key game's id
// (tournaments.key_game_id) once one is chosen and while it is linked;
// choosing it waits for the event's finalize (WS10), so nothing sets it yet.
//
// Public as the event's results page is: Cache-Control public, max-age=60
// for an event anyone may open; for a hidden event, only the people who
// manage it get an answer, with private, no-store, and everyone else the
// 404 GET /api/tournaments/:id gives. A game whose tournament game is gone
// (a round paired again) has no tie and is not listed.

import type { Env } from '../../../types'
import type { EventScannedGamesResponse } from '../../../../domain/contracts/scanner'
import { canManageTournament } from '../../../utils/admin/permissions'
import { isObserver, isResponse, requireAuthedMember, steppedMember, seatSteppedMember } from '../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse } from '../../../utils/response'

export const PUBLIC_CACHE = 'public, max-age=60'
export const PRIVATE_CACHE = 'private, no-store'

interface Row {
  id: string
  member_id: string
  tournament_game_id: string
  section: string
  round: number
  board: number
  white_member_id: string | null
  black_member_id: string | null
  pairing_white: string | null
  pairing_black: string | null
  white_name: string | null
  black_name: string | null
  result: EventScannedGamesResponse['games'][number]['result']
  move_count: number | null
  pgn: string
  final_fen: string | null
  hidden_by_opponent_at: string | null
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const db = context.env.DB
  const tournamentId = typeof context.params.id === 'string' ? context.params.id : ''
  const event = await db.prepare('SELECT id, is_visible, key_game_id FROM tournaments WHERE id = ?').bind(tournamentId)
    .first<{ id: string; is_visible: number; key_game_id: string | null }>()
  if (!event) return errorResponse('Tournament not found', 404)

  let cache = PUBLIC_CACHE
  if (!event.is_visible) {
    let manages = false
    if (context.request.headers.has('Authorization')) {
      const authed = await requireAuthedMember(context.request, context.env)
      if (!isResponse(authed)) manages = isObserver(await seatSteppedMember(context.request, context.env, authed.member)) || await canManageTournament(db, steppedMember(context.request, authed.member), tournamentId)
    }
    if (!manages) {
      const notFound = errorResponse('Tournament not found', 404)
      notFound.headers.set('Cache-Control', PRIVATE_CACHE)
      return notFound
    }
    cache = PRIVATE_CACHE
  }

  const { results } = await db
    .prepare(`SELECT s.id, s.member_id, tg.id AS tournament_game_id, tg.section, tg.round, tg.board,
                     tg.white_member_id, tg.black_member_id, w.full_name AS pairing_white, b.full_name AS pairing_black,
                     s.white_name, s.black_name, s.result, s.move_count, s.pgn, s.final_fen, s.hidden_by_opponent_at
                FROM scanned_games s
                JOIN tournament_games tg ON tg.id = s.game_id
                LEFT JOIN members w ON w.id = tg.white_member_id
                LEFT JOIN members b ON b.id = tg.black_member_id
               WHERE tg.tournament_id = ? AND s.linked_at IS NOT NULL AND s.pgn IS NOT NULL
               ORDER BY tg.section, tg.round, tg.board`)
    .bind(tournamentId)
    .all<Row>()

  const games = (results ?? []).map((row) => {
    const ownerIsWhite = row.white_member_id === row.member_id
    const hidden = row.hidden_by_opponent_at !== null
    return {
      id: row.id,
      tournamentGameId: row.tournament_game_id,
      section: row.section,
      round: row.round,
      board: row.board,
      whiteName: row.pairing_white ?? row.white_name,
      blackName: row.pairing_black ?? row.black_name,
      result: row.result,
      moveCount: row.move_count,
      pgn: row.pgn,
      finalFen: row.final_fen,
      // The owner's own row always shows it; the opponent's, unless they hid it there.
      shownOn: { white: ownerIsWhite || !hidden, black: !ownerIsWhite || !hidden },
    }
  })
  const answer: EventScannedGamesResponse = {
    games,
    keyGameId: event.key_game_id !== null && games.some((g) => g.id === event.key_game_id) ? event.key_game_id : null,
  }
  return jsonResponse(answer, 200, { 'Cache-Control': cache })
}
