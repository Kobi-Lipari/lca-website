// src/components/home/UpcomingList.tsx
//
// The next six events in Louisiana as dated rows, the hero's own event left
// out: a date tile, the name, the place, an LCA or Partner tag and, on LCA
// rows only, how full the event is. Partner rows say they register on the
// organizer's site. A row that is full or closed says so in words.
import { ORGANIZER_SITE_WORDS } from '@/lib/eventRowWords'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { DateBlock } from '@/components/DateBlock'
import { StatusBadge } from '@/components/StatusBadge'
import { eventDates, eventLink, eventTags, placeLine, rowDates, spotsLine } from '@/components/home/eventWords'
import { EVENT_FILTERS, NEAR_MILES, filterRows, listRows, listSummary, type EventFilter } from '@/components/home/homeRows'
import { HomeDateBlock } from '@/components/home/HomeDateBlock'
import { HOME_HEADING } from '@/components/home/SideCard'
import { SidePanel } from '@/components/home/SidePanel'
import { SubscribeCard } from '@/components/home/SubscribeCard'
import type { SideClub } from '@/components/home/sideCardData'
import { FEATURES } from '@/lib/features'
import { navEntry } from '@/lib/nav'
import { eventIcs } from '@/lib/eventCalendar'
import { cn } from '@/lib/utils'
import { centralDay } from '@domain/events/weekendCard'
import { milesBetween } from '@domain/clubs/distance'
import { registrationOf } from '@domain/events/homeHero'
import type { ApiChampion } from '@/areas/events/api'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { isCancelled } from '@domain/events/cancelled'
import { CancelledTag } from '@/components/CancelledTag'

function Row({ t }: { t: UnifiedTournament }) {
  const link = eventLink(t)
  const reg = registrationOf(t)
  const spots = spotsLine(t)
  const place = placeLine(t)
  const body = (
    <>
      <DateBlock value={t.start_date.slice(0, 10)} endValue={t.end_date?.slice(0, 10)} />
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold text-ink">{t.name}</span>
        <span className="mt-0.5 block text-sm text-ink-muted">{eventDates(t)}{place ? ` · ${place}` : ''}</span>
        <span className="mt-2 flex flex-wrap items-center gap-2">
          <StatusBadge status={t.source === 'lca' ? 'lca' : 'partner'} on="light" />
          {reg === 'open' && <StatusBadge status="open" on="light" />}
          {reg === 'full' && <StatusBadge status="full" on="light" />}
          {reg === 'closed' && (isCancelled(t.cancelled_at) ? <CancelledTag /> : <StatusBadge status="closed" on="light" />)}
          {spots && <span className="text-sm text-ink-muted">{spots}</span>}
          {t.source !== 'lca' && <span className="inline-flex items-center gap-1 text-sm text-ink-muted">{ORGANIZER_SITE_WORDS} <ArrowUpRight aria-hidden="true" className="size-3.5" /></span>}
        </span>
      </span>
    </>
  )
  const cls = 'flex items-start gap-4 px-4 py-4 transition-colors hover:bg-muted/40 sm:px-5'
  if (!link) return <div className={cls}>{body}</div>
  return link.external
    ? <a href={link.href} target="_blank" rel="noopener noreferrer" className={cls}>{body}<span className="sr-only"> (opens in a new tab)</span></a>
    : <Link to={link.href} className={cls}>{body}</Link>
}

/** What the side panel layout reads: every event the home feed gives, the club list and the champions. */
export interface HomeEventsData {
  events: UnifiedTournament[]
  clubs: SideClub[]
  champions: ApiChampion[]
  /** The calendar could not be loaded: the list and the weekend card say so, and never read the empty list as no events. */
  failed?: boolean
}

export function UpcomingList({ rows, loading, data }: { rows: UnifiedTournament[]; loading: boolean; data?: HomeEventsData }) {
  if (FEATURES.homeSidePanel && data) return <HomeEventsSection {...data} loading={loading} />
  return (
    <section aria-labelledby="upcoming-heading" className="border-b border-border px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="flex items-end justify-between gap-4">
          <h2 id="upcoming-heading" className="text-xl font-bold text-ink sm:text-2xl">Upcoming in Louisiana</h2>
          <Link to="/tournaments" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-ink hover:underline">All tournaments <ArrowRight aria-hidden="true" className="size-3.5" /></Link>
        </div>
        <div className="mt-5 divide-y divide-hairline overflow-hidden rounded-xl border border-hairline bg-surface">
          {loading ? (
            Array.from({ length: 3 }, (_, i) => <div key={i} aria-hidden="true" className="h-[7.25rem] bg-muted/40" />)
          ) : rows.length === 0 ? (
            <p className="px-5 py-8 text-sm text-ink-muted">No other tournaments are listed right now. <Link to="/clubs" className="font-medium text-ink underline underline-offset-4">Find a club</Link> to play in the meantime.</p>
          ) : (
            rows.map((t) => <Row key={`${t.source}-${t.id}`} t={t} />)
          )}
        </div>
      </div>
    </section>
  )
}

