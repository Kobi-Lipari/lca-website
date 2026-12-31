// src/components/layout/AboutMenu.tsx
//
// The new header's More menu (WS02; the About menu until decision 121):
// More ▾ in the row of sections, and the panel it opens, with the
// association's pages from src/lib/nav.ts (aboutMenu). Decision 123 trimmed
// it: Governance, Our history and Scoresheet Scanner at the top under no heading, then
// Get in Touch (Contact, Website Help), Support LCA (Donate) and Follow LCA
// ("LCA on Facebook ↗", and "LCA on Instagram ↗" while the instagram switch
// is on), each under a small heading, a hairline between groups. Governance
// is the one governance row: it opens Board & Regions, and the governance
// pages' own side tabs reach About LCA, Annual Meeting and State Champions.
// Board & Regions opens the About page's tab once newAbout is on, and State
// Champions its champions tab once newNews is on; until then each opens
// today's page. Donate sits in the menu, since the header's bar never holds
// it (decision 68); it opens the donation dialog until the Give page exists,
// then goes to /give. The panel is 272 pixels wide, every row 44 pixels
// tall, and its right edge lines up with the More button's, so it never runs
// past the window at 1024.
//
// The row of the page a visitor is on is marked "You are here", beside its
// title, and carries aria-current="page", which a screen reader announces in
// place of the words, so they are hidden from it: the one row whose address
// the path is at or under, the longest when several are, so Governance
// is the current row on every page its side tabs reach. The menu opens on a click and by
// the keyboard, as src/components/layout/navMenu.ts sets out, never on hover.
// The panel is a light surface inside the navy header, so it gives its
// controls the look's own focus ring back (data-ring-ground, src/index.css).
//
// The current row is the one place WS02 writes gold on a light ground in
// this file, as test/unit/fixtures/goldAllowlist.ts lists it (WS02_GOLD):
// "You are here" at 13 pixels and weight 600 in #705718 on the row's
// #f3eedc tint, 5.9:1, as the decided board draws it. Both are hex classes,
// as the fixture and the brief's AC21 write them: the new look has no token
// for the tint, and the gold guard (test/unit/goldText.test.ts) places a
// WS02 use only as a hex class, beside its words, at its size and on its
// ground. In dark mode the row takes the look's muted ground and the words
// its ink, never gold on the dark row.
import { useId, useRef } from 'react'
import { ChevronDown } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useNavMenu } from '@/components/layout/navMenu'
import { ABOUT_FOOTER_TITLE, MORE_LABEL, aboutMenu, navEntry, pathIsUnder, rowAddresses, type NavEntry, type NavId } from '@/lib/nav'
import { cn } from '@/lib/utils'

interface AboutMenuProps {
  /** The page is in the About section: the button carries aria-current and the section's line. */
  current: boolean
  /** The classes of the row's sections, which the button shares. */
  buttonClassName: string
  /** Opens the donation dialog, handed the control the focus goes back to when it closes. */
  onDonate: (from: HTMLElement | null) => void
  /** The button's word: More, unless a header names the section About (the navy family does). */
  label?: string
}

/** The current row: the one whose address the path is at or under, the longest when several are. */
function currentRow(pathname: string, rows: readonly NavEntry[]): NavId | null {
  let best: { id: NavId; length: number } | null = null
  for (const row of rows) {
    if (row.id === 'donate' || row.href === null || row.leavesSite) continue
    for (const address of rowAddresses(row.id)) {
      if (pathIsUnder(pathname, address) && (!best || address.length > best.length)) best = { id: row.id, length: address.length }
    }
  }
  return best?.id ?? null
}

export function AboutMenu({ current, buttonClassName, onDonate, label = MORE_LABEL }: AboutMenuProps) {
  const wrapperRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const menu = useNavMenu({ wrapper: wrapperRef, button: buttonRef, panel: panelRef })
  const { pathname } = useLocation()
  const { groups, rows, footerRows } = aboutMenu()
  const here = currentRow(pathname, rows.map((id) => navEntry(id)))
  const outside = footerRows.map((id) => navEntry(id))
  const headings = useId()

  return (
    <div ref={wrapperRef} className="relative" onKeyDown={menu.onKeyDown} onBlur={menu.onBlur}>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={menu.open}
        aria-controls={menu.open ? menu.panelId : undefined}
        aria-current={current ? 'page' : undefined}
        onClick={menu.toggle}
        onKeyDown={menu.onButtonKeyDown}
        className={buttonClassName}
      >
        {label}
        <ChevronDown aria-hidden="true" className={cn('size-4 transition-transform', menu.open && 'rotate-180')} />
      </button>
      {menu.open && (
        <div
          ref={panelRef}
          id={menu.panelId}
          data-slot="about-menu"
          data-ring-ground="light"
          className="absolute right-0 top-full z-50 mt-3 w-[272px] max-w-[calc(100vw-2rem)] rounded-xl border border-hairline bg-raised p-2 text-ink shadow-xl"
        >
          {groups.map((group, i) => {
            const headingId = group.title ? `${headings}-${i}` : undefined
            return (
              <div key={group.title ?? 'top'} className={cn(i > 0 && 'mt-2 border-t border-hairline pt-2')}>
                {group.title && (
                  <p id={headingId} data-slot="about-menu-group" className="px-3 pb-1 text-[11.5px] font-semibold tracking-[0.1em] text-ink-muted uppercase">
                    {group.title}
                  </p>
                )}
                <ul aria-labelledby={headingId}>
                  {group.rows.map((id) => {
                    const entry = navEntry(id)
                    if (entry.href === null) {
                      return (
                        <li key={entry.id}>
                          <button
                            type="button"
                            onClick={() => {
                              menu.close()
                              // The row goes with the panel, so About holds the focus
                              // until the dialog takes it, never the page's body; the
                              // page is not scrolled for it, as the bar is in view.
                              buttonRef.current?.focus({ preventScroll: true })
                              onDonate(buttonRef.current)
                            }}
                            className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-[15px] font-medium hover:bg-muted"
                          >
                            {entry.label}
                          </button>
                        </li>
                      )
                    }
                    return (
                      <li key={entry.id}>
                        <Link
                          to={entry.href}
                          aria-current={entry.id === here ? 'page' : undefined}
                          onClick={menu.close}
                          className={cn(
                            'flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 text-[15px] font-medium',
                            entry.id === here ? 'bg-[#f3eedc] font-semibold dark:bg-muted' : 'hover:bg-muted',
                          )}
                        >
                          <span>{entry.label}</span>
                          {entry.id === here && (
                            <span aria-hidden="true" className="text-[13px] font-semibold text-[#705718] dark:text-ink">
                              You are here
                            </span>
                          )}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          })}
          <div className="mt-2 border-t border-hairline pt-2">
            <p id={`${headings}-follow`} data-slot="about-menu-group" className="px-3 pb-1 text-[11.5px] font-semibold tracking-[0.1em] text-ink-muted uppercase">
              {ABOUT_FOOTER_TITLE}
            </p>
            <ul aria-labelledby={`${headings}-follow`}>
              {outside.map((entry) => (
                <li key={entry.id}>
                  <a
                    href={entry.href ?? undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={menu.close}
                    className="flex min-h-11 items-center rounded-lg px-3 text-[15px] font-medium hover:bg-muted"
                  >
                    {entry.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}
