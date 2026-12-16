// src/areas/workspace/publishWords.ts
//
// What the publish control says about a round, in plain words.
import type { ApiRoundPublication } from '@/areas/live/api'

export function describeRound(round: number, sections: ApiRoundPublication['sections']): string {
  if (sections.length === 0) return `Round ${round} has no pairings yet. Pair it first.`
  const on = sections.filter((s) => s.published)
  const off = sections.filter((s) => !s.published)
  if (off.length === 0) return `Round ${round} is published. Players can see its pairings.`
  if (on.length === 0) return `Round ${round} is not published. Players cannot see its pairings yet.`
  return `Round ${round} is published for ${on.map((s) => s.name).join(', ')}. Not yet for ${off.map((s) => s.name).join(', ')}.`
}
