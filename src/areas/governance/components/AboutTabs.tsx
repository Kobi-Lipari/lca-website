// src/areas/governance/components/AboutTabs.tsx
//
// The About page's row of tabs (WS14). Each tab is its own page at its own
// address, so this is a row of links in a nav, not an ARIA tab list; the tab
// on screen says so with aria-current="page" and is marked by an underline
// and a filled ground as well as by colour, at every width.
import { useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ABOUT_TABS, tabOf } from '@/areas/governance/aboutTabs'
import { cn } from '@/lib/utils'

export function AboutTabs() {
  const { pathname } = useLocation()
  const current = tabOf(pathname)
  const row = useRef<HTMLElement>(null)
  const here = useRef<HTMLAnchorElement>(null)
  // The row scrolls sideways on a phone: the tab on screen is brought to the
  // middle by moving the row's own scroll, never the page's.
  useEffect(() => {
    const tab = here.current
    const scroller = row.current
    if (!tab || !scroller) return
    const left = Math.max(0, tab.offsetLeft - (scroller.clientWidth - tab.offsetWidth) / 2)
    if (typeof scroller.scrollTo === 'function') scroller.scrollTo({ left })
    else scroller.scrollLeft = left
  }, [pathname])
  return (
    <nav ref={row} aria-label="About" className="-mx-6 mb-6 overflow-x-auto px-6">
      <ul className="flex w-max gap-2">
        {ABOUT_TABS.map((tab) => {
          const on = current?.id === tab.id
          return (
            <li key={tab.id}>
              <Link
                to={tab.href}
                ref={on ? here : undefined}
                aria-current={on ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-11 items-center whitespace-nowrap rounded-full border px-4 py-1.5 text-sm transition-colors',
                  on
                    ? 'border-brand-navy bg-brand-navy font-medium text-white underline decoration-2 underline-offset-4'
                    : 'border-border bg-card text-muted-foreground hover:border-ink/40 hover:text-foreground',
                )}
              >
                {tab.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
