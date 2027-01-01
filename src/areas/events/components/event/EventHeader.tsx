// src/areas/events/components/event/EventHeader.tsx
//
// The top of the unified event page (WS05): the navy band with the title, the
// stage's status tag, the dates with weekdays, the city and the key facts,
// then the sticky sub navigation. Both read the event as the page loaded it.

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Calendar, ChevronRight, Clock, MapPin, Users } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { FollowStar } from '@/areas/live'
import { WithSeal } from '@/components/PageSeal'
import { FEATURES } from '@/lib/features'
import { spellTimeControl } from '@/lib/format'
import { cn } from '@/lib/utils'
import { daysToStart, eventDatesText, type EventStage } from '@domain/events/eventPage'
import { spotsWords } from '../../registerWords'

/** The words each stage wears on the band, and whether the tag is the strong one. */
const STAGE_TAG: Record<EventStage, { label: string; strong: boolean }> = {
  before: { label: 'Registration opens soon', strong: false },
  open: { label: 'Registration open', strong: true },
  closed: { label: 'Online registration closed', strong: false },
  live: { label: 'In progress', strong: true },
  finished: { label: 'Finished', strong: false },
}

/** The band's tags, on its navy: a white outline with white words, or a gold fill with navy words for the strong one. */
const TAG_QUIET = 'rounded-full border border-white/40 px-2.5 py-0.5 text-xs font-medium text-white'
const TAG_STRONG = 'rounded-full bg-lca-gold px-2.5 py-0.5 text-xs font-semibold text-brand-navy'

export interface EventBandProps {
  name: string
  date: string
  endDate: string | null
  location: string
  rounds: number
  timeControl: string | null
  isRated: boolean
  isStateChampionship: boolean
  stage: EventStage
  nowMs: number
  /** Entered players, and the overall limit when there is one. */
  entered: number
  limit: number | null
  hasPairings: boolean
  tournamentId: string
  /** A cancelled event has no Round 1 to count down to. */
  cancelled?: boolean
}

/** "12 days to Round 1", "Round 1 is tomorrow" or nothing once the event has begun. */
function countdown(stage: EventStage, date: string, nowMs: number): string | null {
  if (stage === 'live' || stage === 'finished') return null
  const days = daysToStart(date, nowMs)
  if (days === 0) return 'Round 1 is today'
  if (days === 1) return 'Round 1 is tomorrow'
  return `${days} days to Round 1`
}

