// functions/api/me/tournament-games.ts
//
// GET /api/me/tournament-games (WS15 part 7): the picker that ties a scanned
// game to its tournament game. Every tournament game the signed-in person,
// or a child profile they look after (members.guardian_id), has played or is
// playing, in any event the site holds, member-created events included:
// newest event first, and in each event the latest round first, so the game
// being played now, or else the latest, leads. Each with its event, the
// date with its weekday, section, round, board, colour, opponent, result,
// and whether a scanned game is already linked from the crosstable for it.
// Only a game listed here can be tied or linked (PATCH /api/games/:id).
// Cache-Control: no-store.

import type { Env } from '../../types'
import type { MyTournamentGamesResponse } from '../../../domain/contracts/scanner'
import { formatDate } from '../../../domain/format'
import { isResponse, requireAuthedMember } from '../../utils/auth'
import { handleOptions, jsonResponse } from '../../utils/response'
import { ownedProfiles } from '../../utils/scan/games'
import { NEW_LIVE_ON, isOver, isPublicGame, publishedKeys } from '../../utils/live/published'
import { getDb } from '../../db/client'
import { settingOnFor } from '../../utils/siteSettings'

interface Row {
  id: string
  tournament_id: string
  tournament_name: string
  tournament_date: string
  tournament_status: string
  tournament_live_state: string
  section_id: string | null
  latest_round: number
  section: string
  round: number
  board: number
  white_member_id: string | null
  black_member_id: string | null
  white_name: string | null
  black_name: string | null
  result: string
  linked: number
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const db = context.env.DB
  const owners = await ownedProfiles(db, authed.member.id)
  const marks = owners.map((_, i) => `?${i + 1}`).join(', ')

  const { results } = await db
    .prepare(`SELECT g.id, g.tournament_id, t.name AS tournament_name, t.date AS tournament_date, t.status AS tournament_status, t.live_state AS tournament_live_state, g.section_id,
                     (SELECT MAX(round) FROM tournament_games x WHERE x.tournament_id = g.tournament_id) AS latest_round,
                     g.section, g.round, g.board, g.white_member_id, g.black_member_id, g.result,
                     w.full_name AS white_name, b.full_name AS black_name,
                     EXISTS (SELECT 1 FROM scanned_games s WHERE s.game_id = g.id AND s.linked_at IS NOT NULL) AS linked
                FROM tournament_games g
                JOIN tournaments t ON t.id = g.tournament_id
                LEFT JOIN members w ON w.id = g.white_member_id
                LEFT JOIN members b ON b.id = g.black_member_id
               WHERE g.white_member_id IN (${marks}) OR g.black_member_id IN (${marks})
               ORDER BY t.date DESC, t.created_at DESC, g.tournament_id, g.round DESC, g.board`)
    .bind(...owners)
    .all<Row>()

  // With the live pages on, a game of a round no director has published yet is not listed (a drafted or
  // re-paired round is not public), unless its event is over.
  let rows = results ?? []
  // The live pages are chosen per event (Site settings), so only the events they are on for hold back a round.
  if (NEW_LIVE_ON) {
    const db2 = getDb(db)
    const published = new Map<string, Set<string>>()
    for (const id of new Set(rows.map((r) => r.tournament_id))) {
      if (await settingOnFor(db, 'live', id)) published.set(id, await publishedKeys(db2, id))
    }
    rows = rows.filter((r) => {
      const keys = published.get(r.tournament_id)
      return !keys || isPublicGame(r, keys, isOver({ status: r.tournament_status, live_state: r.tournament_live_state }))
    })
  }

  const answer: MyTournamentGamesResponse = {
    games: rows.map((row) => {
      // The caller's own game first when both players are theirs (two of their children paired together).
      const memberId = owners.find((id) => id === row.white_member_id || id === row.black_member_id) as string
      const white = row.white_member_id === memberId
      return {
        tournamentGameId: row.id,
        tournamentId: row.tournament_id,
        eventName: row.tournament_name,
        date: row.tournament_date.slice(0, 10),
        dateLabel: formatDate(row.tournament_date.slice(0, 10)),
        section: row.section,
        round: row.round,
        board: row.board,
        colour: white ? 'white' : 'black',
        memberId,
        opponentName: white ? row.black_name : row.white_name,
        result: row.result,
        linked: row.linked === 1,
        current: row.result === 'pending' && row.round === row.latest_round && row.tournament_status !== 'completed',
      }
    }),
  }
  return jsonResponse(answer, 200, { 'Cache-Control': 'no-store' })
}