// The side panel layout (build spec 5.4): the heading row, the filter chips, the dated rows and the cards beside them.

/** Saves one event as a calendar file, made in the browser; nothing is sent anywhere. */
function saveEventCalendar(t: UnifiedTournament): void {
  const link = eventLink(t)
  const url = link ? (link.external ? link.href : `${window.location.origin}${link.href}`) : window.location.origin
  const place = [t.venue, placeLine(t)].filter(Boolean).join(', ')
  const blob = new Blob([eventIcs({ name: t.name, date: t.start_date, endDate: t.end_date, place, url })], { type: 'text/calendar;charset=utf-8' })
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = `${t.name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'event'}.ics`
  document.body.appendChild(a)
  a.click()
  a.remove()
  // The browser starts the save after the click returns, so the address is let go a little later, not at once.
  setTimeout(() => URL.revokeObjectURL(href), 10_000)
}

const ROW_ACTION = 'inline-flex min-h-11 items-center -my-3 text-[13px] font-semibold'

function EventRow({ t }: { t: UnifiedTournament }) {
  const link = eventLink(t)
  const place = placeLine(t)
  const tags = eventTags(t)
  return (
    <li className="flex items-start gap-3.5 px-3.5 py-4 min-[601px]:gap-4 min-[601px]:px-[18px]">
      <HomeDateBlock value={t.start_date.slice(0, 10)} endValue={t.end_date?.slice(0, 10)} />
      <div className="min-w-0 flex-1">
        <h3 className="text-base leading-[1.3] font-semibold text-ink">{t.name}</h3>
        <p className="mt-0.5 text-[13px] text-ink-muted min-[901px]:text-xs">{rowDates(t)}{place ? ` · ${place}` : ''}</p>
        <div className="mt-2 flex flex-wrap gap-x-[18px]">
          {link && (link.external
            ? <a href={link.href} target="_blank" rel="noopener noreferrer" className={cn(ROW_ACTION, 'text-gold-ink hover:underline')}>Details <span aria-hidden="true">→</span><span className="sr-only"> for {t.name} (opens in a new tab)</span></a>
            : <Link to={link.href} className={cn(ROW_ACTION, 'text-gold-ink hover:underline')}>Details <span aria-hidden="true">→</span><span className="sr-only"> for {t.name}</span></Link>)}
          <button type="button" onClick={() => saveEventCalendar(t)} className={cn(ROW_ACTION, 'text-ink-muted hover:text-ink hover:underline')}>
            <span aria-hidden="true">+&nbsp;</span>Add to calendar{' '}<span className="sr-only">for {t.name}</span>
          </button>
        </div>
      </div>
      {tags.length > 0 && (
        <ul aria-label="Tags" className="hidden flex-none gap-1.5 min-[601px]:flex">
          {tags.map((tag) => <li key={tag} className="rounded-full border border-hairline px-2.5 py-0.5 text-xs text-ink">{tag}</li>)}
        </ul>
      )}
    </li>
  )
}

type NearState = { kind: 'off' } | { kind: 'asking' } | { kind: 'denied' } | { kind: 'ready'; within: (city: string | null) => boolean }

/**
 * Asks for the visitor's place once and says which cities lie within NEAR_MILES of it: the cities of the clubs
 * that are, by the pins the club list holds. Partner events carry no pin of their own, so a club's city stands
 * for the place; an event in a city with no pinned club is not near.
 */
function askForPlace(clubs: readonly SideClub[], done: (state: NearState) => void): void {
  if (typeof navigator === 'undefined' || !navigator.geolocation) { done({ kind: 'denied' }); return }
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const here = { latitude: pos.coords.latitude, longitude: pos.coords.longitude }
      const cities = new Set(clubs
        .filter((c) => c.city && typeof c.latitude === 'number' && typeof c.longitude === 'number' && milesBetween(here, { latitude: c.latitude, longitude: c.longitude }) <= NEAR_MILES)
        .map((c) => (c.city as string).trim().toLowerCase()))
      done({ kind: 'ready', within: (city) => !!city && cities.has(city.trim().toLowerCase()) })
    },
    () => done({ kind: 'denied' }),
    { maximumAge: 600_000, timeout: 10_000 },
  )
}

