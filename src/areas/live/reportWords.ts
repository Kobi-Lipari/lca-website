// src/areas/live/reportWords.ts
//
// The words of result reports (WS07, resultReports), written once so the player's sheet, the card's states and the
// director's queue say the same thing. A result is stored as '1-0', '0-1' or '1/2-1/2' and read as White's score first.
import type { ReportedResult } from '../../../domain/contracts/resultReports'

/** A result as people read it: the half is written as ½. */
export function resultText(result: ReportedResult): string {
  return result === '1/2-1/2' ? '½-½' : result
}

/** What a player taps for a result, from their own side: winning as White is 1-0, as Black 0-1. */
export function resultFor(side: 'white' | 'black', outcome: 'won' | 'draw' | 'lost'): ReportedResult {
  if (outcome === 'draw') return '1/2-1/2'
  const whiteWon = (side === 'white') === (outcome === 'won')
  return whiteWon ? '1-0' : '0-1'
}

/** A result as one player's own words, from that player's side. */
export function resultWords(side: 'white' | 'black', result: ReportedResult): string {
  if (result === '1/2-1/2') return 'a draw'
  return resultFor(side, 'won') === result ? 'a win' : 'a loss'
}

export const REPORT_WORDS = {
  heading: 'Report your result',
  promise: 'Your TD confirms every result.',
  send: 'Send',
  sending: 'Sending',
  awaiting: 'Reported, awaiting TD',
  confirmed: 'Confirmed by TD',
  agree: 'That\'s right',
  other: 'Report something else',
  nothing: 'No reported results.',
  failed: 'We could not send your report. Try again.',
} as const
