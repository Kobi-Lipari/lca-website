// src/components/home/LighterEvents.tsx
//
// "Coming up" on the lighter homepage: the next four events as dated rows (name, dates and place, and a Details link;
// no Add to calendar, which stays on the event's own page), the one side card for this weekend, and the club finder
// line. No chips, no count line: the heading and its one link, See all tournaments, say what is here and where the rest is.
import { Button } from '@/components/ui/button'
import { LoadNotice } from '@/components/LoadNotice'
import { SLOW_WORDS, useSlow } from '@/hooks/useSlow'
import { Suspense, lazy, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { actionLabel, ORGANIZER_SITE_WORDS } from '@/lib/eventRowWords'
import { SubscribeCard } from '@/components/home/SubscribeCard'
import { WeekendCard } from '@/components/home/WeekendCard'
import { SideCard, SideCardTitle, HOME_HEADING } from '@/components/home/SideCard'
import { HomeDateBlock } from '@/components/home/HomeDateBlock'
import { ClubFinderLine } from '@/components/home/ClubFinderLine'
import { eventLink, eventTags, placeLine, rowDates } from '@/components/home/eventWords'
import { listRows } from '@/components/home/homeRows'
import { LIGHTER_EVENT_COUNT, LIGHTER_H2 } from '@/components/home/lighterData'
import { sideData, type SideClub } from '@/components/home/sideCardData'
import { ONCE_WORDS, listRowsAfter, onceOn, tournamentSideOn } from '@/components/home/homeOnceData'
import { FEATURES } from '@/lib/features'
import { navEntry } from '@/lib/nav'
import { useSponsors } from '@/lib/siteSettings'
import { cn } from '@/lib/utils'
import { centralDay } from '@domain/events/weekendCard'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { CANCELLED_WORD, isCancelled } from '@domain/events/cancelled'

// The shared row is fetched only when the eventRow switch draws it, so it (with the button, the date tile and the arrow icon it
// shares with the lazy pages) stays out of the first load. The list is drawn after the calendar loads, so the wait is one row's height.
const EventRow = lazy(() => import('@/components/EventRow').then((m) => ({ default: m.EventRow })))

const DETAILS = 'inline-flex min-h-11 items-center -my-3 text-sm font-semibold text-ink underline underline-offset-4'

/** The shared event row (the eventRow switch): the same facts as the row below, drawn as one design on every page. */
function SharedRow({ t }: { t: UnifiedTournament }) {
  const link = eventLink(t)
  const lca = t.source === 'lca'
  return (
    <li>
      <Suspense fallback={<div aria-hidden="true" className="h-[7.25rem] bg-surface-2/60" />}>
      <EventRow
        name={t.name}
        start={t.start_date.slice(0, 10)}
        end={t.end_date?.slice(0, 10)}
        lca={lca}
        meta={[placeLine(t), !lca && t.organizer ? `Run by ${t.organizer}` : null]}
        tags={isCancelled(t.cancelled_at) ? [CANCELLED_WORD, ...eventTags(t)] : eventTags(t)}
        action={link ? { ...link, label: lca ? actionLabel(t.registration_status === 'open' && t.status !== 'completed') : link.external ? ORGANIZER_SITE_WORDS : 'Details' } : null}
      />
      </Suspense>
    </li>
  )
}

function LighterRow({ t }: { t: UnifiedTournament }) {
  if (FEATURES.eventRow) return <SharedRow t={t} />
  const link = eventLink(t)
  const place = placeLine(t)
  const tags = eventTags(t)
  return (
    <li className="flex items-start gap-3.5 px-3.5 py-4 min-[601px]:gap-4 min-[601px]:px-[18px]">
      <HomeDateBlock value={t.start_date.slice(0, 10)} endValue={t.end_date?.slice(0, 10)} />
      <div className="min-w-0 flex-1">
        <h3 className="text-base leading-[1.3] font-semibold text-ink">{t.name}</h3>
        <p className="mt-0.5 text-sm text-ink-muted">{rowDates(t)}{place ? ` · ${place}` : ''}</p>
        {link && (
          <div className="mt-2">
            {link.external
              ? <a href={link.href} target="_blank" rel="noopener noreferrer" className={DETAILS}>Details <span aria-hidden="true">→</span><span className="sr-only"> for {t.name} (opens in a new tab)</span></a>
              : <Link to={link.href} className={DETAILS}>Details <span aria-hidden="true">→</span><span className="sr-only"> for {t.name}</span></Link>}
          </div>
        )}
      </div>
      {tags.length > 0 && (
        <ul aria-label="Tags" className="hidden flex-none gap-1.5 min-[601px]:flex">
          {tags.map((tag) => <li key={tag} className="rounded-full border border-hairline px-2.5 py-0.5 text-xs text-ink">{tag}</li>)}
        </ul>
      )}
    </li>
  )
}

export interface LighterEventsProps {
  events: UnifiedTournament[]
  clubs: SideClub[]
  loading: boolean
  /** The calendar could not be loaded: the list and the weekend card say so, and never read the empty list as no events. */
  failed?: boolean
  now?: Date
  /** homeOnce: the event the hero's card shows, which the list leaves out along with the card's "Same weekend" rows. */
  hero?: UnifiedTournament | null
  /** Asks for the calendar again, after a failure or a long wait. */
  onRetry?: () => void
}

export function LighterEvents({ events, clubs, loading, failed = false, now, hero = null, onRetry }: LighterEventsProps) {
  const [slow, restartSlow] = useSlow(loading)
  const askAgain = () => { restartSlow(); onRetry?.() }
  const [clock] = useState(() => new Date())
  const at = now ?? clock
  // homeOnce: the club finder in the weekend card needs no sponsor rule. The tournament side (the hero card owns the next event, so
  // the list starts after it and its "Same weekend" rows) applies only while no
  // sponsor panel is at the top, since then there may be no tournament there; with a sponsor the list is as it was.
  const once = onceOn()
  const sponsors = useSponsors()
  const after = tournamentSideOn(sponsors)
  const rows = useMemo(() => (after ? listRowsAfter(events, hero, at.getTime(), LIGHTER_EVENT_COUNT) : listRows(events, centralDay(at)).slice(0, LIGHTER_EVENT_COUNT)), [after, events, hero, at])
  // "After that" while the calendar loads and when the hero shows an event; with no event in the hero there is nothing before it.
  const heading = after && (loading || hero !== null) ? ONCE_WORDS.afterThat : ONCE_WORDS.comingUp
  const empty = !loading && !failed && rows.length === 0
  const weekend = useMemo(() => sideData(events, clubs, [], at).weekend, [events, clubs, at])
  const tournaments = navEntry('tournaments').href ?? ''
  return (
    <section aria-labelledby="events-heading" className="px-[18px] py-7 min-[601px]:px-7 min-[601px]:py-[34px] min-[1100px]:px-10 min-[1100px]:py-11">
      <div className="mx-auto max-w-[1120px]">
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 min-[1100px]:grid-cols-[2.2fr_1fr]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
              <h2 id="events-heading" className={cn(HOME_HEADING, LIGHTER_H2, 'text-ink')}>{heading}</h2>
              <Link to={tournaments} className="inline-flex min-h-11 items-center text-sm font-semibold whitespace-nowrap text-gold-ink hover:underline">See all tournaments <span aria-hidden="true">&nbsp;→</span></Link>
            </div>
            <div className="mt-3">
              {failed ? (
                <div className="space-y-3">
                  <p role="status" className="rounded-[10px] border border-hairline bg-surface px-5 py-6 text-base text-ink">
                    The calendar could not be loaded right now. Try again in a moment, or <Link to={tournaments} className="font-semibold text-ink underline">open the tournaments page</Link>.
                  </p>
                  {onRetry && <Button type="button" variant="outline" className="min-h-11" onClick={onRetry}>Try again</Button>}
                </div>
              ) : slow && onRetry ? (
                <LoadNotice words={SLOW_WORDS} onRetry={askAgain} />
              ) : loading ? (
                <div className="divide-y divide-hairline overflow-hidden rounded-[10px] border border-hairline bg-surface">
                  {Array.from({ length: LIGHTER_EVENT_COUNT }, (_, i) => <div key={i} aria-hidden="true" className="h-[7.25rem] bg-surface-2/60" />)}
                </div>
              ) : empty ? (
                <div className="space-y-3.5">
                  <p className="rounded-[10px] border border-hairline bg-surface px-5 py-6 text-base text-ink">Nothing on the calendar right now.</p>
                  <SubscribeCard labelId="empty-subscribe" />
                </div>
              ) : (
                <ul className="divide-y divide-hairline overflow-hidden rounded-[10px] border border-hairline bg-surface">
                  {rows.map((t) => <LighterRow key={`${t.source}-${t.id}`} t={t} />)}
                </ul>
              )}
            </div>
          </div>
          {!loading && (
            <div role="group" aria-label="This weekend">
              {failed ? (
                <SideCard label="This weekend" labelId="side-weekend">
                  <SideCardTitle id="side-weekend">The calendar could not be loaded</SideCardTitle>
                  <p className="mt-1 text-sm text-ink-muted">Try again in a moment.</p>
                  {once && <ClubFinderLine inCard />}
                </SideCard>
              ) : <WeekendCard data={weekend} finder={once} />}
            </div>
          )}
        </div>
        {!once && <ClubFinderLine />}
      </div>
    </section>
  )
}
