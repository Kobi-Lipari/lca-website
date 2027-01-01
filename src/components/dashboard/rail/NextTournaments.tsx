// src/components/dashboard/rail/NextTournaments.tsx
//
// The next tournaments LCA runs, on My LCA's Home for someone with no entry coming up: up to three rows, each one link to the
// event's page with its date tile, name and town, then a link to the whole list. The rows come from GET /api/events, the list
// the Tournaments page reads; only LCA's own events are shown. With none listed, or an answer that did not come, Home keeps
// its "Nothing coming up yet" box. The row tile's small text is coloured for the new look; the old one keeps the plain tile.
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { EventRow } from '@domain/contracts'
import { eventPath, placeOf } from '@/areas/events/components/discovery/eventsView'
import { DateBlock } from '@/components/DateBlock'
import { FEATURES } from '@/lib/features'

export function NextTournaments({ events }: { events: readonly EventRow[] | null }) {
  return (
    <section aria-labelledby="home-next" aria-busy={events === null}>
      <h3 id="home-next" className="mb-3 text-lg font-bold text-ink">Next LCA tournaments</h3>
      {events === null ? (
        <div role="status" className="min-h-[13rem] rounded-xl border bg-card shadow-sm"><span className="sr-only">Loading the next tournaments…</span></div>
      ) : (
        <ul className="divide-y divide-hairline overflow-hidden rounded-xl border bg-card shadow-sm">
          {events.map((row) => (
            <li key={row.id}>
              <Link to={eventPath(row)} className="group flex items-center gap-3 px-3.5 py-3 outline-none hover:bg-surface-2 focus-visible:ring-3 focus-visible:ring-focus focus-visible:ring-inset">
                <DateBlock monthFirst={FEATURES.newLook} value={row.start_date} endValue={row.end_date} />
                {' '}
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-base leading-snug font-medium text-ink group-hover:underline">{row.name}</span>
                  {' '}
                  <span className="mt-0.5 block text-sm text-ink-muted">{placeOf(row)}</span>
                </span>
                <ChevronRight aria-hidden="true" className="size-5 flex-none text-gold-ink" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link to="/tournaments" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-ink underline underline-offset-4">See all tournaments</Link>
    </section>
  )
}
