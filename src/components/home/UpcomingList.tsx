// src/components/home/UpcomingList.tsx
//
// The next six events in Louisiana as dated rows, the hero's own event left
// out: a date tile, the name, the place, an LCA or Partner tag and, on LCA
// rows only, how full the event is. Partner rows say they register on the
// organizer's site. A row that is full or closed says so in words.
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { DateBlock } from '@/components/DateBlock'
import { StatusBadge } from '@/components/StatusBadge'
import { eventDates, eventLink, placeLine, spotsLine } from '@/components/home/eventWords'
import { registrationOf } from '@domain/events/homeHero'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'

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
          {reg === 'closed' && <StatusBadge status="closed" on="light" />}
          {spots && <span className="text-sm text-ink-muted">{spots}</span>}
          {t.source !== 'lca' && <span className="inline-flex items-center gap-1 text-sm text-ink-muted">Registers on the organizer's site <ArrowUpRight aria-hidden="true" className="size-3.5" /></span>}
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

export function UpcomingList({ rows, loading }: { rows: UnifiedTournament[]; loading: boolean }) {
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
