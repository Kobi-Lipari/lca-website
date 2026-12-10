// src/areas/scanner/components/ScholasticKitLine.tsx
//
// The notation kit's one line on the Scholastic page (WS15 part 8): the
// kids' cheat sheet and the how-to-scan cards as PDFs, in the brief's words.
// It shows on the new Scholastic page only, so with scanner2 and
// newScholastic both on, and nowhere on today's page.

import { FEATURES } from '@/lib/features'
import { kitSheet } from './kitSheets'

export function ScholasticKitLine() {
  if (!FEATURES.scanner2 || !FEATURES.newScholastic) return null
  const cheat = kitSheet('cheat-sheet')!
  const cards = kitSheet('how-to-scan')!
  return (
    <p data-slot="kit-line" className="mt-4 text-sm leading-relaxed text-ink">
      Learning to write the moves?{' '}
      <a href={cheat.pdf} className="font-semibold underline underline-offset-2">{cheat.title} (PDF)</a>
      {' · '}
      <a href={cards.pdf} className="font-semibold underline underline-offset-2">{cards.title} (PDF)</a>
    </p>
  )
}
