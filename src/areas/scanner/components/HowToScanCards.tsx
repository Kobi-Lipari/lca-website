// src/areas/scanner/components/HowToScanCards.tsx
//
// The two cut-out cards of the notation kit (WS15 part 8), on one US Letter
// page with a cut line between them: the card for the TD table, "Scan your
// scoresheet", with its three steps, and the photo-tips card to hand out
// with scoresheets. Both carry the fine print: the scanner's rules and how
// long a photo is kept (KIT_FINE_PRINT). Each tip says Good or Retake in
// words; nothing relies on colour.

import type { ReactNode } from 'react'
import { KitPage } from './KitPage'
import { KIT_FINE_PRINT, SCANNER_ADDRESS } from './kitSheets'

const STEPS: { title: string; words: string }[] = [
  { title: 'Snap', words: 'Photograph the sheet flat, with the whole grid of moves in the frame. Scan the back too if the game went past move 50.' },
  { title: 'Check', words: 'Tap any move marked Check this and pick the one that was played.' },
  { title: 'Keep', words: 'Your game is saved in My games, where only you can see it. Open it in lichess, or download the PGN, the game file chess programs read.' },
]

const PHOTO_CHECKS: { verdict: 'Good' | 'Retake'; words: string }[] = [
  { verdict: 'Good', words: 'Flat, with the whole grid in view' },
  { verdict: 'Retake', words: 'A corner of the grid is cut off' },
  { verdict: 'Retake', words: 'A shadow falls across the moves' },
]

const TIPS = [
  "Bright, even light; keep your phone's shadow off the sheet.",
  'Hold the phone straight above the sheet, not at an angle.',
  'Game on the back too? The scanner asks for the next page, up to 3.',
  'Directors: print sheets already filled in from the pairings.',
]

function Card({ id, eyebrow, title, children }: { id: string; eyebrow: string; title: string; children: ReactNode }) {
  return (
    // Printed, the two cards are the same height, so the cut line halves the sheet.
    <section data-slot="kit-card" aria-labelledby={id} className="flex break-inside-avoid flex-col border-2 border-current p-5 print:h-[4.55in]">
      <p className="text-[11px] font-semibold uppercase tracking-wide">{eyebrow}</p>
      <h2 id={id} className="text-2xl font-bold">{title}</h2>
      <div className="mb-4">{children}</div>
      <p data-slot="fine-print" className="mt-auto border-t border-current pt-2 text-[10px] leading-snug">{KIT_FINE_PRINT}</p>
    </section>
  )
}

export function HowToScanCards() {
  return (
    <div data-slot="how-to-scan">
      <KitPage label="How to scan a scoresheet: two cut-out cards">
        <Card id="card-td-table" eyebrow="For the TD table · after your game" title="Scan your scoresheet">
          <p className="mt-1 text-base font-semibold">{SCANNER_ADDRESS}</p>
          <ol className="mt-3 space-y-2 text-[13px] leading-snug">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex gap-3">
                <span className="w-6 shrink-0 text-lg font-bold">{i + 1}.</span>
                <span><strong className="block text-[15px]">{step.title}</strong>{step.words}</span>
              </li>
            ))}
          </ol>
        </Card>

        <p aria-hidden="true" className="my-6 border-t-2 border-dashed border-current pt-1 text-center text-[10px] uppercase tracking-wide">
          Cut here · 2 cards on each sheet
        </p>

        <Card id="card-photo-tips" eyebrow="Photo tips · hand out with scoresheets" title="Get a clean read">
          <ul className="mt-3 grid gap-2 text-[13px] sm:grid-cols-3">
            {PHOTO_CHECKS.map((check) => (
              <li key={check.words} data-verdict={check.verdict} className="border border-current p-2">
                <strong className="block">{check.verdict}</strong>
                {check.words}
              </li>
            ))}
          </ul>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-[13px] leading-snug">
            {TIPS.map((tip) => <li key={tip}>{tip}</li>)}
          </ul>
        </Card>
      </KitPage>
    </div>
  )
}
