// src/areas/scanner/gameWords.ts
//
// The words My games, the finish card and the More menu say about a saved
// game (WS15 parts 5 and 6), worked out in one place so every screen says
// the same thing: its state ("Reading · started 3:40 PM", "Ready to check",
// "Draft · 1 to check", "Checked"), with the tone of the StatusBadge it sits
// in; who can see it; the result from the player's side ("won", "drew");
// and the line shown while sharing is closed. Every state has its words
// beside its colour, never the colour alone.
import { GAME_STATE_WORDS } from '@domain/scanner/words'
import type { ScannedGameSummary } from '@domain/contracts'
import type { BadgeTone } from '@/components/StatusBadge'
import { formatTime } from '@/lib/format'

export type GameStateSummary = Pick<ScannedGameSummary, 'state' | 'flagsOpen' | 'createdAt'>

/** "1 move", "3 moves". */
export const moves = (n: number) => `${n} ${n === 1 ? 'move' : 'moves'}`

/** The game's state in words, as its badge says it. */
export function gameStateWords(game: GameStateSummary): string {
  switch (game.state) {
    case 'reading': {
      const at = formatTime(game.createdAt, { stored: 'utc' })
      return at ? `Reading · started ${at}` : GAME_STATE_WORDS.reading
    }
    case 'to_check':
      if (game.flagsOpen === null) return GAME_STATE_WORDS.to_check
      if (game.flagsOpen > 0) return `Draft · ${game.flagsOpen} to check`
      return 'Draft · ready to finish'
    default:
      return GAME_STATE_WORDS[game.state]
  }
}

/** The badge's tone: blue while reading, gold while something is left to check, green once checked, red when it stopped. */
export function gameStateTone(game: GameStateSummary): BadgeTone {
  switch (game.state) {
    case 'reading':
      return 'blue'
    case 'to_check':
      return 'gold'
    case 'checked':
      return 'emerald'
    default:
      return 'red'
  }
}

/** A game that still has a move marked Check this, or has not been worked out yet. */
export function needsCheck(game: Pick<ScannedGameSummary, 'state'>): boolean {
  return game.state === 'to_check'
}

/** Who can see it, in words. */
export function visibilityWords(game: Pick<ScannedGameSummary, 'shared' | 'linked'>): string {
  if (game.linked && game.shared) return 'On the crosstable · anyone with the link'
  if (game.linked) return 'On the crosstable'
  if (game.shared) return 'Anyone with the link'
  return 'Only me'
}

/** The result from one player's side: "won", "lost", "drew", or null when it is not known. */
export function resultFor(result: string | null | undefined, colour: 'white' | 'black' | null | undefined): string | null {
  if (!colour) return null
  if (result === '1/2-1/2' || result === '½-½') return 'drew'
  if (result === '1-0') return colour === 'white' ? 'won' : 'lost'
  if (result === '0-1') return colour === 'black' ? 'won' : 'lost'
  if (result === 'bye') return 'bye'
  if (result === 'bye-half') return 'half-point bye'
  if (result === '1-0 F') return colour === 'white' ? 'won by forfeit' : 'lost by forfeit'
  if (result === '0-1 F') return colour === 'black' ? 'won by forfeit' : 'lost by forfeit'
  if (result === '0-0 F') return 'double forfeit'
  if (result === 'pending') return 'playing'
  return null
}

/** The result as the game record writes it, a draw as ½-½. */
export function resultWords(result: string | null | undefined): string {
  if (result === '1/2-1/2') return '½-½'
  if (result === '1-0' || result === '0-1') return result
  return 'no result'
}

/**
 * Which side the profile played in a game outside tournaments, from the
 * names on the sheet: White when its first name starts the White name, and
 * so on. Null when neither name says.
 */
export function sideOf(game: Pick<ScannedGameSummary, 'whiteName' | 'blackName'>, firstName: string | null | undefined): 'white' | 'black' | null {
  if (!firstName) return null
  const first = firstName.trim().toLowerCase()
  const starts = (name: string | null) => (name ?? '').trim().toLowerCase().split(/\s+/)[0] === first
  if (starts(game.whiteName) && !starts(game.blackName)) return 'white'
  if (starts(game.blackName) && !starts(game.whiteName)) return 'black'
  return null
}

/** The words that close sharing, export and the crosstable while a move is left to check. */
export function resolveFirstWords(flagsOpen: number): string {
  return `Resolve ${flagsOpen} flagged ${flagsOpen === 1 ? 'move' : 'moves'} first`
}

/** Where a round's Scan it opens the scanner: with the tournament game, so the sheet is filed under it. */
export function scanItHref(tournamentGameId: string | null): string {
  return tournamentGameId ? `/scanner?gameId=${encodeURIComponent(tournamentGameId)}` : '/scanner'
}

/** A game's own review page. */
export const reviewHref = (gameId: string) => `/dashboard/games/${encodeURIComponent(gameId)}`
