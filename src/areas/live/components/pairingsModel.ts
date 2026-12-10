// src/areas/live/components/pairingsModel.ts
//
// What the pairings page reads out of the /live answer: the rounds a visitor
// may see, a round's games by section, a game's words and the viewer's own
// game. Plain functions, so the page and its tests share them.
import type { LiveGame, LiveResponse } from '../api'
import { formatScore, formatTime } from '@/lib/format'

export type PairingsOrder = 'board' | 'name'

/** The rounds that have games to show, ascending. */
export function shownRounds(data: LiveResponse): number[] {
  return [...new Set(data.games.map((g) => g.round))].sort((a, b) => a - b)
}

/** The round the page opens on: the current one when it has games, else the latest. */
export function defaultRound(data: LiveResponse): number | null {
  const rounds = shownRounds(data)
  const current = data.tournament.currentRound
  if (current != null && rounds.includes(current)) return current
  return rounds[rounds.length - 1] ?? null
}

export function gamesOf(data: LiveResponse, round: number | null, section: string | null): LiveGame[] {
  return data.games.filter((g) => g.round === round && (section === null || g.section === section))
}

export function sectionNames(data: LiveResponse, round: number | null): string[] {
  const inRound = new Set(data.games.filter((g) => g.round === round).map((g) => g.section))
  return data.sections.map((s) => s.name).filter((n) => inRound.has(n))
}

/** "2:30 PM" for a round's scheduled time, or '' when the schedule has none. */
export function roundStart(data: LiveResponse, round: number | null): string {
  const row = data.schedule.find((r) => r.round === round)
  return row?.time ? formatTime(row.time) : ''
}

export function isBye(game: LiveGame): boolean {
  return game.result === 'bye' || game.result === 'bye-half' || (!!game.whiteId && !game.blackId) || (!game.whiteId && !!game.blackId)
}

/** A bye in words, with the standings' result code. */
export function byeWords(game: LiveGame): string {
  if (game.result === 'bye-half') return 'H · requested bye, ½ point'
  if (game.result === 'bye') return 'B · pairing bye, 1 point'
  return 'U · not paired'
}

/** A confirmed result as written; a game with no result yet is ''. */
export function resultText(game: LiveGame): string {
  const r = game.result
  if (!r || r === 'pending' || isBye(game)) return ''
  if (r === '1/2-1/2') return `${formatScore(0.5)}-${formatScore(0.5)}`
  if (r === '1-0 F') return '1-0 (F)'
  if (r === '0-1 F') return '0-1 (F)'
  if (r === '0-0 F') return '0-0 (F)'
  return r
}

export function playerLine(name: string | null, rating: number | null): string {
  if (!name) return ''
  return rating != null ? `${name} (${rating})` : name
}

/** The viewer's game in a round: the one with their id on a side. */
export function ownGame(data: LiveResponse, round: number | null, memberId: string | null | undefined): LiveGame | null {
  if (!memberId || round == null) return null
  return data.games.find((g) => g.round === round && (g.whiteId === memberId || g.blackId === memberId)) ?? null
}

function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

/** Whether a game's players match what was typed (case and accents ignored). */
export function matches(game: LiveGame, query: string): boolean {
  const q = fold(query)
  if (q.length === 0) return false
  return fold(game.whiteName ?? '').includes(q) || fold(game.blackName ?? '').includes(q)
}

/** Minutes until a round's start, or null when unknown or already past. */
export function minutesUntil(date: string, time: string, now: number): number | null {
  if (!date || !time) return null
  const t = Date.parse(`${date}T${time}:00`)
  if (Number.isNaN(t)) return null
  const mins = Math.round((t - now) / 60_000)
  return mins >= 0 ? mins : null
}

export function sortGames(games: LiveGame[], order: PairingsOrder): LiveGame[] {
  const copy = [...games]
  if (order === 'board') return copy.sort((a, b) => a.board - b.board)
  const key = (g: LiveGame) => fold(g.whiteName ?? g.blackName ?? '')
  return copy.sort((a, b) => key(a).localeCompare(key(b)) || a.board - b.board)
}
