// src/areas/events/components/LatestList.tsx
//
// Latest: one dated list grouped by month, each row with its weekday date, its
// category and its source mark. The one pin sits above the list and says in
// words how long it stays. A post mirrored from the LCA Facebook page shows its
// own text and photo, marked "Facebook ↗", and links out to
// Facebook unless it was promoted to a story of its own. Pictures hold their
// box from the start (width, height and an aspect ratio) and load lazily below
// the fold, so nothing moves when they arrive. No Facebook script loads.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Pin } from 'lucide-react'
import type { LatestRow, PinnedRow } from '@domain/contracts'
import { CATEGORY_LABELS } from '@domain/news/categories'
import { monthHeading } from '@domain/news/months'
import { shownSummary, shownTitle } from '@domain/news/mirrorDisplay'
import { formatEventDate } from '@domain/format'
import { Button } from '@/components/ui/button'
import { FEATURES } from '@/lib/features'
import { withoutEmoji } from '@/lib/utils'

/** The LCA Facebook page, for a mirrored post whose own address is missing. */
const FACEBOOK_PAGE = 'https://www.facebook.com/LouisianaChessAssociation'

/** Rows above this index load their picture at once; later ones load it lazily. */
const EAGER_ROWS = 2

function Mark({ row }: { row: LatestRow }) {
  if (row.source === 'lca') return <span className="text-ink-muted">LCA</span>
  return (
    <a href={row.facebook_url ?? FACEBOOK_PAGE} target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline underline-offset-4">
      Facebook ↗
    </a>
  )
}

function Row({ row, index, pinned }: { row: LatestRow; index: number; pinned?: PinnedRow }) {
  const external = row.href === null
  const words = shownTitle(row)
  const summary = shownSummary(row.title, row.summary)
  const title = external
    ? <a href={row.facebook_url ?? FACEBOOK_PAGE} target="_blank" rel="noopener noreferrer" className="text-lg font-semibold leading-snug text-ink hover:underline">{words}<span className="sr-only"> (on Facebook, opens in a new tab)</span></a>
    : <Link to={row.href!} className="text-lg font-semibold leading-snug text-ink hover:underline">{words}</Link>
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
        {summary && <p className="mt-1 line-clamp-3 text-[15px] leading-relaxed text-ink-muted">{summary}</p>}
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

/** A row's title for the lead-and-list layout: no emoji, and words that still name the post where it held nothing else. */
const plainTitle = (row: LatestRow) => withoutEmoji(shownTitle(row)) || (row.source === 'facebook' ? 'Facebook post' : 'LCA post')

/** A title that opens the post: on the site, or on Facebook for a mirrored post with no page of its own here. */
function TitleLink({ row, className }: { row: LatestRow; className: string }) {
  if (row.href !== null) return <Link to={row.href} className={className}><span>{plainTitle(row)}</span></Link>
  return (
    <a href={row.facebook_url ?? FACEBOOK_PAGE} target="_blank" rel="noopener noreferrer" className={className}>
      <span>{plainTitle(row)}<span aria-hidden="true"> ↗</span><span className="sr-only"> (on Facebook, opens in a new tab)</span></span>
    </a>
  )
}

/** The newest post, or the pinned one, as one wide card (newsLeadCard). */
function LeadCard({ row, pinned }: { row: LatestRow; pinned: PinnedRow | null }) {
  return (
    <article data-slot="news-lead" className="rounded-2xl border border-hairline bg-surface shadow-sm">
      <div className={row.image_url ? 'md:grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]' : undefined}>
        {row.image_url && (
          <img src={row.image_url} alt="" width={640} height={400} decoding="async"
            className="aspect-[16/10] size-full rounded-t-2xl bg-surface-2 object-cover md:rounded-l-2xl md:rounded-tr-none" />
        )}
        <div className="min-w-0 p-5 sm:p-6">
          {pinned && (
            <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Pin className="size-4" aria-hidden="true" />
              {pinned.pinned_until ? `Pinned until ${formatEventDate(pinned.pinned_until)}` : 'Pinned'}
            </p>
          )}
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink-muted">
            <time dateTime={row.published_at}>{formatEventDate(row.published_at)}</time>
            {row.category && <><span aria-hidden="true">·</span><span>{CATEGORY_LABELS[row.category]}</span></>}
          </p>
          <h3 className="mt-2 break-words text-2xl font-bold leading-tight text-ink sm:text-3xl">
            <TitleLink row={row} className="hover:underline" />
          </h3>
          {shownSummary(row.title, row.summary) && <p className="mt-3 line-clamp-4 text-[15px] leading-relaxed text-ink-muted">{shownSummary(row.title, row.summary)}</p>}
        </div>
      </div>
      <footer className="flex min-h-11 flex-wrap items-center gap-x-4 border-t border-hairline px-5 py-1 text-sm sm:px-6">
        <span className="inline-flex min-h-11 items-center"><Mark row={row} /></span>
      </footer>
    </article>
  )
}

/** The posts before the lead, a date and a title each (newsLeadCard). */
function OlderList({ rows }: { rows: readonly LatestRow[] }) {
  return (
    <ul aria-label="Older posts" className="mt-4 divide-y divide-hairline border-y border-hairline">
      {rows.map((row) => (
        <li key={row.id} data-source={row.source} className="flex flex-col gap-x-4 py-1 sm:flex-row sm:items-center">
          <time dateTime={row.published_at} className="shrink-0 pt-2 text-sm text-ink-muted sm:w-40 sm:pt-0">{formatEventDate(row.published_at)}</time>
          <TitleLink row={row} className="flex min-h-11 min-w-0 flex-1 items-center break-words font-semibold text-ink [overflow-wrap:anywhere] hover:underline" />
        </li>
      ))}
    </ul>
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
  const more = next && (
    <div className="mt-6">
      <Button type="button" variant="outline" disabled={loadingMore} onClick={onLoadMore}>
        {loadingMore ? 'Loading…' : 'Load 10 more'}
      </Button>
    </div>
  )
  const lead = pinned ?? items[0]
  if (FEATURES.newsLeadCard && lead) {
    const older = pinned ? items : items.slice(1)
    return (
      <div>
        <LeadCard row={lead} pinned={pinned} />
        {older.length > 0 && <OlderList rows={older} />}
        {more}
      </div>
    )
  }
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
      {more}
    </div>
  )
}
