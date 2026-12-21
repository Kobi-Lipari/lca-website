// src/areas/live/scoreboardModel.ts
//
// The plain functions behind the scoreboard (switch scoreboard): today's
// pairings as the live pages' games, so one table draws both, the people a
// typed name finds, and how a game stands for one player. Names are used as
// the server sends them.
import type { ApiStanding, ApiTournamentPairing } from '@/lib/api'
import type { ResultCode } from '@/components/ResultCell'
import type { LiveGame } from './api'
import { lcaTimeToMs } from '@/lib/lcaTime'
import { isBye, playerRows } from './components/pairingsModel'
import { nameMatches, roundCell } from './standingsModel'

export type ScoreView = 'pairings' | 'standings' | 'crosstable'

/** The view an address asks for, or the one an event opens on: the standings once it is over, the pairings until then. */
export function viewOf(param: string | null, completed: boolean): ScoreView {
  if (param === 'pairings' || param === 'standings' || param === 'crosstable') return param
  return completed ? 'standings' : 'pairings'
}

/** A pairing of today's event answer, in the shape the live tables read. */
export function toGame(p: ApiTournamentPairing): LiveGame {
  return {
    id: p.id, round: p.round, board: p.board, section: p.section, sectionId: null,
    whiteId: p.white_member_id, blackId: p.black_member_id,
    whiteName: p.white_name ?? null, blackName: p.black_name ?? null,
    whiteRating: p.white_rating ?? null, blackRating: p.black_rating ?? null,
    result: p.result,
  }
}

/** Someone the find box can find. */
export interface Person { id: string; name: string }

/** Everyone in the standings and in these games, once each, by name. */
export function peopleOf(standings: readonly ApiStanding[], games: LiveGame[]): Person[] {
  const byId = new Map<string, Person>()
  for (const s of standings) byId.set(s.member_id, { id: s.member_id, name: s.full_name })
  for (const r of playerRows(games)) {
    const id = r.key.endsWith('-w') ? r.game.whiteId : r.game.blackId
    if (id && r.name && !byId.has(id)) byId.set(id, { id, name: r.name })
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/** The people a typed name finds; nobody until two letters are typed. */
export function findPeople(people: readonly Person[], typed: string): Person[] {
  return typed.trim().length < 2 ? [] : people.filter((p) => nameMatches(p.name, typed))
}

const OUTCOME: Record<ResultCode, string> = {
  W: 'Won', L: 'Lost', D: 'Drew', X: 'Won by forfeit', F: 'Lost by forfeit', B: 'Full-point bye', H: 'Half-point bye', U: 'Not paired this round', '': '',
}

/** How a game went for one of its players, in words; '' while it has no result. */
export function outcomeFor(game: LiveGame, personId: string): string {
  return OUTCOME[roundCell(game, personId, new Map()).code]
}

/** What a result chip shows: the score, or a bye's points; '' for a game with no result yet. */
export function chipText(game: LiveGame, resultText: string): string {
  if (!isBye(game)) return resultText
  return game.result === 'bye' ? '1' : game.result === 'bye-half' ? '½' : '0'
}

/** Whether a round's start has passed (read in Louisiana time, whatever the device's); false with no date or time. */
export function roundBegan(slot: { date: string; time: string } | undefined, now: number): boolean {
  if (!slot?.date || !slot.time) return false
  const start = lcaTimeToMs(`${slot.date}T${slot.time}:00`)
  return !Number.isNaN(start) && start <= now
}

/** Whether every game of a round has its result. */
export function allIn(games: readonly LiveGame[]): boolean {
  return games.length > 0 && games.every((g) => isBye(g) || (!!g.result && g.result !== 'pending'))
}
