// functions/api/me/games.ts
//
// GET /api/me/games (WS15 part 6, Scan-O): the signed-in person's scanned
// games and those of the child profiles they look after (members.guardian_id),
// and nobody else's (D28, D9). Signed in is enough: a person whose membership
// has lapsed keeps their own My games. Grouped as the page draws them:
// - one card for each tournament on LCA's site a profile's games are tied
//   to, newest first, with a slot for each round of that player's section,
//   its pairing and the game scanned for it, if any;
// - then the games outside tournaments, newest first by the day played,
//   then by when they were scanned.
// With the profiles for the chips (the caller first) and what is left of the
// day's scans. Cache-Control: no-store. A game removed with Keep this game in
// My games unticked is gone and is not listed.

import type { Env } from '../../types'
import type { MyGamesResponse, MyGamesSlot, MyGamesTournament } from '../../../domain/contracts/scanner'
import { scanDay } from '../../../domain/scanner/scanDay'
import { SCANS_PER_DAY } from '../../../domain/scanner/words'
import { isResponse, requireAuthedMember } from '../../utils/auth'
import { handleOptions, jsonResponse } from '../../utils/response'
import { GAME_COLUMNS, GAME_FROM, gameSummary, ownedProfiles, type GameRow } from '../../utils/scan/games'
import { scansLeft } from '../../utils/scan/usage'

interface ProfileRow {
  id: string
  full_name: string
  first_name: string | null
  guardian_id: string | null
  game_sharing_allowed_at: string | null
}

interface TournamentRow {
  id: string
  name: string
  date: string
  end_date: string | null
  rounds: number
}

interface PairingRow {
  id: string
  section: string
  round: number
  board: number
  white_member_id: string | null
  black_member_id: string | null
  result: string
  white_name: string | null
  black_name: string | null
}

const firstName = (p: ProfileRow) => (p.first_name && p.first_name.trim()) || p.full_name.trim().split(/\s+/)[0] || p.full_name

const isoDay = (value: string | null) => (value ? value.slice(0, 10) : null)

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const db = context.env.DB
  const callerId = authed.member.id
  const owners = await ownedProfiles(db, callerId)
  const marks = owners.map(() => '?').join(', ')

  const { results: people } = await db
    .prepare(`SELECT id, full_name, first_name, guardian_id, game_sharing_allowed_at FROM members WHERE id IN (${marks})`)
    .bind(...owners)
    .all<ProfileRow>()
  const byId = new Map((people ?? []).map((p) => [p.id, p]))

  const { results: rows } = await db
    .prepare(`SELECT ${GAME_COLUMNS}, tg.tournament_id AS tg_tournament_id
                FROM ${GAME_FROM} LEFT JOIN tournament_games tg ON tg.id = g.game_id
               WHERE g.member_id IN (${marks})
               ORDER BY g.created_at DESC, g.rowid DESC`)
    .bind(...owners)
    .all<GameRow & { tg_tournament_id: string | null }>()

  const inTournaments = new Map<string, Array<GameRow & { tg_tournament_id: string | null }>>()
  const others: GameRow[] = []
  for (const row of rows ?? []) {
    if (row.tg_tournament_id === null) {
      others.push(row)
      continue
    }
    const key = `${row.tg_tournament_id}\u0000${row.member_id}`
    inTournaments.set(key, [...(inTournaments.get(key) ?? []), row])
  }

  const tournaments: MyGamesTournament[] = []
  for (const games of inTournaments.values()) {
    const tournamentId = games[0].tg_tournament_id as string
    const memberId = games[0].member_id
    const event = await db.prepare('SELECT id, name, date, end_date, rounds FROM tournaments WHERE id = ?').bind(tournamentId).first<TournamentRow>()
    if (!event) continue
    const { results: pairings } = await db
      .prepare(`SELECT g.id, g.section, g.round, g.board, g.white_member_id, g.black_member_id, g.result,
                       w.full_name AS white_name, b.full_name AS black_name
                  FROM tournament_games g
                  LEFT JOIN members w ON w.id = g.white_member_id
                  LEFT JOIN members b ON b.id = g.black_member_id
                 WHERE g.tournament_id = ?1 AND (g.white_member_id = ?2 OR g.black_member_id = ?2)
                 ORDER BY g.round`)
      .bind(tournamentId, memberId)
      .all<PairingRow>()
    const played = pairings ?? []
    const rounds = Math.max(event.rounds, ...played.map((p) => p.round), 0)
    const slots: MyGamesSlot[] = []
    for (let round = 1; round <= rounds; round++) {
      const pairing = played.find((p) => p.round === round)
      const white = pairing ? pairing.white_member_id === memberId : null
      const scanned = pairing ? games.find((g) => g.game_id === pairing.id) : undefined
      slots.push({
        round,
        tournamentGameId: pairing?.id ?? null,
        board: pairing?.board ?? null,
        colour: white === null ? null : white ? 'white' : 'black',
        opponentName: pairing ? (white ? pairing.black_name : pairing.white_name) : null,
        result: pairing?.result ?? null,
        gameId: scanned?.id ?? null,
      })
    }
    tournaments.push({
      tournamentId,
      name: event.name,
      startDate: event.date.slice(0, 10),
      endDate: isoDay(event.end_date),
      memberId,
      section: played[0]?.section ?? games[0].section,
      rounds,
      roundsScanned: slots.filter((s) => s.gameId !== null).length,
      slots,
      games: games.map(gameSummary),
    })
  }
  tournaments.sort((a, b) => b.startDate.localeCompare(a.startDate) || a.name.localeCompare(b.name))

  others.sort((a, b) => (b.played_on ?? '').localeCompare(a.played_on ?? '') || b.created_at.localeCompare(a.created_at))

  const answer: MyGamesResponse = {
    scansPerDay: SCANS_PER_DAY,
    scansLeftToday: await scansLeft(db, callerId, scanDay()),
    profiles: owners.flatMap((id) => {
      const p = byId.get(id)
      if (!p) return []
      const junior = p.guardian_id !== null
      return [{ memberId: id, name: firstName(p), self: id === callerId, junior, sharingAllowed: !junior || p.game_sharing_allowed_at !== null }]
    }),
    tournaments,
    otherGames: others.map(gameSummary),
  }
  return jsonResponse(answer, 200, { 'Cache-Control': 'no-store' })
}
