// src/components/dashboard/rail/AnnouncePanel.tsx
//
// The Announce an event item: one row for each event the person runs that may be announced or already has a request
// (the asker's rows of Your tools, askerRows, reused as they are), each opening the asker's view of the event. While the
// events are being read it says so; when the read fails it says that and offers Try again.
import { Link } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import type { AnnounceEvents } from '@/components/dashboard/rail/useAnnounceEvents'
import { askerRows } from '@/components/dashboard/yourTools'

const LINK = 'inline-flex min-h-11 min-w-11 items-center font-semibold text-ink underline decoration-1 underline-offset-4 hover:decoration-2'

export function AnnouncePanel({ events }: { events: AnnounceEvents }) {
  const rows = events.state === 'ready' ? askerRows(events.events) : []
  return (
    <section aria-label="Ask LCA to announce an event" className="rounded-xl border bg-card p-6 shadow-sm">
      {events.state === 'loading' ? (
        <p className="text-sm text-muted-foreground" role="status">Loading your events…</p>
      ) : events.state === 'failed' ? (
        <div role="alert">
          <p className="text-sm text-ink">We could not load your events.</p>
          <Button type="button" variant="outline" className="mt-3 min-h-11" onClick={events.retry}>Try again</Button>
        </div>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">None of your events can be announced right now.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {rows.map((row) => (
            <li key={row.id} data-tool={row.id} className="px-4 py-2">
              <Link to={row.href} className={LINK}>{row.name}</Link>
              <p className="text-sm text-muted-foreground">{row.line}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
