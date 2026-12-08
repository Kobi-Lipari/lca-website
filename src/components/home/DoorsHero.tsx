// src/components/home/DoorsHero.tsx
//
// The three doors on the hero's navy ground, in the quiet and clubs rungs.
// The same doors and links as the band below the news (DoorsBand.tsx), drawn
// as outlined panels on the navy itself, so no light card sits inside the hero.
import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { DoorLinks } from '@/components/home/DoorLinks'
import { doors } from '@/components/home/doorsData'
import { cn } from '@/lib/utils'

export function DoorsHero() {
  const [open, setOpen] = useState<string | null>(null)
  const list = doors()
  return (
    <section aria-labelledby="doors-heading" className="mt-8">
      <h2 id="doors-heading" className="sr-only">Where do you want to start?</h2>
      {/* A phone: one door open at a time. */}
      <div className="mt-4 divide-y divide-white/15 rounded-xl border border-white/20 sm:hidden">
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
                  className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left text-base font-semibold text-white"
                >
                  {d.title}
                  <ChevronDown aria-hidden="true" className={cn('size-4 shrink-0', isOpen && 'rotate-180')} />
                </button>
              </h3>
              <div id={`door-${d.id}`} hidden={!isOpen} className="px-4 pb-4"><DoorLinks door={d} hero /></div>
            </div>
          )
        })}
      </div>
      {/* A tablet and up: the three side by side. */}
      <div className="mt-5 hidden gap-4 sm:grid sm:grid-cols-3">
        {list.map((d) => (
          <div key={d.id} className="rounded-xl border border-white/20 p-5">
            <h3 className="text-base font-semibold text-white">{d.title}</h3>
            <p className="mb-4 mt-1 text-sm text-white/70">{d.note}</p>
            <DoorLinks door={d} hero />
          </div>
        ))}
      </div>
    </section>
  )
}
