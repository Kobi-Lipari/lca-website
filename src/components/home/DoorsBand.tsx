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
import { DoorRows } from '@/components/home/DoorRows'
import { doors, doorsV2 } from '@/components/home/doorsData'
import { listClubTarget } from '@/components/home/listClubTarget'
import { LIGHTER_DOOR_DROPS, LIGHTER_H2, lighterOn } from '@/components/home/lighterData'
import { DISPLAY } from '@/components/home/homeType'
import { useAuth } from '@/contexts/auth-context'
import { FEATURES } from '@/lib/features'
import { cn } from '@/lib/utils'

/**
 * The Start here band: the three door cards of the spec (section 5.5) while homeDoorsV2 is on, otherwise the
 * band as it was.
 */
export function DoorsBand() {
  return FEATURES.homeDoorsV2 ? <DoorsBandV2 /> : <DoorsBandOld />
}

/** Start here as three cards on the soft ground, each with a gold top border and its links as rows. */
export function DoorsBandV2() {
  const { role, member, managedClubs } = useAuth()
  const list = doorsV2(listClubTarget({ role, member, managedClubs }))
  const light = lighterOn()
  return (
    <section aria-labelledby="doors-heading" className="border-y border-hairline bg-surface-2 px-4 py-7 sm:px-7 lg:px-10 lg:py-11">
      <div className="mx-auto max-w-[1120px]">
        <h2 id="doors-heading" className={cn(DISPLAY, light ? LIGHTER_H2 : 'text-[23px] sm:text-[28px]', 'text-ink')}>Where do you want to start?</h2>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {list.map((d) => (
            <div key={d.id} className="rounded-[10px] border border-t-[3px] border-hairline border-t-gold bg-surface p-5">
              <h3 className={cn(DISPLAY, 'text-[20px] text-ink')}>{d.title}</h3>
              {light ? <div className="mb-2" /> : <p className="mb-3 mt-1.5 text-sm leading-normal text-ink-muted">{d.note}</p>}
              <DoorRows door={light ? { ...d, links: d.links.filter((l) => !LIGHTER_DOOR_DROPS[d.id]?.includes(l.label)) } : d} />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function DoorsBandOld() {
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
