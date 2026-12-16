// src/areas/live/components/pairingsModel.ts
//
// What the pairings page reads out of the /live answer: the rounds a visitor
// may see, a round's games by section, a game's words and the viewer's own
// game. Plain functions, so the page and its tests share them.
import type { LiveGame, LiveResponse } from '../api'
import { formatScore, formatTime } from '@/lib/format'
import { lcaTimeToMs } from '@/lib/lcaTime'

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

/** Whether one name matches what was typed (case and accents ignored). */
export function matchesName(name: string | null, query: string): boolean {
  const q = fold(query)
  if (q.length === 0) return false
  return fold(name ?? '').includes(q)
}

/** Whether a game's players match what was typed (case and accents ignored). */
export function matches(game: LiveGame, query: string): boolean {
  return matchesName(game.whiteName, query) || matchesName(game.blackName, query)
}

/** Minutes until a round's start (read in Louisiana time, whatever the device's), or null when unknown or already past. */
export function minutesUntil(date: string, time: string, now: number): number | null {
  if (!date || !time) return null
  const t = lcaTimeToMs(`${date}T${time}:00`)
  if (Number.isNaN(t)) return null
  const mins = Math.round((t - now) / 60_000)
  return mins >= 0 ? mins : null
}

/** One player's line in the A to Z order: the game, the colour that player has, and the opponent. */
export interface PlayerRow {
  key: string
  game: LiveGame
  name: string
  rating: number | null
  color: 'white' | 'black' | null
  opponent: string
}

/** One row for each player of each game (a bye has one), sorted by that player's name, then board. */
export function playerRows(games: LiveGame[]): PlayerRow[] {
  const rows: PlayerRow[] = []
  for (const g of games) {
    const bye = isBye(g)
    if (g.whiteId) rows.push({ key: `${g.id}-w`, game: g, name: g.whiteName ?? '', rating: g.whiteRating, color: bye ? null : 'white', opponent: bye ? '' : playerLine(g.blackName, g.blackRating) })
    if (g.blackId) rows.push({ key: `${g.id}-b`, game: g, name: g.blackName ?? '', rating: g.blackRating, color: bye && !g.whiteId ? null : 'black', opponent: bye ? '' : playerLine(g.whiteName, g.whiteRating) })
  }
  return rows.sort((a, b) => fold(a.name).localeCompare(fold(b.name)) || a.game.board - b.game.board)
}

export function sortGames(games: LiveGame[], order: PairingsOrder): LiveGame[] {
  const copy = [...games]
  if (order === 'board') return copy.sort((a, b) => a.board - b.board)
  const key = (g: LiveGame) => fold(g.whiteName ?? g.blackName ?? '')
  return copy.sort((a, b) => key(a).localeCompare(key(b)) || a.board - b.board)
}
