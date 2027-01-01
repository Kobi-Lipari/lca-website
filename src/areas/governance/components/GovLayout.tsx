// src/areas/governance/components/GovLayout.tsx
import { useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { PageHero } from '@/components/PageHero'
import type { TrailStep } from '@/components/PageSeal'
import { useHeritageOrnaments, useInHeritageLayout } from '@/contexts/heritage-layout'
import { AboutTabs } from '@/areas/governance/components/AboutTabs'
import { onAboutTab } from '@/areas/governance/aboutTabs'
import { STRIP_ROW, stripTab } from '@/areas/governance/components/aboutStrip'
import { FEATURES } from '@/lib/features'
import { chromeOn, navLabel } from '@/lib/nav'
import { PAGES, SECTION_STEPS, pageTrail, type PageKey } from '@/lib/pageNames'
import { cn } from '@/lib/utils'

/**
 * The governance links, named as the header and footer name them, so one
 * page never goes by two names: with the new navigation on, the More menu's
 * own labels (Board & Regions, Minutes) from src/lib/nav.ts; with it off,
 * today's header and footer labels in Title Case (decisions 119 and 121).
 * Annual Meeting and State Champions are the last two tabs: the menu holds
 * one Governance row (decisions 121 and 123), so the tabs are the way on to
 * the meeting page and the honor roll too.
 */
function govLinks() {
  // With governanceTidy on, State Champions is not a Governance page: the header, the footer and the Play group link to it.
  const links = allGovLinks()
  return FEATURES.governanceTidy ? links.filter((link) => !/champions/.test(link.href)) : links
}

function allGovLinks() {
  // With newAbout on, the governance pages are the About page's tabs.
  if (FEATURES.newAbout) {
    return [
      { label: 'About LCA',        href: '/about' },
      { label: PAGES.history.name, href: PAGES.history.path },
      { label: PAGES.board.name,   href: '/about/board' },
      { label: PAGES.bylaws.name,  href: '/about/bylaws' },
      FEATURES.recordsPage ? { label: PAGES.records.name, href: PAGES.records.path } : { label: PAGES.minutes.name, href: '/about/minutes' },
      { label: PAGES.annualMeeting.name, href: '/meeting' },
      { label: PAGES.champions.name, href: FEATURES.aboutChampions && !FEATURES.championsPage ? '/about/champions' : '/champions' },
    ]
  }
  if (!chromeOn()) {
    return [
      { label: 'About LCA',        href: '/about' },
      { label: 'Board Members',    href: '/governance/board' },
      { label: 'Bylaws & Rules',   href: '/governance/bylaws' },
      { label: 'Meeting Minutes',  href: '/governance/minutes' },
      { label: 'Annual Meeting',   href: '/meeting' },
      { label: 'State Champions',  href: '/champions' },
    ]
  }
  return [
    { label: navLabel('aboutLca'),       href: '/about' },
    { label: navLabel('boardRegions'),   href: '/governance/board' },
    { label: navLabel('bylawsRules'),    href: '/governance/bylaws' },
    { label: navLabel('minutes'),        href: '/governance/minutes' },
    { label: navLabel('annualMeeting'),  href: '/meeting' },
    { label: navLabel('stateChampions'), href: '/champions' },
  ]
}

export function GovSidebar() {
  const { pathname } = useLocation()
  return (
    <aside className="hidden lg:block lg:w-52 lg:flex-shrink-0">
      <div className="sticky top-24 overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="bg-brand-navy px-4 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-white/60">Governance</p>
        </div>
        <nav className="py-1">
          {govLinks().map((link) => (
            <Link
              key={link.href}
              to={link.href}
              aria-current={pathname === link.href ? 'page' : undefined}
              className={cn(
                'flex min-h-11 items-center border-l-2 px-4 py-2.5 text-sm transition-colors',
                pathname === link.href
                  ? 'border-lca-gold bg-lca-gold/5 font-medium text-ink'
                  : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground',
              )}
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </aside>
  )
}

/**
 * The same links as GovSidebar, as a row of tabs for screens where the
 * sidebar is hidden. The navbar opens governance straight on Board members,
 * so without this a phone had no way on to About, Bylaws or Minutes.
 */
function GovTabs() {
  const { pathname } = useLocation()
  const current = useRef<HTMLAnchorElement>(null)
  const row = useRef<HTMLElement>(null)
  // The row scrolls sideways, so the current tab is brought into view on
  // load and on a change of page (decision 125): centered across by moving
  // the row's own scroll, never by scrollIntoView, which would also move the
  // keyboard's starting point and send the first Tab past the skip link. The
  // page never moves. Reduced motion jumps.
  useEffect(() => {
    const tab = current.current
    const scroller = row.current
    if (!tab || !scroller) return
    const left = Math.max(0, tab.offsetLeft - (scroller.clientWidth - tab.offsetWidth) / 2)
    const calm = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (typeof scroller.scrollTo === 'function') scroller.scrollTo({ left, behavior: calm ? 'instant' : 'smooth' })
    else scroller.scrollLeft = left
  }, [pathname])
  return (
    <nav ref={row} aria-label="Governance" data-slot={FEATURES.newAbout ? 'about-strip' : undefined} className="-mx-4 mb-6 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:hidden">
      <div className={FEATURES.newAbout ? STRIP_ROW : 'flex w-max gap-2'}>
        {govLinks().map((link) => (
          <Link
            key={link.href}
            to={link.href}
            ref={pathname === link.href ? current : undefined}
            aria-current={pathname === link.href ? 'page' : undefined}
            className={
              FEATURES.newAbout
                ? stripTab(pathname === link.href)
                : cn(
                    'inline-flex min-h-11 items-center whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm transition-colors',
                    pathname === link.href
                      ? 'border-brand-navy bg-brand-navy font-medium text-white underline decoration-2 underline-offset-4'
                      : 'border-border bg-card text-muted-foreground hover:border-ink/40 hover:text-foreground',
                  )
            }
          >
            {link.label}
          </Link>
        ))}
      </div>
    </nav>
  )
}

export function GovLayout({
  page,
  title,
  subtitle,
  eyebrow,
  meta,
  trail,
  updated,
  children,
}: {
  /** The page's entry in src/lib/pageNames.ts, which gives its breadcrumb; a page of the About group with none is under About LCA. */
  page?: PageKey
  title: string
  subtitle: string
  /** The hero's gold pill, for a page that shows one; left out where the hero carries the "Since 1909" mark. */
  eyebrow?: string | null
  /** The hero's row of icon facts under the title, for a page that has one. */
  meta?: React.ReactNode
  /** The hero's breadcrumbs with pageHeaderSeal on: Home, About and the page by default; the About page passes Home and About. */
  trail?: readonly TrailStep[]
  /**
   * The "Last updated" line of an About tab (WS14): the words once the
   * tab's records have loaded, or null while they load, when the line's room
   * is held so the footer does not jump. Left out, the tab has no such line.
   */
  updated?: string | null
  children: React.ReactNode
}) {
  const { pathname } = useLocation()
  // With newAbout on, the page is one of the About page's tabs, or the annual
  // meeting or the champions page beside them.
  const tabbed = FEATURES.newAbout && onAboutTab(pathname)
  // Inside HeritageLayout its column is a plain element, since the site's
  // own <main> (src/App.tsx) already holds the page and a page has one main
  // landmark. Elsewhere the column stays the main it has been. No rule opens
  // the page under its heading band: the hero's gold line is the one
  // (decision 119).
  // With newAbout on the page draws no main of its own, whatever the look.
  const Column = useInHeritageLayout() || FEATURES.newAbout ? 'div' : 'main'
  // Under the new look the hero carries the "Since 1909" mark, so a page's own
  // gold pill would stack a second mark over it: it is left out then, and
  // drawn as before everywhere else (decision 125).
  const since = useHeritageOrnaments()
  return (
    <div>
      <PageHero photo={page === 'history' || page === 'longerHistory' ? 'about' : page === 'about' || page === 'champions' || page === 'board' || page === 'bylaws' || page === 'minutes' ? page : undefined} title={title} subtitle={subtitle} eyebrow={since ? null : eyebrow} meta={meta} trail={trail ?? (page ? pageTrail(page, title) : [{ label: PAGES.home.name, to: PAGES.home.path }, SECTION_STEPS.about, { label: title }])} />
      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
        {tabbed ? (
          <Column className="min-h-[40rem] min-w-0">
            {updated !== undefined && <p className="mb-4 min-h-5 text-sm text-muted-foreground" data-slot="last-updated">{updated ?? <span aria-hidden="true">&nbsp;</span>}</p>}
            <AboutTabs />
            {children}
          </Column>
        ) : (
          <div className="flex gap-8">
            <GovSidebar />
            <Column className="min-w-0 flex-1">
              <GovTabs />
              {children}
            </Column>
          </div>
        )}
      </section>
    </div>
  )
}

export function DocRow({
  title,
  filename,
  file_url,
}: {
  title: string
  filename?: string | null
  file_url?: string | null
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-border py-3 last:border-0">
      <div className="flex items-center gap-3 min-w-0">
        <svg viewBox="0 0 24 24" className="size-5 flex-shrink-0 fill-bad-500" aria-hidden="true">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm4 18H6V4h7v5h5v11zm-5.5-9.5C11 11.1 9.5 12 8 12H7v4H5.5V8H8c1.5 0 3 .9 3 2.5zM7 11h1c.8 0 1.5-.4 1.5-1.5S8.8 8 8 8H7v3z"/>
        </svg>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">{title}</p>
          {filename && <p className="text-xs text-muted-foreground">{filename}</p>}
        </div>
      </div>
      {file_url ? (
        <a
          href={file_url}
          target="_blank"
          rel="noopener noreferrer"
          download
          className="flex min-h-11 flex-shrink-0 items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium transition-colors hover:border-border-strong hover:bg-muted/30"
        >
          <svg viewBox="0 0 24 24" className="size-3.5 fill-current" aria-hidden="true">
            <path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/>
          </svg>
          Download
        </a>
      ) : (
        <span className="flex-shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">Pending upload</span>
      )}
    </div>
  )
}