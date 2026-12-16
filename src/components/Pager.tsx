// src/components/Pager.tsx
//
// Numbered pages under a list that the server answers a page at a time: the line that says which rows are shown, then
// Previous, the page numbers with long runs shortened (1 … 4 5 6 … 25) and Next. Each page is a link to its own
// address (?page=N, with the list's search and filters kept), so Back, a refresh and a shared link land on the same
// page. The current page is marked with aria-current and by shape as well as colour; every link is at least 44 by 44
// pixels and named for the page it goes to. When every match fits on one page, or there is none, nothing is drawn.
//
// The arithmetic is src/lib/pager.ts. The caller keeps the page in the address and reads the rows for it.
import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'

import { clampPage, countLine, pageItems } from '@/lib/pager'
import { cn } from '@/lib/utils'

export interface PagerProps {
  /** The page shown, from 1. */
  page: number
  /** How many pages the matches fill; 1 when there are none. */
  count: number
  /** Rows a page holds. */
  size: number
  /** Every match, over all pages. */
  total: number
  /** The rows' noun, plural ("members"), and singular. */
  noun: string
  one?: string
  /** The address of page `n`: the list's own, with the page set. */
  hrefFor: (n: number) => string
  /** The name of the links' landmark, as "Members pages". */
  label: string
  /** A page is being read: the links stay, and the count line says so to no one twice. */
  busy?: boolean
  className?: string
}

const LINK = 'inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg border px-3 text-sm font-medium transition-colors motion-reduce:transition-none outline-none focus-visible:ring-3 focus-visible:ring-focus'
const IDLE = 'border-border bg-background text-foreground hover:bg-muted'
const CURRENT = 'border-brand-navy bg-brand-navy text-white underline underline-offset-4'
const HELD = 'border-border bg-background text-muted-foreground opacity-50'

export function Pager({ page, count, size, total, noun, one, hrefFor, label, busy, className }: PagerProps) {
  const pages = Math.max(1, count)
  const current = clampPage(page, pages)
  const nav = useRef<HTMLElement>(null)
  // Previous on page 1 and Next on the last page are not links. When the one pressed stops being a link, the focus goes
  // to the current page's link, so it is never dropped onto the page's top.
  const pressed = useRef(false)
  useEffect(() => {
    if (!pressed.current) return
    pressed.current = false
    const box = nav.current
    if (box && !box.contains(document.activeElement)) box.querySelector<HTMLElement>('[aria-current="page"]')?.focus()
  }, [current])
  const press = () => { pressed.current = true }

  const line = countLine(current, size, total, noun, one)
  // One page that holds every match, or none, needs no links and no line: the list, its heading and its own words for
  // an empty list already say it all, and the page stays as it was before there were numbered pages.
  if (pages <= 1) return null
  const edge = (to: number, words: string, icon: ReactNode, after: boolean, on: boolean) => (
    on ? (
      <Link to={hrefFor(to)} onClick={press} className={cn(LINK, IDLE)} aria-label={`${words} page`}>
        {!after && icon}
        <span aria-hidden="true" className="hidden sm:inline">{words}</span>
        {after && icon}
      </Link>
    ) : (
      // Not a link at the edge: named and held, and out of the tab order.
      <span role="link" aria-disabled="true" aria-label={`${words} page`} className={cn(LINK, HELD, 'cursor-not-allowed')}>
        {!after && icon}
        <span aria-hidden="true" className="hidden sm:inline">{words}</span>
        {after && icon}
      </span>
    )
  )

  return (
    <div data-slot="pager" className={cn('mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between', className)}>
      {/* Said politely when it changes; not a status role, which the page's own notes above the list hold. */}
      <p aria-live="polite" aria-busy={busy || undefined} data-slot="pager-count" className="text-sm text-muted-foreground">{line}</p>
      <nav ref={nav} aria-label={label}>
        <ul className="flex flex-wrap items-center gap-1">
          <li>{edge(current - 1, 'Previous', <ChevronLeft className="size-4" aria-hidden="true" />, false, current > 1)}</li>
          {pageItems(current, pages).map((item, i) => (
            item === 'gap' ? (
              <li key={i < 3 ? 'skip-before' : 'skip-after'} aria-hidden="true" className="inline-flex min-h-11 min-w-6 items-center justify-center text-muted-foreground">…</li>
            ) : (
              <li key={item}>
                <Link
                  to={hrefFor(item)}
                  onClick={press}
                  aria-current={item === current ? 'page' : undefined}
                  aria-label={`Page ${item}`}
                  className={cn(LINK, item === current ? CURRENT : IDLE)}
                >
                  {item.toLocaleString('en-US')}
                </Link>
              </li>
            )
          ))}
          <li>{edge(current + 1, 'Next', <ChevronRight className="size-4" aria-hidden="true" />, true, current < pages)}</li>
        </ul>
      </nav>
    </div>
  )
}
