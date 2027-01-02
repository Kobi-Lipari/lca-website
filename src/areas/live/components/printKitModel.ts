// src/areas/live/components/printKitModel.ts
//
// What the print kit's sheets compute: the score each player brings into a
// round, the last round played and the line a member-created event carries.
import type { LiveGame } from '../api'

export type SheetName = 'poster' | 'board' | 'alpha' | 'standings' | 'wall' | 'final' | 'checklist'

/** A member-created event: the organizer's name, for the line every sheet carries. */
export interface MemberEventLine { organizer: string }

const points = (result: string, side: 'w' | 'b'): number => {
  if (result === '1/2-1/2') return 0.5
  if (result === 'bye') return side === 'w' ? 1 : 0
  if (result === 'bye-half') return side === 'w' ? 0.5 : 0
  if (result.startsWith('1-0')) return side === 'w' ? 1 : 0
  if (result.startsWith('0-1')) return side === 'w' ? 0 : 1
  return 0
}

/** The score each player brings into a round. A round past the advertised number is a playoff and adds nothing. */
export function scoresBefore(games: readonly LiveGame[], round: number, advertised = Infinity): Map<string, number> {
  const out = new Map<string, number>()
  for (const g of games) {
    if (g.round >= round || g.round > advertised) continue
    if (g.whiteId) out.set(g.whiteId, (out.get(g.whiteId) ?? 0) + points(g.result, 'w'))
    if (g.blackId) out.set(g.blackId, (out.get(g.blackId) ?? 0) + points(g.result, 'b'))
  }
  return out
}

export function organizedByLine(m: MemberEventLine): string {
  return `Organized by ${m.organizer}. Not an LCA event.`
}

/** The last round with a result in, for the standings and wall chart titles. */
export function lastPlayedRound(games: readonly LiveGame[]): number {
  return games.reduce((n, g) => (g.result !== 'pending' && g.round > n ? g.round : n), 0)
}

