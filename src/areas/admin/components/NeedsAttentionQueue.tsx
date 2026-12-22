// src/areas/admin/components/NeedsAttentionQueue.tsx
//
// Needs attention (WS08, Work-J frame B): one table over every source, oldest first, each row with its source in
// words, what it is about, the waiting time in words (amber words from 7 days) and one action, Open. Chips filter by
// All, Waiting 2+ days and each source that holds rows. Nothing important shows only as a pop-up: a failure stays a
// row until it is resolved where it lives. Owners and assigning are not here yet.
// With adminFrame on, the table is Needs attention, Kind, Waiting and Open, which the admin home draws too, and the
// waiting time is marked at three ages, each with its own shape and words as well as its colour.
import { useMemo, useState, useSyncExternalStore } from 'react'
import { AlertTriangle, Clock } from 'lucide-react'
import { Link } from 'react-router-dom'

import { FilterChip } from '@/components/ui/filter-chip'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { waitingDays, waitingIsAmber, waitingStep, waitingWords, type WaitingStep } from '@/areas/admin/queueWords'
import { cn } from '@/lib/utils'
import type { QueueResponse } from '@domain/contracts'
import { FEATURES } from '@/lib/features'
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

const usePhone = () => useSyncExternalStore(subscribePhone, onPhone, () => false)

const AGE: Record<WaitingStep, { className: string; icon?: typeof Clock; said: string; key: string }> = {
  new: { className: 'text-ink-muted', said: '', key: 'Under 2 days' },
  waiting: { className: 'rounded-sm bg-warn-100 px-2 py-0.5 font-medium text-warn-800', icon: Clock, said: ', 2 days or more', key: '2 to 6 days' },
  late: { className: 'rounded-sm bg-bad-100 px-2 py-0.5 font-bold text-bad-800', icon: AlertTriangle, said: ', 7 days or more', key: '7 days or more' },
}

/** How long a row has waited, marked by its age (adminFrame). */
function Age({ since }: { since: string }) {
  const { className, icon: Icon, said } = AGE[waitingStep(since)]
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap text-sm', className)}>
      {Icon && <Icon className="size-3.5" aria-hidden="true" />}
      {waitingWords(since)}
      {said && <span className="sr-only">{said}</span>}
    </span>
  )
}

const OPEN = 'inline-flex min-h-11 min-w-11 flex-none items-center justify-center rounded-md border bg-card px-4 text-sm font-medium text-ink outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-focus'

/**
 * The admin frame's queue (adminFrame): a table of Needs attention, Kind, Waiting and Open, or a card for each row
 * below 640 pixels, with a key to the three ages under it.
 */
export function QueueTable({ items, label }: { items: QueueResponse['items']; label: string }) {
  const phone = usePhone()
  return (
    <>
      {phone ? (
        <ul aria-label={label} className="mt-4 flex flex-col gap-3">
          {items.map((i) => (
            <li key={`${i.kind}:${i.id}`} data-slot="queue-card" className="flex items-center gap-3 rounded-lg border bg-card p-3">
              <div className="min-w-0 flex-1">
                <p className="break-words font-medium text-ink">{i.title}</p>
                {i.detail && <p className="break-words text-sm text-ink-muted">{i.detail}</p>}
                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-muted">
                  <span>{i.source}</span>
                  <Age since={i.since} />
                </p>
              </div>
              <Link to={i.href} className={OPEN}>Open<span className="sr-only"> {i.title}</span></Link>
            </li>
          ))}
        </ul>
      ) : (
        <Table label={label} className="mt-4">
          <TableHeader>
            <TableRow>
              <TableHead className="px-3">Needs attention</TableHead>
              <TableHead className="px-3">Kind</TableHead>
              <TableHead className="px-3">Waiting</TableHead>
              <TableHead className="px-3 text-right">Open</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((i) => (
              <TableRow key={`${i.kind}:${i.id}`}>
                <TableCell className="px-3 py-2.5">
                  <span className="font-medium text-ink">{i.title}</span>
                  {i.detail && <span className="block text-ink-muted">{i.detail}</span>}
                </TableCell>
                <TableCell className="px-3 py-2.5 text-ink">{i.source}</TableCell>
                <TableCell className="px-3 py-2.5"><Age since={i.since} /></TableCell>
                <TableCell className="px-3 py-2.5 text-right">
                  <Link to={i.href} className={OPEN}>Open<span className="sr-only"> {i.title}</span></Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
        <span>Waiting:</span>
        {Object.values(AGE).map(({ key, className, icon: Icon }) => (
          <span key={key} className={cn('inline-flex items-center gap-1', className)}>
            {Icon && <Icon className="size-3" aria-hidden="true" />}
            {key}
          </span>
        ))}
      </p>
    </>
  )
}

export function NeedsAttentionQueue({ data, error }: Props) {
  const [filter, setFilter] = useState<Filter>('all')
  const phone = usePhone()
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
          ) : FEATURES.adminFrame ? (
            <QueueTable items={shown} label="Needs attention" />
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
