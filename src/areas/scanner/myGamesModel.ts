// src/areas/scanner/myGamesModel.ts
//
// The pure logic behind My games, the finish card and the tournament picker
// (WS15 parts 5 to 7), kept apart from the components so each can be tested
// on its own: the filters and their counts, the month a row is dated in,
// the games outside tournaments grouped by the event named on them, the
// picker's choices grouped by event, the details a PGN is built from, and
// the fixed words the pages say.
import type { MyGamesResponse, MyGamesTournament, ScannedGameDetail, ScannedGameSummary, TournamentGameChoice } from '@domain/contracts'
import { normalizeSearchText } from '@domain/format/searchText'
import { formatDate } from '@/lib/format'
import type { PgnDetails } from './gamePgn'
import { resultFor, resultWords, sideOf } from './gameWords'

// ── Words ────────────────────────────────────────────────────────────

export const DELETE_WORDS = {
  title: 'Delete this game?',
  body: 'The moves and the photo are removed at once. A game on a crosstable is taken off it first.',
} as const

export const SAVE_FAILED_WORDS = "Couldn't save. Your game is still here; try again"
export const QUEUED_WORDS = "You're offline. Your fixes are kept in this browser and sent when you're back online."

export const NOT_FOUND_WORDS = {
  title: "We couldn't find this game",
  body: 'It may have been deleted. Only the person who scanned a game, and their guardians, can open it.',
} as const

export const LINK_OFF_WORDS = {
  title: 'This game isn’t shared any more',
  body: 'The link has been turned off, or it was never a game’s link. Only the person who scanned the game can share it again, and a new link would be a different address.',
} as const

/** Where My games keeps its last answer, to show while offline. */
export const MY_GAMES_KEPT_KEY = 'lca.myGames.lastAnswer'

export const NO_EVENT_NAMED = 'No event named'

// ── Dates ────────────────────────────────────────────────────────────

/** "Sat, Oct 24", or "Sat, Oct 24 to Sun, Oct 25" for an event of more than one day. */
export function eventDates(start: string, end: string | null): string {
  if (!end || end === start) return formatDate(start)
  return `${formatDate(start)} to ${formatDate(end)}`
}

/** The day a game was played, or the day it was scanned when the sheet gave none. */
export function gameDay(game: Pick<ScannedGameSummary, 'playedOn' | 'createdAt'>): string {
  return game.playedOn ? formatDate(game.playedOn) : formatDate(game.createdAt, { stored: 'utc' })
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** The day a row is dated by, as 'YYYY-MM-DD': the day played, or the day scanned. */
export function sortDay(game: Pick<ScannedGameSummary, 'playedOn' | 'createdAt'>): string {
  return game.playedOn ?? game.createdAt.slice(0, 10)
}

/** "October 2026". */
export function monthLabel(day: string): string {
  const [y, m] = day.split('-').map(Number)
  return `${MONTHS[(m ?? 1) - 1]} ${y}`
}

// ── My games' filters ────────────────────────────────────────────────

export type GamesFilter = 'all' | 'needs-check' | 'checked' | 'shared' | 'crosstable'

export const GAMES_FILTERS: ReadonlyArray<{ id: GamesFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'needs-check', label: 'Needs a check' },
  { id: 'checked', label: 'Checked' },
  { id: 'shared', label: 'Shared' },
  { id: 'crosstable', label: 'On the crosstable' },
]

export function matchesGamesFilter(game: ScannedGameSummary, filter: GamesFilter): boolean {
  switch (filter) {
    case 'all':
      return true
    case 'needs-check':
      return game.state === 'to_check'
    case 'checked':
      return game.state === 'checked'
    case 'shared':
      return game.shared
    case 'crosstable':
      return game.linked
  }
}

/** One game with the tournament card it sits in, if any. */
export interface GameEntry {
  game: ScannedGameSummary
  tournament: MyGamesTournament | null
}

/** Every game of the answer, the tournaments' first, each with its card. */
export function allEntries(data: MyGamesResponse): GameEntry[] {
  return [
    ...data.tournaments.flatMap((t) => t.games.map((game) => ({ game, tournament: t }))),
    ...data.otherGames.map((game) => ({ game, tournament: null })),
  ]
}

