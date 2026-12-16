// functions/api/games/shared/[slug].ts
//
// GET /api/games/shared/:slug (WS15 part 5): a game its owner shares with
// Anyone with the link, read only, for whoever holds the link, signed in or
// not. The moves, the final position and the game line; never the photo,
// the reading or who owns it. 404 once the link is turned off (a new link is
// made each time it is turned back on), for a junior's game once the
// guardian's OK is withdrawn, and for anything that is not a slug.
// Cache-Control: no-store, so a link turned off stops at once.
//
// The page route /g/:slug, with noindex and the share tags, and its share
// picture (/og/game/:slug.png, WS04's renderer) are not built yet.

import type { Env } from '../../../types'
import type { SharedGameResponse } from '../../../../domain/contracts/scanner'
import { SHARE_SLUG_PATTERN } from '../../../../domain/scanner/shareSlug'
import { WORDS } from '../../../../domain/scanner/words'
import { errorResponse, handleOptions, jsonResponse } from '../../../utils/response'

interface Row {
  white_name: string | null
  black_name: string | null
  event_name: string | null
  section: string | null
  round: number | null
  board: number | null
  played_on: string | null
  result: SharedGameResponse['game']['result']
  pgn: string
  final_fen: string | null
  move_count: number | null
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const slug = typeof context.params.slug === 'string' ? context.params.slug : ''
  const notFound = () => {
    const response = errorResponse(WORDS.notFound, 404)
    response.headers.set('Cache-Control', 'no-store')
    return response
  }
  if (!SHARE_SLUG_PATTERN.test(slug)) return notFound()
  const row = await context.env.DB
    .prepare(`SELECT g.white_name, g.black_name, g.event_name, g.section, g.round, g.board, g.played_on, g.result, g.pgn,
                     g.final_fen, g.move_count
                FROM scanned_games g JOIN members m ON m.id = g.member_id
               WHERE g.share_slug = ? AND g.pgn IS NOT NULL
                 AND (m.guardian_id IS NULL OR m.game_sharing_allowed_at IS NOT NULL)`)
    .bind(slug)
    .first<Row>()
  if (!row) return notFound()
  const answer: SharedGameResponse = {
    game: {
      whiteName: row.white_name,
      blackName: row.black_name,
      eventName: row.event_name,
      section: row.section,
      round: row.round,
      board: row.board,
      playedOn: row.played_on,
      result: row.result,
      pgn: row.pgn,
      finalFen: row.final_fen,
      moveCount: row.move_count,
    },
  }
  return jsonResponse(answer, 200, { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' })
}
