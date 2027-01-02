// src/areas/live/standingsModel.ts
//
// The plain functions behind the standings table, the Download menu and the
// page: a player's cell for a round, the row ids, the column choices, the
// crosstable CSV and the name match for Find a player.
import { defuseFormula } from '@domain/csv/formula'
import type { LiveGame, LiveStanding } from '@/areas/live/api'
import type { PieceColor, ResultCode } from '@/components/ResultCell'
import { formatScore } from '@/lib/format'

export interface ColumnChoice {
  rounds: boolean
  tiebreaks: boolean
  prizes: boolean
}

export const ALL_COLUMNS: ColumnChoice = { rounds: true, tiebreaks: true, prizes: true }
export const PHONE_COLUMNS: ColumnChoice = { rounds: true, tiebreaks: false, prizes: false }

export interface RoundCell { code: ResultCode; opponentId: string | null; opponent: number | null; color: PieceColor | null; points: number | null }

/** The points that came from byes: a bye is in the score, and is no win or draw. */
export const byePoints = (p: { score: number; wins: number; draws: number }) => Math.max(0, p.score - p.wins - p.draws / 2)

/** Said under a standings table where someone has points from a bye, which W-D-L does not count. */
export const BYE_NOTE = 'Points from byes count in Pts and not in W-D-L.'

/** Said where a playoff decided the order of players in these rows; null where none did. */
export function playoffNote(rows: ReadonlyArray<{ full_name: string; playoff?: true }>): string | null {
  const names = rows.filter((r) => r.playoff).map((r) => r.full_name)
  if (names.length === 0) return null
  return `A playoff decided the order of ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}. Playoff games do not count in points or tiebreaks.`
}

/** One player's game in one round, as a cell. A game with no result yet has code ''. */
export function roundCell(game: LiveGame | undefined, memberId: string, numbers: ReadonlyMap<string, number>): RoundCell {
  if (!game) return { code: 'U', opponentId: null, opponent: null, color: null, points: 0 }
  const white = game.whiteId === memberId
  const oppId = white ? game.blackId : game.whiteId
  const opponent = oppId ? numbers.get(oppId) ?? null : null
  const color: PieceColor | null = oppId ? (white ? 'white' : 'black') : null
  const r = game.result
  if (r === 'bye') return { code: 'B', opponentId: null, opponent: null, color: null, points: 1 }
  if (r === 'bye-half') return { code: 'H', opponentId: null, opponent: null, color: null, points: 0.5 }
  if (!oppId) return { code: 'U', opponentId: null, opponent: null, color: null, points: 0 }
  if (r === 'pending' || !r) return { code: '', opponentId: oppId, opponent, color, points: null }
  if (r === '1/2-1/2') return { code: 'D', opponentId: oppId, opponent, color, points: 0.5 }
  const iWon = (white && r.startsWith('1-0')) || (!white && r.startsWith('0-1'))
  if (r.endsWith('F')) return { code: iWon ? 'X' : 'F', opponentId: oppId, opponent, color, points: iWon ? 1 : 0 }
  return { code: iWon ? 'W' : 'L', opponentId: oppId, opponent, color, points: iWon ? 1 : 0 }
}

/** The last round in which the section has any game; 0 before its first is paired. */
export function lastGameRound(games: readonly LiveGame[], sectionName: string): number {
  return games.reduce((n, g) => (g.section === sectionName && g.round > n ? g.round : n), 0)
}

/**
 * A player's cell for one round of the table: null for a round after the
 * section's last game (not played yet, so blank), 'U' for a round with games
 * in which this player has none, and the game's own cell otherwise.
 */
export function tableCell(game: LiveGame | undefined, memberId: string, numbers: ReadonlyMap<string, number>, round: number, lastRound: number): RoundCell | null {
  if (!game && round > lastRound) return null
  return roundCell(game, memberId, numbers)
}

export const rowDomId = (section: string, memberId: string) => ['row', section.replace(/[^A-Za-z0-9]+/g, '-'), memberId].join('-')

/** The crosstable of one section as CSV text: place, player, rating, score, each round, the tiebreaks. */
export function crosstableCsv(rows: LiveStanding[], games: LiveGame[], sectionName: string, rounds: number): string {
  const own = games.filter((g) => g.section === sectionName)
  const last = Math.max(rounds, ...own.map((g) => g.round), 0)
  const numbers = new Map(rows.map((r, i) => [r.member_id, i + 1]))
  const finished = lastGameRound(games, sectionName)
  const q = (v: string | number) => {
    const s = String(v)
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const head = ['Place', 'Player', 'Rating', 'Score', 'W-D-L',
    ...Array.from({ length: last }, (_, i) => `Round ${i + 1}`),
    'Modified median', 'Solkoff', 'Cumulative', "Opponents' cumulative"]
  const lines = rows.map((p) => {
    const cells = Array.from({ length: last }, (_, i) => {
      const game = own.find((g) => g.round === i + 1 && (g.whiteId === p.member_id || g.blackId === p.member_id))
      const c = tableCell(game, p.member_id, numbers, i + 1, finished)
      return c ? `${c.code}${c.opponent ?? ''}` : ''
    })
    return [p.placeLabel || p.place, defuseFormula(p.full_name), p.rating ?? '', formatScore(p.score), `${p.wins}-${p.draws}-${p.losses}`, ...cells,
      formatScore(p.tiebreaks.modifiedMedian), formatScore(p.tiebreaks.solkoff), formatScore(p.tiebreaks.cumulative), formatScore(p.tiebreaks.oppCumulative)].map(q).join(',')
  })
  return [head.map(q).join(','), ...lines].join('\n')
}

/** Matches a typed name: every typed word begins a word of the name, ignoring case. */
export function nameMatches(name: string, typed: string): boolean {
  const words = typed.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return false
  const lower = name.toLowerCase()
  return words.every((w) => lower.split(/[\s'-]+/).some((n) => n.startsWith(w)) || lower.includes(w))
}

