// src/areas/events/components/LatestList.tsx
//
// Latest: one dated list grouped by month, each row with its weekday date, its
// category and its source mark. The one pin sits above the list and says in
// words how long it stays. A post mirrored from the LCA Facebook page shows its
// own text and photo, marked "From our Facebook page ↗", and links out to
// Facebook unless it was promoted to a story of its own. Pictures hold their
// box from the start (width, height and an aspect ratio) and load lazily below
// the fold, so nothing moves when they arrive. No Facebook script loads.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Pin } from 'lucide-react'
import type { LatestRow, PinnedRow } from '@domain/contracts'
import { CATEGORY_LABELS } from '@domain/news/categories'
import { monthHeading } from '@domain/news/months'
import { formatEventDate } from '@domain/format'
import { Button } from '@/components/ui/button'

/** The LCA Facebook page, for a mirrored post whose own address is missing. */
const FACEBOOK_PAGE = 'https://www.facebook.com/LouisianaChessAssociation'

/** Rows above this index load their picture at once; later ones load it lazily. */
const EAGER_ROWS = 2

function Mark({ row }: { row: LatestRow }) {
  if (row.source === 'lca') return <span className="text-ink-muted">LCA</span>
  return (
    <a href={row.facebook_url ?? FACEBOOK_PAGE} target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline underline-offset-4">
      From our Facebook page ↗
    </a>
  )
}

function Row({ row, index, pinned }: { row: LatestRow; index: number; pinned?: PinnedRow }) {
  const external = row.href === null
  const title = external
    ? <a href={row.facebook_url ?? FACEBOOK_PAGE} target="_blank" rel="noopener noreferrer" className="text-lg font-semibold leading-snug text-ink hover:underline">{row.title}<span className="sr-only"> (on Facebook, opens in a new tab)</span></a>
    : <Link to={row.href!} className="text-lg font-semibold leading-snug text-ink hover:underline">{row.title}</Link>
  return (
    <li className="flex gap-4 py-4" data-source={row.source}>
      <div className="min-w-0 flex-1">
        {pinned && (
          <p className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-ink">
            <Pin className="size-4" aria-hidden="true" />
            {pinned.pinned_until ? `Pinned until ${formatEventDate(pinned.pinned_until)}` : 'Pinned'}
          </p>
        )}
        <p className="mb-1 flex flex-wrap items-center gap-x-2 text-sm text-ink-muted">
          <time dateTime={row.published_at}>{formatEventDate(row.published_at)}</time>
          {row.category && <><span aria-hidden="true">·</span><span>{CATEGORY_LABELS[row.category]}</span></>}
          <span aria-hidden="true">·</span>
          <Mark row={row} />
        </p>
        {title}
        {row.summary && <p className="mt-1 line-clamp-3 text-[15px] leading-relaxed text-ink-muted">{row.summary}</p>}
      </div>
      {row.image_url && (
        <img
          src={row.image_url}
          alt=""
          width={160}
          height={120}
          loading={index < EAGER_ROWS ? 'eager' : 'lazy'}
          decoding="async"
          className="hidden aspect-[4/3] w-32 flex-none rounded-md border border-hairline bg-surface-2 object-cover sm:block sm:w-40"
        />
      )}
    </li>
  )
}

export function LatestList({ pinned, items, next, loadingMore, onLoadMore, empty }: {
  pinned: PinnedRow | null
  items: readonly LatestRow[]
  next: string | null
  loadingMore: boolean
  onLoadMore: () => void
  /** What to say when the filters leave nothing. */
  empty: ReactNode
}) {
  const groups: Array<{ heading: string; rows: LatestRow[] }> = []
  for (const row of items) {
    const heading = monthHeading(row.published_at)
    const last = groups[groups.length - 1]
    if (last && last.heading === heading) last.rows.push(row)
    else groups.push({ heading, rows: [row] })
  }
  let index = pinned ? 1 : 0
  return (
    <div>
      {pinned && (
        <ul className="divide-y divide-hairline border-y border-hairline bg-surface-2 px-4" aria-label="Pinned">
          <Row row={pinned} index={0} pinned={pinned} />
        </ul>
      )}
      {groups.length === 0 && !pinned && <p className="rounded-lg border border-dashed border-hairline px-6 py-8 text-center text-sm text-ink-muted">{empty}</p>}
      {groups.map((g) => (
        <div key={g.heading} className="mt-6 first:mt-0">
          <h3 className="border-b border-hairline pb-1 text-sm font-semibold text-ink">{g.heading}</h3>
          <ul className="divide-y divide-hairline">
            {g.rows.map((row) => <Row key={row.id} row={row} index={index++} />)}
          </ul>
        </div>
      ))}
      {next && (
        <div className="mt-6">
          <Button type="button" variant="outline" disabled={loadingMore} onClick={onLoadMore}>
            {loadingMore ? 'Loading…' : 'Load 10 more'}
          </Button>
        </div>
      )}
    </div>
  )
}