/** What the search reads of a game: both names, the event and section on the sheet, and its tournament's. */
export function entrySearchText(entry: GameEntry): string {
  const { game, tournament } = entry
  return normalizeSearchText([game.whiteName, game.blackName, game.eventName, game.section, tournament?.name, tournament?.section].filter(Boolean).join(' '))
}

/** The rows of the List view: newest first, grouped by month. */
export function byMonth(entries: readonly GameEntry[]): Array<{ label: string; rows: GameEntry[] }> {
  const rows = [...entries].sort((a, b) => sortDay(b.game).localeCompare(sortDay(a.game)) || b.game.createdAt.localeCompare(a.game.createdAt))
  const months: Array<{ label: string; rows: GameEntry[] }> = []
  for (const row of rows) {
    const label = monthLabel(sortDay(row.game))
    const last = months[months.length - 1]
    if (last && last.label === label) last.rows.push(row)
    else months.push({ label, rows: [row] })
  }
  return months
}

// ── Games outside tournaments ────────────────────────────────────────

/** The games grouped by the event named on them, each group as early in the list as its newest game. */
export function groupByEvent(games: readonly ScannedGameSummary[]): Array<{ name: string; games: ScannedGameSummary[] }> {
  const groups: Array<{ name: string; games: ScannedGameSummary[] }> = []
  for (const game of games) {
    const name = game.eventName?.trim() || NO_EVENT_NAMED
    let group = groups.find((g) => g.name.toLowerCase() === name.toLowerCase())
    if (!group) {
      group = { name, games: [] }
      groups.push(group)
    }
    group.games.push(game)
  }
  return groups
}

/** "vs Priya Shah · won", or "Marcus Landry vs Priya Shah · 1-0" when the side is not known. */
export function otherGameTitle(game: ScannedGameSummary, firstName: string | null | undefined): string {
  const side = sideOf(game, firstName)
  if (side) {
    const opponent = side === 'white' ? game.blackName : game.whiteName
    return [opponent ? `vs ${opponent}` : 'Opponent not named', resultFor(game.result, side) ?? 'no result'].join(' · ')
  }
  return `${game.whiteName || 'White'} vs ${game.blackName || 'Black'} · ${resultWords(game.result)}`
}

// ── The tournament picker ────────────────────────────────────────────

export interface ChoiceGroup {
  tournamentId: string
  eventName: string
  games: TournamentGameChoice[]
}

/** The choices grouped by event, keeping the server's order, with each event's game being played now first. */
export function groupChoices(choices: readonly TournamentGameChoice[]): ChoiceGroup[] {
  const groups: ChoiceGroup[] = []
  for (const choice of choices) {
    let group = groups.find((g) => g.tournamentId === choice.tournamentId)
    if (!group) {
      group = { tournamentId: choice.tournamentId, eventName: choice.eventName, games: [] }
      groups.push(group)
    }
    group.games.push(choice)
  }
  for (const group of groups) {
    group.games.sort((a, b) => Number(b.current) - Number(a.current) || b.round - a.round)
  }
  return groups
}

/** "Round 4 · Board 6 · vs Priya Shah · Sat, Oct 24 · playing now". */
export function choiceWords(choice: TournamentGameChoice): string {
  const result = resultFor(choice.result, choice.colour)
  return [
    `Round ${choice.round}`,
    `Board ${choice.board}`,
    choice.opponentName ? `vs ${choice.opponentName}` : null,
    choice.dateLabel,
    choice.current ? 'playing now' : result,
    choice.linked ? 'already on the crosstable' : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

// ── The finish card ──────────────────────────────────────────────────

/** The details a PGN and the game line are drawn from. */
export function detailsOf(game: ScannedGameDetail): PgnDetails {
  return {
    whiteName: game.whiteName,
    blackName: game.blackName,
    whiteRating: game.whiteRating,
    blackRating: game.blackRating,
    eventName: game.eventName,
    round: game.round,
    board: game.board,
    playedOn: game.playedOn,
    result: game.result,
  }
}
