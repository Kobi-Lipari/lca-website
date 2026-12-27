// src/areas/events/components/discovery/EmptyWeekend.tsx
//
// "This weekend" with nothing on it: the next tournament that passes the other filters, and the clubs that meet
// that Friday to Sunday, so the page never ends at "nothing".
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { EventRow } from '@domain/contracts'
import { clubsMeeting, type ClubMeeting } from '@domain/clubs/meetingTimes'
import { eventSpan, weekendWindow } from '@domain/events/weekendCard'
import { getClubs } from '@/areas/clubs/api'
import { getEvents } from '@/areas/events/api'
import { Button } from '@/components/ui/button'
import { formatEventDates } from '@/lib/format'
import { eventPath } from './eventsView'

export function EmptyWeekend({ query, keeps, onClear }: {
  /** The list's own question with the weekend taken off. */
  query: string
  keeps: (row: EventRow) => boolean
  onClear: () => void
}) {
  const [rows, setRows] = useState<readonly EventRow[]>([])
  const [clubs, setClubs] = useState<ClubMeeting[]>([])

  useEffect(() => {
    const controller = new AbortController()
    getEvents(query, controller.signal).then((a) => setRows(a.events)).catch(() => {})
    getClubs()
      .then((list) => {
        const now = new Date()
        const win = weekendWindow(now)
        if (!controller.signal.aborted) setClubs(clubsMeeting(list, [win.fri, win.sat, win.sun], now))
      })
      .catch(() => {})
    return () => controller.abort()
  }, [query])

  const after = weekendWindow(new Date()).sun
  const next = rows.find((r) => keeps(r) && r.status !== 'cancelled' && eventSpan(r).first > after)

  return (
    <section aria-labelledby="empty-weekend" className="space-y-4 rounded-lg border border-hairline bg-surface px-4 py-8 text-center">
      <h2 id="empty-weekend" className="text-base font-semibold text-ink">No tournaments this weekend</h2>
      {next && (
        <p className="text-base text-ink">
          Next tournament: <Link to={eventPath(next)} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{next.name}</Link>
          <span className="block text-sm text-ink-muted">{formatEventDates(next.start_date, next.end_date ?? undefined)}{next.city ? ` · ${next.city}` : ''}</span>
        </p>
      )}
      {clubs.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-ink">Clubs meeting this weekend</h3>
          <ul className="mx-auto mt-1 max-w-sm divide-y divide-hairline text-sm">
            {clubs.map((c) => (
              <li key={c.id} className="flex items-baseline justify-between gap-3 py-2 text-left">
                <span className="min-w-0 text-ink">{c.name}</span>
                <span className="flex-none whitespace-nowrap text-ink-muted tabular-nums">{c.when}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Button type="button" variant="outline" className="min-h-11" onClick={onClear}>Clear filters</Button>
    </section>
  )
}
