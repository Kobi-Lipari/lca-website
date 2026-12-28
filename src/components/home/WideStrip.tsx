// src/components/home/WideStrip.tsx
//
// The lighter homepage's strip from 601 pixels, across the bottom edge of the
// photo and lined up with the columns above it: under the headline "Since
// 1909", the members, the clubs and the state champions, each one link; under
// the Next up card the next event LCA itself runs, or with none the latest
// state champion on file. With neither, the figures take the whole width.
// Under 901 pixels the two parts are two rows.
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { FOUNDING_NOTICE_HREF, FOUNDING_NOTICE_NAME } from '@/lib/foundingNotice'
import { navEntry } from '@/lib/nav'
import { cn } from '@/lib/utils'
import { dateRangeWords } from '@domain/events/homeHero'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { eventLink, placeLine } from '@/components/home/eventWords'
import { sameWeekendRows, tournamentSideOn } from '@/components/home/homeOnceData'
import { nextLcaEvent } from '@/components/home/lighterData'
import { GOLD_ON_PHOTO, LINE_ON_PHOTO, hairline } from '@/components/home/topStyle'
import { stripFigures, type TrustFigures } from '@/components/home/trustFigures'

/** What the right part reads: the hero's calendar, the event its Next up card features, and the page's clock. */
export interface StripNext {
  events: readonly UnifiedTournament[] | undefined
  featured: UnifiedTournament | null
  now: number
  calendar: 'loading' | 'error' | 'ready'
  /** A sponsor panel takes turns at the top, so the card lists no "Same weekend" rows. */
  sponsored: boolean
}

const ITEM = 'inline-flex min-h-11 min-w-11 items-baseline gap-1.5 whitespace-nowrap pt-2.5 leading-6'
const RING = 'rounded-sm focus-visible:outline-offset-[-2px]'
const BLOCK = `flex min-h-11 min-w-0 flex-col justify-center leading-snug ${RING}`

function Label({ children }: { children: string }) {
  return <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.1em]" style={{ color: GOLD_ON_PHOTO }}>{children}</span>
}

/** The right part's content, or null when neither an event nor a champion is known. */
function rightPart(next: StripNext | undefined, latest: TrustFigures['latest']) {
  // While the calendar is on its way the place is kept, so the figures do not move when it arrives.
  if (next?.calendar === 'loading') return <span aria-hidden="true" />
  const { events, featured = null, now = 0 } = next ?? {}
  // What the Next up card already shows: its event, and the "Same weekend" rows under its button.
  const sides = next && !next.sponsored && tournamentSideOn(null) ? sameWeekendRows(featured, events, now) : []
  const event = next ? nextLcaEvent(events, [...(featured ? [featured.id] : []), ...sides.map((e) => e.id)], now) : null
  if (event) {
    const link = eventLink(event)
    const place = placeLine(event)
    const body = (
      <>
        <Label>Next LCA event</Label>{' '}
        <span className="text-sm" style={{ color: LINE_ON_PHOTO }}>
          <b className="font-semibold text-white">{event.name}</b>
          {' · '}<span className="whitespace-nowrap">{dateRangeWords(event.start_date.slice(0, 10), event.end_date?.slice(0, 10))}</span>
          {place ? ` · ${place}` : ''}
          {link?.external && <><ArrowUpRight aria-hidden="true" className="ml-1 inline size-3.5" /><span className="sr-only"> (opens in a new tab)</span></>}
        </span>
      </>
    )
    return (
      <>
        {link?.external
          ? <a data-slot="strip-next" href={link.href} target="_blank" rel="noopener noreferrer" className={BLOCK}>{body}</a>
          : <Link data-slot="strip-next" to={link?.href ?? navEntry('tournaments').href ?? ''} className={BLOCK}>{body}</Link>}
        {/* Left out where the column is too narrow for it, from 901 to 1099 pixels. */}
        <Link to={navEntry('tournaments').href ?? ''} aria-label="See all events" className={cn('inline-flex min-h-11 min-w-11 flex-none items-center justify-end whitespace-nowrap text-sm font-semibold min-[901px]:max-[1099.5px]:hidden', RING)} style={{ color: GOLD_ON_PHOTO }}>
          See all <span aria-hidden="true">&nbsp;→</span>
        </Link>
      </>
    )
  }
  if (!latest) return null
  return (
    <Link data-slot="strip-champion" to={navEntry('stateChampions').href ?? ''} className={BLOCK}>
      <Label>State champion</Label>{' '}
      <span className="text-sm text-white">{latest.year} <b className="font-semibold">{latest.name}</b></span>
    </Link>
  )
}

export function WideStrip({ figures, next, cover }: { figures: TrustFigures; next?: StripNext; cover?: number }) {
  const right = rightPart(next, figures.latest)
  return (
    <div
      data-slot="home-wide-strip"
      data-ring-ground="navy"
      className="relative hidden min-[601px]:block"
      style={{ borderTop: hairline(0.14), background: `rgba(13,19,34,${Math.max(0.62, cover ?? 0)})`, backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
    >
      <div className={cn('mx-auto grid w-full max-w-[1200px] px-7 min-[901px]:px-10', right && 'min-[901px]:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] min-[901px]:gap-x-10')}>
        {/* Each item draws a rule on its left; the list is pulled left by that much and clipped, so no row starts with one. */}
        <div className="flex min-w-0 items-center overflow-x-clip py-2">
          <ul aria-label="The LCA at a glance" className="m-0 -ml-[calc(1rem+1px)] flex w-[calc(100%+1rem+1px)] min-[901px]:max-[1099.5px]:-ml-[calc(0.75rem+1px)] min-[901px]:max-[1099.5px]:w-[calc(100%+0.75rem+1px)] flex-none list-none flex-wrap items-stretch gap-y-1 p-0">
            {stripFigures(figures).map(({ key, figure, link }) => {
              const href = figure && link ? navEntry(link).href : null
              const number = <b className="text-xl font-bold tabular-nums text-white">{figure ?? '0'}</b>
              // "state" is left out where the column is too narrow for it, from 901 to 1099 pixels.
              const words = key === 'since' ? 'Since' : key === 'champions' ? <><span className="min-[901px]:max-[1099.5px]:hidden">state </span>champions</> : key
              const word = <span className="text-[0.8125rem]" style={{ color: LINE_ON_PHOTO }}>{words}</span>
              // The space keeps the words apart for a screen reader; the flex row's gap draws it.
              const body = key === 'since' ? <>{word}{' '}{number}</> : <>{number}{' '}{word}</>
              return (
                <li key={key} data-figure={key} aria-hidden={figure ? undefined : true} className={cn('flex-auto pl-4 pr-3 min-[901px]:max-[1099.5px]:pl-3 min-[901px]:max-[1099.5px]:pr-1', !figure && 'invisible')} style={{ borderLeft: hairline(0.22) }}>
                  {!link ? (
                    <a href={FOUNDING_NOTICE_HREF} target="_blank" rel="noopener noreferrer" aria-label={FOUNDING_NOTICE_NAME} className={cn(ITEM, RING)}>{body}</a>
                  ) : href ? <Link to={href} className={cn(ITEM, RING)}>{body}</Link> : <span className={ITEM}>{body}</span>}
                </li>
              )
            })}
          </ul>
        </div>
        {right && (
          <div className="flex min-h-[3.75rem] min-w-0 items-center justify-between gap-4 py-2 max-[900.5px]:border-t max-[900.5px]:border-white/15 min-[901px]:border-l min-[901px]:border-white/15 min-[901px]:pl-[22px]">
            {right}
          </div>
        )}
      </div>
    </div>
  )
}
