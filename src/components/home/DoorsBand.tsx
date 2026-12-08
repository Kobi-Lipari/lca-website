// src/components/home/DoorsBand.tsx
//
// The three doors: "I want to play", "My child plays" and "I run a club or
// tournament", each with three links into shared pages and a grey line under
// each link that names where it lands. Drawn once per page: in the band below
// the news, or, on the hero's navy ground, in the quiet and clubs rungs.
// On a phone the band is an accordion, one door open at a time, each opened
// by a real button with aria-expanded and opening in place with no motion.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import { navEntry, type NavId } from '@/lib/nav'
import { cn } from '@/lib/utils'

interface DoorLink { label: string; to: string; lands: string }
interface Door { id: string; title: string; note: string; links: DoorLink[] }

/** The doors: labels and addresses of the shared pages come from the navigation model. */
function doors(): Door[] {
  const to = (id: NavId, fallback: string) => navEntry(id).href ?? fallback
  return [
    {
      id: 'play',
      title: 'I want to play',
      note: 'Find a game near you.',
      links: [
        { label: 'Find a tournament', to: to('tournaments', '/tournaments'), lands: 'Tournaments' },
        { label: 'Find a club', to: to('clubs', '/clubs'), lands: 'Clubs' },
        { label: 'Join LCA', to: to('joinLca', '/membership'), lands: 'Membership' },
      ],
    },
    {
      id: 'child',
      title: 'My child plays',
      note: 'Chess for students and families.',
      links: [
        { label: 'Scholastic tournaments', to: '/tournaments?type=scholastic', lands: 'Tournaments' },
        { label: 'Scholastic programs', to: to('scholastic', '/scholastic'), lands: 'Scholastic' },
        { label: 'Find a club', to: to('clubs', '/clubs'), lands: 'Clubs' },
      ],
    },
    {
      id: 'run',
      title: 'I run a club or tournament',
      note: 'Tools for organizers.',
      links: [
        { label: 'Run a tournament', to: to('myLca', '/dashboard'), lands: 'My LCA' },
        { label: 'List or update your club', to: to('listClub', '/contact?subject=club'), lands: 'Contact' },
        { label: 'Suggest a club', to: to('suggestClub', '/clubs/suggest'), lands: 'Clubs' },
      ],
    },
  ]
}

function DoorLinks({ door, hero }: { door: Door; hero: boolean }) {
  return (
    <ul className="space-y-2.5">
      {door.links.map((l) => (
        <li key={l.label}>
          <Link to={l.to} className={cn('text-sm font-medium underline-offset-4 hover:underline', hero ? 'text-white' : 'text-ink')}>
            {l.label}
          </Link>
          <p className={cn('text-xs', hero ? 'text-white/60' : 'text-ink-muted')}>Opens {l.lands}</p>
        </li>
      ))}
    </ul>
  )
}

export function DoorsBand({ variant = 'band' }: { variant?: 'band' | 'hero' }) {
  const hero = variant === 'hero'
  const [open, setOpen] = useState<string | null>(null)
  const list = doors()
  return (
    <section aria-labelledby="doors-heading" className={hero ? 'mt-8' : 'border-b border-border bg-ground px-4 py-10 sm:px-6'}>
      <div className={hero ? '' : 'mx-auto max-w-6xl'}>
        {!hero && <h2 id="doors-heading" className="text-xl font-bold text-ink sm:text-2xl">Where do you want to start?</h2>}
        {hero && <h2 id="doors-heading" className="sr-only">Where do you want to start?</h2>}
        {/* A phone: one door open at a time. */}
        <div className={cn('mt-4 divide-y rounded-xl border sm:hidden', hero ? 'divide-white/15 border-white/20' : 'divide-hairline border-hairline bg-surface')}>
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
                    className={cn('flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left text-base font-semibold', hero ? 'text-white' : 'text-ink')}
                  >
                    {d.title}
                    <ChevronDown aria-hidden="true" className={cn('size-4 shrink-0', isOpen && 'rotate-180')} />
                  </button>
                </h3>
                <div id={`door-${d.id}`} hidden={!isOpen} className="px-4 pb-4"><DoorLinks door={d} hero={hero} /></div>
              </div>
            )
          })}
        </div>
        {/* A tablet and up: the three side by side. */}
        <div className="mt-5 hidden gap-4 sm:grid sm:grid-cols-3">
          {list.map((d) => (
            <div key={d.id} className={cn('rounded-xl border p-5', hero ? 'border-white/20 bg-white/5' : 'border-hairline bg-surface')}>
              <h3 className={cn('text-base font-semibold', hero ? 'text-white' : 'text-ink')}>{d.title}</h3>
              <p className={cn('mb-4 mt-1 text-sm', hero ? 'text-white/70' : 'text-ink-muted')}>{d.note}</p>
              <DoorLinks door={d} hero={hero} />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
