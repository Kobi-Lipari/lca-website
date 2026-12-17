// src/areas/events/RatingWords.tsx
//
// A rating system in the words a visitor reads (ratingWords). While the glossary switch is on, "Dual rated" links to its
// meaning.
import { GlossaryLink } from '@/areas/glossary'
import { ratingWords } from '@/areas/events/ratingWords'

export function RatingWords({ system }: { system: string }) {
  const words = ratingWords(system)
  return /^dual rated$/i.test(words) ? <GlossaryLink id="dual-rated">{words}</GlossaryLink> : <>{words}</>
}
