// src/areas/events/components/LatestList.tsx
//
// Latest: one dated list grouped by month, each row with its weekday date, its
// category and its source mark. The one pin sits above the list and says in
// words how long it stays. A post mirrored from the LCA Facebook page shows its
// own text and photo, marked "Facebook ↗", and links out to
// Facebook unless it was promoted to a story of its own. Pictures hold their
// box from the start (width, height and an aspect ratio) and load lazily below
// the fold, so nothing moves when they arrive. No Facebook script loads.
import { useCallback, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Pin } from 'lucide-react'
import type { LatestRow, PinnedRow } from '@domain/contracts'
import { CATEGORY_LABELS } from '@domain/news/categories'
import { monthHeading } from '@domain/news/months'
import { saysNothing, shownSummary, shownTitle } from '@domain/news/mirrorDisplay'
import { formatEventDate } from '@domain/format'
import { leadOf } from '@/areas/events/newsLead'
import { Button } from '@/components/ui/button'
import { FEATURES } from '@/lib/features'
import { cn, withoutEmoji } from '@/lib/utils'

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

/** A picture that did not load is taken out with its box, never drawn as a broken frame. */
type Broken = (src: string) => void

/** The lead picture's box, and how much of a picture's width or height may be cut to fill it. */
const LEAD_BOX = 16 / 10
const MOST_CUT = 0.08

/**
 * The lead's picture. A photo close to the box's own shape fills it. Any other shape (a poster, a logo, a tall or square
 * picture) is shown whole, over a soft copy of itself that fills the rest of the box. The box is the same either way, so
 * nothing moves when the picture arrives.
 */
function LeadPicture({ src, onBroken }: { src: string; onBroken: Broken }) {
  const [fills, setFills] = useState(false)
  return (
    <div data-slot="lead-picture" data-fills={fills || undefined} className="relative isolate aspect-[16/10] size-full overflow-hidden bg-surface-2">
      {!fills && <div aria-hidden="true" className="absolute -inset-8 -z-10 bg-cover bg-center blur-xl" style={{ backgroundImage: `url(${JSON.stringify(src)})` }} />}
      <img
        src={src} alt="" width={640} height={400} decoding="async" onError={() => onBroken(src)}
        onLoad={(e) => {
          const shape = e.currentTarget.naturalWidth / e.currentTarget.naturalHeight
          setFills(1 - Math.min(shape / LEAD_BOX, LEAD_BOX / shape) <= MOST_CUT)
        }}
        className={cn('absolute inset-0 size-full', fills ? 'object-cover' : 'object-contain')}
      />
    </div>
  )
}

/** The lead post, or the pinned one, as one wide card (newsLeadCard). */
function LeadCard({ row, pinned, onBroken }: { row: LatestRow; pinned: PinnedRow | null; onBroken: Broken }) {
  const picture = row.image_url
  return (
    <article data-slot="news-lead" data-source={row.source} className="overflow-hidden rounded-2xl border border-hairline bg-surface shadow-sm">
      <div className={picture ? 'md:grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]' : undefined}>
        {picture && <LeadPicture key={picture} src={picture} onBroken={onBroken} />}
        <div className="min-w-0 p-4 sm:p-6">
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
      <footer className="flex min-h-11 flex-wrap items-center gap-x-4 border-t border-hairline px-4 py-1 text-sm sm:px-6">
        <span className="inline-flex min-h-11 items-center"><Mark row={row} /></span>
      </footer>
    </article>
  )
}

/** The posts under the lead, under a heading of their own, since a newer one may be among them: the date with its source, and the title, with the post's own photo at the right where it has one (newsLeadCard). */
function OlderList({ rows, onBroken }: { rows: readonly LatestRow[]; onBroken: Broken }) {
  return (
    <section aria-labelledby="more-news" className="mt-8">
      <h2 id="more-news" className="text-xl font-bold text-ink">More news</h2>
      <ul aria-labelledby="more-news" className="mt-4 divide-y divide-hairline border-y border-hairline">
        {rows.map((row) => {
          const picture = row.image_url
          const summary = shownSummary(row.title, row.summary)
          return (
            <li key={row.id} data-source={row.source} className="flex items-start gap-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink-muted">
                  <time dateTime={row.published_at}>{formatEventDate(row.published_at)}</time>
                  <span aria-hidden="true">·</span>
                  <span className="[&>a]:inline-flex [&>a]:min-h-8 [&>a]:items-center"><Mark row={row} /></span>
                </p>
                <TitleLink row={row} className="flex min-h-11 items-start break-words pt-0.5 pb-2 text-base leading-snug font-semibold text-ink [overflow-wrap:anywhere] hover:underline" />
                {summary && <p className="-mt-3 line-clamp-2 text-[15px] leading-relaxed text-ink-muted max-sm:hidden">{summary}</p>}
              </div>
              {picture && (
                <img src={picture} alt="" width={160} height={120} loading="lazy" decoding="async" onError={() => onBroken(picture)}
                  className="aspect-square w-20 flex-none rounded-lg border border-hairline bg-surface-2 object-cover sm:aspect-[4/3] sm:w-40" />
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** The most photos drawn under the list. */
const PHOTOS = 6

/** The photos of posts that have no words: pictures that open their posts, in place of rows that could only say "A photo" (newsLeadCard). */
function Photos({ rows, onBroken }: { rows: readonly LatestRow[]; onBroken: Broken }) {
  return (
    <section aria-labelledby="news-photos" className="mt-8">
      <h3 id="news-photos" className="text-lg font-bold text-ink">Photos from Facebook</h3>
      <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
        {rows.slice(0, PHOTOS).map((row) => (
          <li key={row.id}>
            <a href={row.href ?? row.facebook_url ?? FACEBOOK_PAGE} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg border border-hairline outline-none focus-visible:ring-3 focus-visible:ring-focus">
              <img src={row.image_url!} alt={`Photo posted ${formatEventDate(row.published_at)} (on Facebook, opens in a new tab)`} width={320} height={320} loading="lazy" decoding="async"
                onError={() => onBroken(row.image_url!)} className="aspect-square w-full bg-surface-2 object-cover" />
            </a>
          </li>
        ))}
      </ul>
    </section>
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
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set())
  const onBroken = useCallback((src: string) => setBroken((before) => (before.has(src) ? before : new Set(before).add(src))), [])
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
      <Button type="button" variant="outline" className="min-h-11 px-4" disabled={loadingMore} onClick={onLoadMore}>
        {loadingMore ? 'Loading…' : 'Load 10 more'}
      </Button>
    </div>
  )
  if (FEATURES.newsLeadCard) {
    const shown = items.map((row) => (row.image_url && broken.has(row.image_url) ? { ...row, image_url: null } : row))
    const told = shown.filter((row) => !saysNothing(row))
    const photos = shown.filter((row) => row.image_url && saysNothing(row))
    const lead = leadOf(pinned, shown)
    const older = told.filter((row) => row !== lead)
    if (lead || photos.length > 0) {
      return (
        <div>
          {lead && <LeadCard row={lead.image_url && broken.has(lead.image_url) ? { ...lead, image_url: null } : lead} pinned={pinned} onBroken={onBroken} />}
          {older.length > 0 && <OlderList rows={older} onBroken={onBroken} />}
          {more}
          {photos.length > 0 && <Photos rows={photos} onBroken={onBroken} />}
        </div>
      )
    }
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
