// src/areas/admin/components/NeedsAttentionQueue.tsx
//
// Needs attention (WS08, Work-J frame B): one table over every source, oldest first, each row with its source in
// words, what it is about, the waiting time in words (amber words from 7 days) and one action, Open. Chips filter by
// All, Waiting 2+ days and each source that holds rows. Nothing important shows only as a pop-up: a failure stays a
// row until it is resolved where it lives. Owners and assigning are not here yet.
import { useMemo, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'

import { FilterChip } from '@/components/ui/filter-chip'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { waitingDays, waitingIsAmber, waitingWords } from '@/areas/admin/queueWords'
import { cn } from '@/lib/utils'
import type { QueueResponse } from '@domain/contracts'
import { PageHelp } from '@/areas/admin/components/PageHelp'

interface Props {
  data: QueueResponse | null
  error: string | null
}

type Filter = 'all' | 'old' | string

/** Below 640 pixels, where each row is drawn as a card. With no matchMedia (the unit tests' page) the table is drawn. */
const PHONE_QUERY = '(max-width: 639.98px)'
function subscribePhone(changed: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => {}
  const list = window.matchMedia(PHONE_QUERY)
  list.addEventListener('change', changed)
  return () => list.removeEventListener('change', changed)
}
const onPhone = (): boolean => (typeof window.matchMedia === 'function' ? window.matchMedia(PHONE_QUERY).matches : false)

export function NeedsAttentionQueue({ data, error }: Props) {
  const [filter, setFilter] = useState<Filter>('all')
  const phone = useSyncExternalStore(subscribePhone, onPhone, () => false)
  const items = useMemo(() => data?.items ?? [], [data])
  const sources = useMemo(() => {
    const seen = new Map<string, { kind: string; label: string; count: number }>()
    for (const i of items) seen.set(i.kind, { kind: i.kind, label: i.source, count: (seen.get(i.kind)?.count ?? 0) + 1 })
    return [...seen.values()]
  }, [items])
  const old = items.filter((i) => waitingDays(i.since) >= 2).length
  const shown = items.filter((i) => (filter === 'all' ? true : filter === 'old' ? waitingDays(i.since) >= 2 : i.kind === filter))

  return (
    <section aria-labelledby="queue-heading">
      <h2 id="queue-heading" className="text-xl font-bold text-ink">Needs attention{data ? ` · ${data.total}` : ''}</h2>
      <PageHelp id="needs-attention" fallback={<p className="mt-0.5 text-sm text-ink-muted">Everything waiting on an LCA admin, the oldest first. A row stays until it is resolved where it lives.</p>} />
      {error && <p role="alert" className="mt-3 text-sm text-bad-800">{error}</p>}
      {!data && !error && <p className="mt-3 text-sm text-ink-muted">Loading…</p>}
      {data && (
        <>
          <div role="group" aria-label="Filter the queue" className="mt-4 flex flex-wrap gap-2">
            <FilterChip label="All" count={items.length} pressed={filter === 'all'} onPressedChange={() => setFilter('all')} className="min-h-11 [&>button]:min-h-11" />
            <FilterChip label="Waiting 2+ days" count={old} pressed={filter === 'old'} onPressedChange={(on) => setFilter(on ? 'old' : 'all')} className="min-h-11 [&>button]:min-h-11" />
            {sources.map((s) => (
              <FilterChip key={s.kind} label={s.label} count={s.count} pressed={filter === s.kind} onPressedChange={(on) => setFilter(on ? s.kind : 'all')} className="min-h-11 [&>button]:min-h-11" />
            ))}
          </div>
          {items.length === 0 ? (
            <p className="mt-6 rounded-lg border bg-card p-4 text-sm text-ink">The queue is empty.</p>
          ) : (
            phone ? (
            <ul aria-label="Needs attention" className="mt-4 flex flex-col gap-3">
              {shown.map((i) => (
                <li key={`${i.kind}:${i.id}`} data-slot="queue-card" className="flex items-center gap-3 rounded-lg border bg-card p-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      <span className="rounded-full border px-2 py-0.5 text-xs font-medium text-ink">{i.source}</span>
                      <span className={cn(waitingIsAmber(i.since) ? 'font-medium text-warn-800' : 'text-ink-muted')}>{waitingWords(i.since)}</span>
                    </p>
                    <p className="mt-1 break-words font-bold text-ink">{i.title}</p>
                    {i.detail && <p className="break-words text-sm text-ink-muted">{i.detail}</p>}
                  </div>
                  <Link to={i.href} className={cn('inline-flex min-h-11 min-w-11 flex-none items-center justify-center rounded-md border px-4 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-focus', waitingIsAmber(i.since) ? 'border-brand-navy bg-brand-navy text-white' : 'bg-card text-ink')}>
                    Open<span className="sr-only"> {i.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
            ) : (
            <Table label="Needs attention" className="mt-4">
              <TableHeader>
                <TableRow>
                  <TableHead>Source</TableHead>
                  <TableHead>What</TableHead>
                  <TableHead>Waiting</TableHead>
                  <TableHead><span className="sr-only">Action</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((i) => (
                  <TableRow key={`${i.kind}:${i.id}`}>
                    <TableCell className="whitespace-nowrap font-medium">{i.source}</TableCell>
                    <TableCell>
                      <span className="text-ink">{i.title}</span>
                      {i.detail && <span className="block text-ink-muted">{i.detail}</span>}
                    </TableCell>
                    <TableCell className={cn('whitespace-nowrap', waitingIsAmber(i.since) ? 'font-medium text-warn-800' : 'text-ink-muted')}>{waitingWords(i.since)}</TableCell>
                    <TableCell className="text-right">
                      <Link to={i.href} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md px-3 text-sm font-medium text-ink underline underline-offset-2 outline-none focus-visible:ring-3 focus-visible:ring-focus">
                        Open<span className="sr-only"> {i.title}</span>
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            )
          )}
        </>
      )}
    </section>
  )
}
