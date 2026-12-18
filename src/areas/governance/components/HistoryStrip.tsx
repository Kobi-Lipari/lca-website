// src/areas/governance/components/HistoryStrip.tsx
//
// "Our history, in dates": a short strip under "Who we are" on About LCA.
// An ordered list, one date and one sentence per item. The dots and the line
// are decoration only, so they are hidden from assistive technology. Upright
// with the dots down the left on a phone; across in columns where the page has
// its side menu. It reads the champion rows the site already serves and draws
// nothing until they arrive (or if they do not).
import { useEffect, useState } from 'react'
import { getChampions } from '@/areas/events/api'
import { historyItems, type HistoryItem } from '@/areas/governance/aboutHistory'

export function HistoryStrip() {
  const [items, setItems] = useState<HistoryItem[] | null>(null)
  useEffect(() => {
    let live = true
    getChampions().then((d) => live && setItems(historyItems(d.champions))).catch(() => live && setItems([]))
    return () => { live = false }
  }, [])
  // While the rows arrive the strip's room is kept, so the words below do not jump; with none to show it leaves no gap.
  if (!items) return <div aria-hidden="true" className="mt-6 min-h-[24rem] lg:min-h-[11rem]" />
  if (items.length === 0) return null
  return (
    <section aria-labelledby="history-title" data-slot="about-history" className="mt-6 border-t border-hairline pt-5">
      <h3 id="history-title" className="mb-4 text-xs font-bold uppercase tracking-widest text-ink">Our history, in dates</h3>
      <ol className="grid grid-cols-1 gap-y-5 lg:grid-flow-col lg:auto-cols-fr lg:gap-x-6">
        {items.map((item, i) => (
          <li key={item.year} className="relative pl-7 lg:pl-0 lg:pt-7">
            {/* The line to the next dot, and the dot: decoration. */}
            {i < items.length - 1 && (
              <span aria-hidden="true" className="absolute bottom-[-1.25rem] left-[0.4375rem] top-4 w-0.5 bg-lca-gold/60 lg:bottom-auto lg:left-4 lg:right-[-1.5rem] lg:top-[0.4375rem] lg:h-0.5 lg:w-auto" />
            )}
            <span aria-hidden="true" className="absolute left-0 top-1 size-4 rounded-full border-2 border-ink bg-lca-gold lg:top-0" />
            <p className="text-base font-bold leading-tight text-ink">{item.year}</p>
            <p className="mt-1 text-base leading-relaxed text-ink lg:text-sm">{item.text}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
