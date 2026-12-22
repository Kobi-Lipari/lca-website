// src/components/forms/WhatNext.tsx
//
// "What happens next": the quiet panel beside a short form (switch
// centeredForms, look and feel review change 14), and under it on a phone.
// It says only what the code does once the form is sent: each page that draws
// it names, beside its words, the file that does it.
import { useId } from 'react'

export function WhatNext({ steps, note }: { steps: readonly string[]; note?: string }) {
  const id = useId()
  return (
    <aside aria-labelledby={id} data-slot="what-next">
      <h2 id={id} className="text-xl font-bold text-ink">What happens next</h2>
      <ol className="mt-3 space-y-3">
        {steps.map((step, i) => (
          <li key={step} className="flex gap-3 text-sm leading-relaxed text-ink">
            <span aria-hidden="true" className="flex size-6 flex-none items-center justify-center rounded-full border border-hairline text-xs font-semibold tabular-nums">{i + 1}</span>
            <span className="min-w-0">{step}</span>
          </li>
        ))}
      </ol>
      {note && <p className="mt-4 text-sm leading-relaxed text-ink-muted">{note}</p>}
    </aside>
  )
}
