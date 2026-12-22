// src/components/layout/LoadingRows.tsx
//
// The one wait pattern for a page whose list comes from the server (the
// Tournaments page began it): the page's header and its controls are drawn at
// once, and the list is held by quiet grey rows of the height the real rows
// have, so nothing moves when the data arrives. The blocks are still (nothing
// on the site pulses or moves by itself) and hidden from assistive
// technology; the page says it is loading in one status line of its own.
//
// With the loadingShapes switch on (look and feel review change 6) every one
// of these is drawn in one shape: LoadingRows is a list of rows, each with a
// tile and two lines where a row's date and words will be, LoadingDetail is a
// page about one thing (a block of facts, then lines of words), and
// LoadingList stands in for a line of words such as "Loading events" with its
// words kept for a screen reader. src/components/layout/PagePlaceholder.tsx
// draws a whole page from them. Their grey is src/styles/sharedLook.css's.
import type { ReactNode } from 'react'
import { FEATURES } from '@/lib/features'
import { cn } from '@/lib/utils'

/** The look of one quiet block: the Tournaments page's own. */
export const LOADING_BLOCK = 'rounded-xl border border-border bg-muted/70'

/** The first line of each row, a little different from the next, so the rows read as a list. */
const LINE_WIDTHS = ['w-2/3', 'w-1/2', 'w-3/5'] as const

/** A bar of the height of a 44 pixel control, standing where a field or a row of buttons will be. */
export function LoadingBar({ className }: { className?: string }) {
  return <div aria-hidden="true" data-loading-block="" className={cn(LOADING_BLOCK, 'h-11', className)} />
}

/** `count` rows, each `rowClass` high (a Tailwind height), standing where the list's rows will be. */
export function LoadingRows({ count = 6, rowClass = 'h-24', className }: { count?: number; rowClass?: string; className?: string }) {
  if (FEATURES.loadingShapes) {
    return (
      <ul aria-hidden="true" data-loading-rows="" className={cn('space-y-2', className)}>
        {Array.from({ length: count }, (_, i) => (
          <li key={i} data-loading-block="" className={cn('flex items-center gap-3 overflow-hidden rounded-lg border border-hairline bg-surface px-3', rowClass)}>
            <span data-loading-bar="" className="size-10 flex-none rounded-lg" />
            <span className="block min-w-0 flex-1 space-y-2.5">
              <span data-loading-bar="" className={cn('block h-3 rounded', LINE_WIDTHS[i % LINE_WIDTHS.length])} />
              <span data-loading-bar="" className="block h-3 w-1/3 rounded" />
            </span>
          </li>
        ))}
      </ul>
    )
  }
  return (
    <ul aria-hidden="true" data-loading-rows="" className={cn('space-y-2', className)}>
      {Array.from({ length: count }, (_, i) => (
        <li key={i} data-loading-block="" className={cn(LOADING_BLOCK, rowClass)} />
      ))}
    </ul>
  )
}

/**
 * What a page says while one of its lists is on its way. With loadingShapes on, the shared rows with `words` for a
 * screen reader; off, `children`, the page's own line, exactly as it was.
 */
export function LoadingList({ words, count = 3, rowClass = 'h-20', className, children }: { words: string; count?: number; rowClass?: string; className?: string; children: ReactNode }) {
  if (!FEATURES.loadingShapes) return <>{children}</>
  return (
    <div className={className}>
      <p role="status" className="sr-only">{words}</p>
      <LoadingRows count={count} rowClass={rowClass} />
    </div>
  )
}

/** A page about one thing (an event, a club, a post) while it is on its way: a panel of facts beside lines of words. Its page says it is loading. */
export function LoadingDetail({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" data-loading-detail="" className={cn('grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]', className)}>
      <div className="space-y-3 rounded-lg border border-hairline bg-surface p-5 lg:order-last">
        {['w-1/3', 'w-2/3', 'w-1/2', 'w-3/4'].map((width) => <span key={width} data-loading-bar="" className={cn('block h-3 rounded', width)} />)}
        <span data-loading-bar="" className="block h-11 w-full rounded-lg" />
      </div>
      <div className="min-w-0 space-y-3">
        <span data-loading-bar="" className="block h-5 w-1/3 rounded" />
        {['w-full', 'w-11/12', 'w-4/5', 'w-2/3'].map((width) => <span key={width} data-loading-bar="" className={cn('block h-3 rounded', width)} />)}
      </div>
    </div>
  )
}
