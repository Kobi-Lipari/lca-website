// src/areas/events/components/RecentTournaments.tsx
//
// Recent tournaments: up to three cards, newest finished LCA event first. Each
// has the event's name, one line of section winners and Full results, which
// opens the event's own results page. Highlights only: no standings table and
// no crosstable on News. Before a recap is published the picture is the event's
// name on navy.
import { Link } from 'react-router-dom'
import type { FinishedEvent } from '@domain/contracts'
import { RECENT_EVENT_COUNT } from '@domain/news/categories'
import { eventDates } from '@domain/news/dates'

export function RecentTournaments({ events }: { events: readonly FinishedEvent[] }) {
  if (events.length === 0) return null
  return (
    <section aria-labelledby="recent-heading">
      <h2 id="recent-heading" className="text-xl font-bold text-ink">Recent tournaments</h2>
      <ul className="mt-4 grid gap-4 md:grid-cols-3">
        {events.slice(0, RECENT_EVENT_COUNT).map((e) => (
          <li key={e.id} className="flex flex-col overflow-hidden rounded-xl border border-hairline bg-surface">
            <div aria-hidden="true" className="flex aspect-[16/9] items-end bg-brand-navy p-4 text-lg font-bold leading-tight text-white">{e.name}</div>
            <div className="flex flex-1 flex-col p-4">
              <h3 className="font-semibold leading-snug text-ink">{e.name}</h3>
              <p className="mt-1 text-sm text-ink-muted">{eventDates(e.date, e.end_date)} · {e.location}</p>
              {e.winners_line && <p className="mt-2 text-[15px] leading-relaxed text-ink">{e.winners_line}</p>}
              <Link to={`/tournaments/${e.id}`} className="mt-auto inline-flex min-h-11 items-center pt-3 text-sm font-semibold text-ink underline underline-offset-4">
                Full results<span className="sr-only">: {e.name}</span> →
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
