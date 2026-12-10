// src/areas/events/components/Glossary.tsx
//
// Chess words in plain English. Each word opens its meaning in place; there is
// no page to leave. A native disclosure, so it works from the keyboard and a
// screen reader announces its state.
import { CHESS_WORDS } from '@/areas/events/scholasticGuide'

export function Glossary() {
  return (
    <div className="divide-y divide-hairline rounded-2xl border border-hairline bg-surface">
      {CHESS_WORDS.map((w) => (
        <details key={w.term} className="group">
          <summary className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 px-4 py-2 font-heading text-lg font-bold text-ink focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus">
            <span>{w.term}</span>
            <span aria-hidden="true" className="text-ink-muted group-open:rotate-45">+</span>
          </summary>
          <p className="px-4 pb-3 text-base text-ink-muted">{w.plain}</p>
        </details>
      ))}
    </div>
  )
}
