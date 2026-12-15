// src/components/layout/LoadingRows.tsx
//
// The one wait pattern for a page whose list comes from the server (the
// Tournaments page began it): the page's header and its controls are drawn at
// once, and the list is held by quiet grey rows of the height the real rows
// have, so nothing moves when the data arrives. The blocks are still (nothing
// on the site pulses or moves by itself) and hidden from assistive
// technology; the page says it is loading in one status line of its own.
import { cn } from '@/lib/utils'

/** The look of one quiet block: the Tournaments page's own. */
export const LOADING_BLOCK = 'rounded-xl border border-border bg-muted/70'

/** A bar of the height of a 44 pixel control, standing where a field or a row of buttons will be. */
export function LoadingBar({ className }: { className?: string }) {
  return <div aria-hidden="true" data-loading-block="" className={cn(LOADING_BLOCK, 'h-11', className)} />
}

/** `count` rows, each `rowClass` high (a Tailwind height), standing where the list's rows will be. */
export function LoadingRows({ count = 6, rowClass = 'h-24', className }: { count?: number; rowClass?: string; className?: string }) {
  return (
    <ul aria-hidden="true" data-loading-rows="" className={cn('space-y-2', className)}>
      {Array.from({ length: count }, (_, i) => (
        <li key={i} data-loading-block="" className={cn(LOADING_BLOCK, rowClass)} />
      ))}
    </ul>
  )
}
