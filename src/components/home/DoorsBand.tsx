// src/components/home/DoorsBand.tsx
//
// The three doors: "I want to play", "My child plays" and "I run a club or
// tournament", each with three links into shared pages and a grey line under
// each link that names where it lands. This is the band below the news; on the
// hero's navy ground, in the quiet and clubs rungs, DoorsHero.tsx draws them.
// On a phone the band is an accordion, one door open at a time, each opened
// by a real button with aria-expanded and opening in place with no motion.
import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { DoorLinks } from '@/components/home/DoorLinks'
import { doors } from '@/components/home/doorsData'
import { cn } from '@/lib/utils'

export function DoorsBand() {
  const [open, setOpen] = useState<string | null>(null)
  const list = doors()
  return (
    <section aria-labelledby="doors-heading" className="border-b border-border bg-ground px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <h2 id="doors-heading" className="text-xl font-bold text-ink sm:text-2xl">Where do you want to start?</h2>
        {/* A phone: one door open at a time. */}
        <div className="mt-4 divide-y divide-hairline rounded-xl border border-hairline bg-surface sm:hidden">
          {list.map((d) => {
            const isOpen = open === d.id
            return (
              <div key={d.id}>
                <h3>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`door-${d.id}`}
                    onClick={() => setOpen(isOpen ? null : d.id)}
                    className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left text-base font-semibold text-ink"
                  >
                    {d.title}
                    <ChevronDown aria-hidden="true" className={cn('size-4 shrink-0', isOpen && 'rotate-180')} />
                  </button>
                </h3>
                <div id={`door-${d.id}`} hidden={!isOpen} className="px-4 pb-4"><DoorLinks door={d} hero={false} /></div>
              </div>
            )
          })}
        </div>
        {/* A tablet and up: the three side by side. */}
        <div className="mt-5 hidden gap-4 sm:grid sm:grid-cols-3">
          {list.map((d) => (
            <div key={d.id} className="rounded-xl border border-hairline bg-surface p-5">
              <h3 className="text-base font-semibold text-ink">{d.title}</h3>
              <p className="mb-4 mt-1 text-sm text-ink-muted">{d.note}</p>
              <DoorLinks door={d} hero={false} />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
