// src/areas/live/components/tvResult.ts
//
// A game's result in the words the hall TV writes: a bye in words, a draw
// with ½, a game with no result yet blank.
import type { LiveGame } from '../api'

const RESULT_WORDS: Record<string, string> = {
  '1-0': '1-0', '0-1': '0-1', '1/2-1/2': '½-½',
  '1-0 F': '1-0 forfeit', '0-1 F': '0-1 forfeit', '0-0 F': '0-0 forfeit',
}

export function tvResult(game: LiveGame): string {
  if (!game.blackId) return game.result === 'bye-half' ? 'Half-point bye' : game.result === '0-0 F' ? 'Zero-point bye' : 'Bye, 1 point'
  return RESULT_WORDS[game.result] ?? ''
}

