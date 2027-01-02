// src/areas/governance/components/AboutTabs.tsx
//
// The About page's row of tabs (WS14). Each tab is its own page at its own
// address, so this is a row of links in a nav, not an ARIA tab list; the tab
// on screen says so with aria-current="page" and is marked by a thick gold
// underline and bolder words as well as by colour, at every width
// (aboutStrip.ts).
import { useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { aboutTabs, tabOf } from '@/areas/governance/aboutTabs'
import { STRIP_ROW, stripTab } from '@/areas/governance/components/aboutStrip'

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
    <nav ref={row} aria-label="About" data-slot="about-strip" className="-mx-4 mb-6 overflow-x-auto px-4 sm:-mx-6 sm:px-6">
      <ul className={STRIP_ROW}>
        {aboutTabs().map((tab) => {
          const on = current?.id === tab.id
          return (
            <li key={tab.id}>
              <Link
                to={tab.href}
                ref={on ? here : undefined}
                aria-current={on ? 'page' : undefined}
                className={stripTab(on)}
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
