// src/components/home/WeekendCard.tsx
//
// THIS WEEKEND (build spec 5.4). With a tournament that Friday to Sunday: the event, "Sat to Mon · New Orleans",
// the other events that weekend and "See the weekend". With none: "No tournaments on Dec 12 and 13, but clubs
// meet", up to three clubs that meet that Friday to Sunday with their times, then the next tournament.
import { formatEventDate } from '@/lib/format'
import { placeLine } from '@/components/home/eventWords'
import { Link } from 'react-router-dom'
import { SideCard, SideCardTitle } from '@/components/home/SideCard'
import { eventDaysWords, eventSpan } from '@domain/events/weekendCard'
import { weekendHref, type WeekendData } from '@/components/home/sideCardData'
import { ClubFinderLine } from '@/components/home/ClubFinderLine'

/**
 * With `finder` (homeOnce) the card ends with the club finder. With `dropNext` (homeOnce while no sponsor panel is at the top) it
 * also drops its "Next tournament" line, the hero card having said it.
 */
export function WeekendCard({ data, finder = false, dropNext = false }: { data: WeekendData; finder?: boolean; dropNext?: boolean }) {
  const { main, others, clubs, next } = data
  if (main) {
    const place = placeLine(main)
    return (
      <SideCard label="This weekend" labelId="side-weekend">
        <SideCardTitle id="side-weekend">{main.name}</SideCardTitle>
        <p className="mt-1 text-sm text-ink-muted">{eventDaysWords(main)}{place ? ` · ${place}` : ''}</p>
        {others.length > 0 && (
          <ul aria-label="Also that weekend" className="mt-3 divide-y divide-hairline border-t border-hairline text-sm">
            {others.slice(0, 3).map((e) => (
              <li key={e.id} className="flex items-baseline justify-between gap-3 py-1.5">
                <span className="min-w-0 text-ink">{e.name}</span>
                <span className="flex-none whitespace-nowrap text-ink-muted tabular-nums">{formatEventDate(eventSpan(e).first)}</span>
              </li>
            ))}
          </ul>
        )}
        <Link to={weekendHref()} className="mt-2.5 inline-flex min-h-11 items-center text-sm font-semibold text-gold-ink hover:underline">See the weekend →</Link>
        {finder && <ClubFinderLine inCard />}
      </SideCard>
    )
  }
  const nextPlace = next ? placeLine(next) : ''
  return (
    <SideCard label="This weekend" labelId="side-weekend">
      <SideCardTitle id="side-weekend">{clubs.length > 0 ? `No tournaments on ${data.daysWords}, but clubs meet` : `No tournaments on ${data.daysWords}`}</SideCardTitle>
      {clubs.length > 0 && (
        <ul className="mt-2 divide-y divide-hairline text-sm">
          {clubs.map((c) => (
            <li key={c.id} className="flex items-baseline justify-between gap-3 py-2">
              <span className="min-w-0 text-ink">{c.name}</span>
              <span className="flex-none whitespace-nowrap text-ink-muted tabular-nums">{c.when}</span>
            </li>
          ))}
        </ul>
      )}
      {!dropNext && next && <p className="mt-2 text-sm text-ink-muted">Next tournament: {formatEventDate(eventSpan(next).first)}{nextPlace ? ` in ${nextPlace}` : ''}</p>}
      {finder && <ClubFinderLine inCard />}
    </SideCard>
  )
}
