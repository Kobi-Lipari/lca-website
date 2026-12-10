// src/components/home/HomeHero.tsx
//
// The homepage hero: one still block on the navy ground, chosen by the
// calendar (domain/events/homeHero.ts). Nothing moves or advances, and every
// rung has exactly one primary action. A partner event never gets a Register
// button or a count. In the quiet and clubs rungs the three doors sit inside
// the hero and the doors band below is left out.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DateBlock } from '@/components/DateBlock'
import { DoorsHero as Doors } from '@/components/home/DoorsHero'
import { eventDates, eventLink, placeLine, spotsLine } from '@/components/home/eventWords'
import type { HeroPick } from '@domain/events/homeHero'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { ACTION_SIZE } from '@/lib/brand'
import { cn } from '@/lib/utils'

/** The hero holds this height while the feed loads, so nothing below it moves. */
export const HERO_MIN_HEIGHT = 'min-h-[19rem] sm:min-h-[16rem]'

const shell = 'border-b-[3px] border-lca-gold bg-brand-navy px-4 py-10 text-white sm:px-6 sm:py-14'

export function HomeHeroSkeleton() {
  return <div aria-hidden="true" className={cn(shell, HERO_MIN_HEIGHT)} data-slot="home-hero-skeleton" />
}

/** A tag on the navy ground: words in an outline, never colour alone. */
function HeroTag({ gold = false, children }: { gold?: boolean; children: ReactNode }) {
  return (
    <span className={cn('rounded-full border px-2.5 py-0.5 text-xs font-medium', gold ? 'border-lca-gold text-white' : 'border-white/40 text-white')}>
      {children}
    </span>
  )
}

const EYEBROW: Record<string, string> = {
  eventDay: 'Happening now',
  lastCall: 'Last call to register',
  register: 'Registration is open',
  announced: 'Coming up',
}

function EventHero({ pick }: { pick: HeroPick<UnifiedTournament> }) {
  const e = pick.event!
  const link = eventLink(e)
  const partner = e.source !== 'lca'
  const eyebrow: string = partner ? ((pick.daysAway ?? 99) <= 7 ? 'This weekend in Louisiana' : 'Coming up in Louisiana') : (EYEBROW[pick.mode] ?? 'Coming up')
  const spots = spotsLine(e)
  const place = placeLine(e)
  const open = pick.registration === 'open'
  const primary = partner
    ? 'See the event details'
    : open && pick.mode !== 'eventDay' ? 'Register now' : pick.mode === 'eventDay' ? 'See the event' : 'See the event details'

  return (
    <div className={cn('mx-auto flex max-w-6xl flex-col gap-6 sm:flex-row sm:items-center sm:gap-8', HERO_MIN_HEIGHT)}>
      <DateBlock value={e.start_date.slice(0, 10)} endValue={e.end_date?.slice(0, 10)} className="self-start sm:size-24" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-semibold uppercase tracking-wider text-gold-on-dark-badge">{eyebrow}</p>
          {pick.mode === 'eventDay' && <HeroTag gold>Today</HeroTag>}
          {!partner && pick.registration === 'full' && <HeroTag>Event full</HeroTag>}
          {!partner && pick.registration === 'closed' && pick.mode !== 'eventDay' && <HeroTag>Registration closed</HeroTag>}
          <HeroTag gold={!partner}>{partner ? 'Partner event' : 'LCA event'}</HeroTag>
        </div>
        <h1 className="mt-3 text-balance text-3xl font-bold leading-tight tracking-tight sm:text-4xl">{e.name}</h1>
        <p className="mt-2 text-base text-white/80">{eventDates(e)}{place ? ` · ${place}` : ''}</p>
        {spots && <p className="mt-1 text-sm text-white/70">{spots}</p>}
        {partner && <p className="mt-1 text-sm text-white/70">Registers on the organizer's site</p>}
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
          {link && (
            <Button asChild variant="gold" size="lg" className={ACTION_SIZE}>
              {link.external ? (
                <a href={link.href} target="_blank" rel="noopener noreferrer">{primary}<ArrowUpRight aria-hidden="true" className="size-4" /><span className="sr-only"> (opens in a new tab)</span></a>
              ) : (
                <Link to={link.href}>{primary}</Link>
              )}
            </Button>
          )}
          <Link to="/tournaments" className="inline-flex min-h-11 items-center text-sm font-medium text-white underline-offset-4 hover:underline">All tournaments</Link>
        </div>
      </div>
    </div>
  )
}

function DoorsHero({ mode }: { mode: 'quiet' | 'clubs' }) {
  const quiet = mode === 'quiet'
  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-balance text-3xl font-bold leading-tight tracking-tight sm:text-4xl">Play. Compete. Connect.</h1>
      <p className="mt-3 max-w-xl text-base text-white/80">
        {quiet ? 'No tournament starts in the next few weeks. Clubs meet all year, so there is always a game to find.' : 'Tournaments, scholastic programs and clubs across Louisiana.'}
      </p>
      <div className="mt-6">
        <Button asChild variant="gold" size="lg" className={ACTION_SIZE}>
          <Link to={quiet ? '/tournaments' : '/clubs'}>{quiet ? 'See upcoming tournaments' : 'Find a club'}</Link>
        </Button>
      </div>
      <Doors />
    </div>
  )
}

export function HomeHero({ pick }: { pick: HeroPick<UnifiedTournament> }) {
  const doorsInHero = pick.mode === 'quiet' || pick.mode === 'clubs'
  return (
    <section aria-label="Next at LCA" data-hero-mode={pick.mode} className={shell}>
      {doorsInHero ? <DoorsHero mode={pick.mode as 'quiet' | 'clubs'} /> : <EventHero pick={pick} />}
    </section>
  )
}