export function EventBand(p: EventBandProps) {
  const tag = STAGE_TAG[p.stage]
  const left = p.cancelled ? null : countdown(p.stage, p.date, p.nowMs)
  return (
    <section className="border-b-[3px] border-lca-gold bg-brand-navy text-white">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-10">
        {!FEATURES.pageHeaderSeal && (
          <Link to="/tournaments" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-white/70 transition-colors hover:text-lca-gold">
            <ArrowLeft className="size-3.5" /> All tournaments
          </Link>
        )}

        <div className={cn(!FEATURES.pageHeaderSeal && 'mt-3', 'flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between')}>
          <WithSeal trail={[{ label: 'Home', to: '/' }, { label: 'Tournaments', to: '/tournaments' }, { label: p.name }]}>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className={tag.strong && !p.cancelled ? TAG_STRONG : TAG_QUIET}>{p.cancelled ? 'Cancelled' : tag.label}</span>
              <span className={TAG_QUIET}>{p.isRated ? 'US Chess rated' : 'Unrated'}</span>
              {p.isStateChampionship && (
                <Link to="/champions" className="inline-flex min-h-11 items-center rounded-full bg-lca-gold px-2.5 py-0.5 text-xs font-semibold text-brand-navy hover:bg-lca-gold/90">
                  State Championship
                </Link>
              )}
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">{p.name}</h1>
            <FollowStar kind="event" targetKey={p.tournamentId} name={p.name} showWord onDark />

            <dl className="mt-4 flex flex-col gap-2 text-sm text-white/80 sm:flex-row sm:flex-wrap sm:gap-x-6">
              <div className="inline-flex items-center gap-1.5">
                <dt className="sr-only">Dates</dt>
                <Calendar className="size-4 shrink-0 text-lca-gold" aria-hidden />
                <dd>{eventDatesText(p.date, p.endDate)}</dd>
              </div>
              <div className="inline-flex items-center gap-1.5">
                <dt className="sr-only">City</dt>
                <MapPin className="size-4 shrink-0 text-lca-gold" aria-hidden />
                <dd>{p.location}</dd>
              </div>
              <div className="inline-flex items-center gap-1.5">
                <dt className="sr-only">Format</dt>
                <Clock className="size-4 shrink-0 text-lca-gold" aria-hidden />
                <dd>{p.rounds} rounds{p.timeControl ? ` · ${spellTimeControl(p.timeControl)}` : ''}</dd>
              </div>
              <div className="inline-flex items-center gap-1.5">
                <dt className="sr-only">Entries</dt>
                <Users className="size-4 shrink-0 text-lca-gold" aria-hidden />
                <dd>{spotsWords(p.entered, p.limit)}</dd>
              </div>
            </dl>
          </WithSeal>

          <div className="flex shrink-0 flex-wrap items-center gap-3">
            {left && <p className="text-sm font-medium text-white/80">{left}</p>}
            {p.hasPairings ? (
              <Button asChild size="sm" variant="outline" className="min-h-11 border-lca-gold/50 bg-lca-gold/15 text-white hover:bg-lca-gold/25 hover:text-white">
                <Link to={`/tournaments/${p.tournamentId}/pairings`}>
                  {p.stage === 'finished' ? 'See results' : 'See pairings'} <ChevronRight className="ml-1 size-3.5" />
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  )
}

export interface SubNavItem {
  /** The block's id, without the hash; or a route for a link to another page. */
  id: string
  label: string
  to?: string
  /** A link not yet usable: drawn, announced as unavailable and not followed. */
  disabled?: boolean
}

/**
 * The sticky sub navigation: each item scrolls to its block by hash, so every
 * block is deep-linkable, and the block in view is marked. Pairings and
 * Standings go to the pairings page once it is published and are
 * aria-disabled before.
 */
export function EventSubNav({ items }: { items: readonly SubNavItem[] }) {
  const [active, setActive] = useState(items[0]?.id ?? '')

  useEffect(() => {
    const ids = items.filter((i) => !i.to).map((i) => i.id)
    if (typeof IntersectionObserver === 'undefined') return
    const seen = new Set<string>()
    const observer = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) seen.add(e.target.id)
        else seen.delete(e.target.id)
      }
      const first = ids.find((id) => seen.has(id))
      if (first) setActive(first)
    }, { rootMargin: '-120px 0px -55% 0px' })
    for (const id of ids) {
      const el = document.getElementById(id)
      if (el) observer.observe(el)
    }
    return () => observer.disconnect()
  }, [items])

  const base = 'inline-flex min-h-11 items-center whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors'
  return (
    <nav aria-label="On this page" className="sticky top-16 z-30 border-b bg-background/95 backdrop-blur print:hidden [@media(max-height:500px)]:static">
      <ul className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 sm:px-6">
        {items.map((item) => (
          <li key={item.id}>
            {item.disabled ? (
              <span aria-disabled="true" className={cn(base, 'cursor-not-allowed border-transparent text-muted-foreground/60')}>
                {item.label}
              </span>
            ) : item.to ? (
              <Link to={item.to} className={cn(base, 'border-transparent text-muted-foreground hover:text-ink')}>{item.label}</Link>
            ) : (
              <a
                href={`#${item.id}`}
                aria-current={active === item.id ? 'location' : undefined}
                onClick={() => setActive(item.id)}
                className={cn(base, active === item.id ? 'border-lca-gold text-ink' : 'border-transparent text-muted-foreground hover:text-ink')}
              >
                {item.label}
              </a>
            )}
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** The note under the band that says what the stage means, with the one next step. */
export function StageNotice({ stage, children }: { stage: EventStage; children: React.ReactNode }) {
  const tone: Record<EventStage, string> = {
    before: 'border-info-200 bg-info-50',
    open: 'border-ok-200 bg-ok-50',
    closed: 'border-lca-gold/50 bg-status-soon-tint',
    live: 'border-ok-200 bg-ok-50',
    finished: 'border-border bg-muted/40',
  }
  return (
    <div role="status" className={cn('rounded-xl border p-4 text-sm text-ink', tone[stage])}>{children}</div>
  )
}