/** The homepage's event list with its side panel (the homeSidePanel switch). */
export function HomeEventsSection({ events, clubs, champions, failed = false, loading, now, width }: HomeEventsData & { loading: boolean; now?: Date; width?: number }) {
  const [clock] = useState(() => new Date())
  const at = now ?? clock
  const [filter, setFilter] = useState<EventFilter>('all')
  const [near, setNear] = useState<NearState>({ kind: 'off' })
  const all = listRows(events, centralDay(at))
  const shown = filterRows(all, filter, near.kind === 'ready' ? near : null)
  const empty = !loading && !failed && all.length === 0

  function choose(next: EventFilter) {
    setFilter(next)
    if (next === 'near' && near.kind === 'off') {
      setNear({ kind: 'asking' })
      askForPlace(clubs, setNear)
    }
  }

  return (
    <section aria-labelledby="events-heading" className="px-[18px] py-7 min-[601px]:px-7 min-[601px]:py-[34px] min-[1100px]:px-10 min-[1100px]:py-11">
      <div className="mx-auto grid max-w-[1320px] items-start gap-8 min-[1100px]:grid-cols-[2.2fr_1fr]">
        <div className="min-w-0">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 id="events-heading" className={`${HOME_HEADING} text-[23px] text-ink min-[601px]:text-[28px]`}>Coming up</h2>
              {!loading && !failed && all.length > 0 && <p className="mt-1 text-[13px] text-ink-muted min-[901px]:text-xs">{listSummary(all)}</p>}
            </div>
            <Link to={navEntry('tournaments').href ?? ''} className="inline-flex min-h-11 items-center text-sm font-semibold whitespace-nowrap text-gold-ink hover:underline">All tournaments <span aria-hidden="true">&nbsp;→</span></Link>
          </div>

          {!empty && !failed && (
            <div role="group" aria-label="Filter events" className="mt-3 flex flex-wrap gap-x-2">
              {EVENT_FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  aria-pressed={filter === f.key}
                  onClick={() => choose(f.key)}
                  className={cn(
                    'inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border px-3 text-[13px] font-medium',
                    filter === f.key ? 'border-ink bg-ink text-ground' : 'border-hairline bg-surface text-ink hover:bg-surface-2',
                  )}
                >{f.label}</button>
              ))}
            </div>
          )}
          <p role="status" className={near.kind === 'asking' || (filter === 'near' && near.kind === 'denied') ? 'mt-1 text-[13px] text-ink-muted' : 'sr-only'}>
            {near.kind === 'asking' && filter === 'near' ? 'Finding events near you…' : filter === 'near' && near.kind === 'denied' ? 'Your location is not available, so every event is shown.' : ''}
          </p>

          <div className="mt-3">
            {failed ? (
              <p role="status" className="rounded-[10px] border border-hairline bg-surface px-5 py-6 text-base text-ink">
                The calendar could not be loaded right now. Try again in a moment, or <Link to={navEntry('tournaments').href ?? ''} className="font-semibold text-ink underline">open the tournaments page</Link>.
              </p>
            ) : loading ? (
              <div className="divide-y divide-hairline overflow-hidden rounded-[10px] border border-hairline bg-surface">
                {Array.from({ length: 3 }, (_, i) => <div key={i} aria-hidden="true" className="h-[7.25rem] bg-surface-2/60" />)}
              </div>
            ) : empty ? (
              <div className="space-y-3.5">
                <p className="rounded-[10px] border border-hairline bg-surface px-5 py-6 text-base text-ink">Nothing on the calendar right now.</p>
                <SubscribeCard labelId="empty-subscribe" />
              </div>
            ) : shown.length === 0 ? (
              <p role="status" className="rounded-[10px] border border-hairline bg-surface px-5 py-6 text-sm text-ink">
                Nothing matches this filter right now.{' '}
                <button type="button" onClick={() => setFilter('all')} className="font-semibold text-gold-ink underline">Show all events</button>
              </p>
            ) : (
              <ul className="divide-y divide-hairline overflow-hidden rounded-[10px] border border-hairline bg-surface">
                {shown.map((t) => <EventRow key={`${t.source}-${t.id}`} t={t} />)}
              </ul>
            )}
          </div>
        </div>
        {!loading && <SidePanel events={events} clubs={clubs} champions={champions} now={at} width={width} failed={failed} omit={empty ? ['subscribe'] : undefined} />}
      </div>
    </section>
  )
}
