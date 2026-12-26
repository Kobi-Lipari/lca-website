// src/components/layout/SiteHeader.tsx
//
// The new header (WS02), which Navbar draws with the chrome on (newNav and
// newLook, chromeOn in src/lib/nav.ts) in two forms: the desktop form for
// windows 1024 pixels wide and wider, and the tablet form, its narrower
// form, from 768 to 1023 pixels. Below 768 pixels the phone's app bar,
// src/components/layout/MobileAppBar.tsx, is drawn instead. Crossing 1024
// pixels keeps this header and changes its form.
//
// One navy row, 64 pixels high, that stays at the top of the window and
// never condenses (brief 1.4; the decided board's bar that shrinks on scroll
// gives way to the rulings). In it, in order:
//
// - the brand link to the home page, always named "Louisiana Chess
//   Association, home": the rook mark (LcaMark, decision D1), hidden from
//   screen readers, beside the two-line name, with no plate;
// - the sections from src/lib/nav.ts: all six in the desktop form, About
//   opening the About menu (src/components/layout/AboutMenu.tsx), and
//   Tournaments and Clubs alone in the tablet form; the one the page is in
//   carries aria-current="page" and a gold line at its foot, drawn inside
//   its box so nothing in the row moves when the page changes, and an
//   underline in forced colours, which draw no such line;
// - the utilities: Log in, which hands /login the page the person is on, or
//   the My LCA menu (src/components/layout/MyLcaMenu.tsx) once they are
//   signed in; then, in the desktop form, Join LCA or Renew, the gold
//   button, by the member's status, and in the tablet form the bordered
//   Menu button, which opens the Menu sheet
//   (src/components/layout/MobileMenu.tsx) as a drawer from the right, where
//   Donate, Join LCA and Renew are. In the page frame the sheet is the one
//   the dock's provider holds (src/components/layout/BottomDock.tsx), which
//   the phone's app bar and its Menu tab open too, so a drawer open as the
//   window narrows below 768 pixels stays open as the phone's sheet, and the
//   phone's sheet stays open as the drawer; the window widening into the
//   desktop form closes it, with the focus on the brand link, since that form
//   has no Menu button to come back to.
//
// Donate is in neither form's row, at any width, as chosen on Monday,
// November 16, 2026 (decision 68): in the desktop form it is the About
// menu's last group, Support LCA, so the row fits its window at any text
// size, and in the tablet form, which has no About menu, the first row of
// the drawer's More card. It opens the donation dialog until the
// Give page exists behind newMembership, then goes to /give. The dialog's
// code is fetched the first time it opens, and the sheet's the first time
// Menu is pressed, rather than with the header, which every page loads,
// since their parts would otherwise join the script every visitor waits
// for; once drawn each stays drawn, closed, so it closes as it always has
// and hands the focus back. Both are drawn inside the bars' own boundary
// (OnDemand), so a file that cannot be fetched closes what was opening and
// says so, and the page stays.
//
// When the row is too tight, in either form, the two-line name hides while
// the link keeps its name, measured from the row's natural width rather
// than set by breakpoint. It is the one part that gives way: no section,
// Log in or My LCA, Join LCA or Renew, or Menu ever leaves the bar.
//
// The header writes its height to --header-h on the page's root while it is
// drawn, which the page's scroll padding reads (src/index.css), so a control
// the keyboard moves to is scrolled clear of it. Its navy is the brand navy
// read through its variable, not the navy band classes, whose gold focus
// ring rule would outrank the menus' own; data-ring-ground="navy" gives its
// controls the gold ring.
import { lazy, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Menu as MenuIcon } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { LcaMark } from '@/components/LcaMark'
import { AboutMenu } from '@/components/layout/AboutMenu'
import { MyLcaAccount, MyLcaMenu } from '@/components/layout/MyLcaMenu'
import { OnDemand } from '@/components/layout/OnDemand'
import { useDock } from '@/components/layout/dockParts'
import {
  HOME_NAME,
  MENU_BUTTON,
  joinSlotOf,
  logInFrom,
  useClosedOnPageChange,
  useHeaderHeight,
  useOnDemandPart,
} from '@/components/layout/headerParts'
import { Button } from '@/components/ui/button'
import { SearchTrigger } from '@/components/layout/SearchTrigger'
import { useAuth } from '@/contexts/auth-context'
import { headerSections, headerUtilities, navEntry, navLabel, searchOn, sectionFor } from '@/lib/nav'
import { cn } from '@/lib/utils'

/** The donation dialog, fetched the first time Donate is pressed. */
const DonateDialog = lazy(() => import('@/components/DonateButton').then((m) => ({ default: m.DonateDialog })))

/** The Menu sheet, fetched the first time Menu is pressed in the tablet form. */
const MobileMenu = lazy(() => import('@/components/layout/MobileMenu').then((m) => ({ default: m.MobileMenu })))

/** The header's two forms: the desktop's from 1024 pixels up, and the tablet's from 768 to 1023. */
export type HeaderForm = 'desktop' | 'tablet'

/**
 * A section of the row: 15 pixels at weight 500, 12 pixels a side and 44
 * high. The current one has a 2-pixel line in the gold for dark grounds at
 * its foot; hover draws a 1-pixel white line in the same place, never a veil.
 * Both are shadows inside the box, so no width or height changes with them.
 * Forced colours (Windows High Contrast and the like) draw no shadow at all,
 * so there the current section, and a hovered one, is underlined instead, in
 * the colour the person's own palette gives words; an underline changes no
 * box either.
 */
function sectionClass(current: boolean): string {
  return cn(
    'inline-flex min-h-11 items-center gap-1 px-3 text-[15px] font-medium forced-colors:underline-offset-8',
    current
      ? 'shadow-[inset_0_-2px_0_var(--gold-on-dark)] forced-colors:underline forced-colors:decoration-2'
      : 'hover:shadow-[inset_0_-1px_0_currentColor] forced-colors:hover:underline',
  )
}

/** Log in and the My LCA button: 14 pixels at weight 500, 44 high, underlined on hover. */
const UTILITY = 'inline-flex min-h-11 items-center px-2 text-sm font-medium underline-offset-4 hover:underline'

/** How far the row has given way: 0, everything in the bar; 1, the two-line name hidden. */
type Level = 0 | 1

/** The widths the squeeze reads, in pixels. */
interface RowWidths {
  /** The row's own width, inside its padding. */
  room: number
  /** The gap between the brand link, the sections and the utilities. */
  gap: number
  /** The rook mark, the gap inside the brand link and the two-line name. */
  mark: number
  brandGap: number
  words: number
  /** Search, with the gap before it: 0 when the bar draws none. */
  search: number
  /** The sections. */
  nav: number
  /** Log in or My LCA, with the join slot or the Menu button. */
  account: number
}

/**
 * The first level whose natural width fits the room. Each level's natural
 * width is a sum of widths kept from when each part was last drawn, so it
 * does not change with the level, and the level depends on the room alone:
 * it cannot flap at its edge. When even the last level does not fit, the
 * row stays at it and no part leaves.
 */
function squeezeLevel(w: RowWidths, centered: boolean): Level {
  const brand = (level: Level) => w.mark + (level < 1 ? w.brandGap + w.words : 0) + w.search
  // The desktop form centers the sections on the bar: the two side columns
  // are as wide as the wider of the brand and the account, so the room it
  // needs is the sections, their two gaps and twice that column. Where even
  // the narrowest level does not fit, the columns grow to their content and
  // the sections sit a little off the bar's center rather than collide.
  const natural = (level: Level) =>
    centered ? w.nav + 2 * w.gap + 2 * Math.max(brand(level), w.account) : brand(level) + w.gap + w.nav + w.gap + w.account
  return natural(0) <= w.room ? 0 : 1
}

interface RowParts {
  row: RefObject<HTMLDivElement | null>
  brand: RefObject<HTMLAnchorElement | null>
  words: RefObject<HTMLSpanElement | null>
  nav: RefObject<HTMLElement | null>
  account: RefObject<HTMLDivElement | null>
}

/**
 * The level the row is at, worked out in a ResizeObserver's callback over
 * the row and each part that can change width (fonts arriving, someone
 * signing in, the window resized, the form changing). A hidden part measures
 * nothing, so the width the name had when last drawn is kept while it
 * hides. The observer's first callback comes as it starts watching, so
 * nothing is measured, and no state is set, in the effect itself.
 */
function useSqueeze(parts: RowParts, centered: boolean): Level {
  const [level, setLevel] = useState<Level>(0)
  const kept = useRef({ words: 0 })
  useLayoutEffect(() => {
    const row = parts.row.current
    const brand = parts.brand.current
    const words = parts.words.current
    const nav = parts.nav.current
    const account = parts.account.current
    const searchEl = brand?.parentElement?.querySelector('[data-slot="search-button"]') ?? null
    if (!row || !brand || !words || !nav || !account || typeof ResizeObserver === 'undefined') return
    const width = (el: Element | null) => (el ? el.getBoundingClientRect().width : 0)
    const px = (value: string) => parseFloat(value) || 0
    const measure = () => {
      if (width(words) > 0) kept.current.words = width(words)
      const rowStyle = getComputedStyle(row)
      setLevel(
        squeezeLevel({
          room: row.clientWidth - px(rowStyle.paddingLeft) - px(rowStyle.paddingRight),
          gap: px(rowStyle.columnGap),
          mark: width(brand.querySelector('[data-slot="lca-mark"]')),
          brandGap: px(getComputedStyle(brand).columnGap),
          words: kept.current.words,
          search: width(searchEl) > 0 ? width(searchEl) + px(getComputedStyle(brand.parentElement!).columnGap) : 0,
          nav: width(nav),
          account: width(account),
        }, centered),
      )
    }
    const watch = new ResizeObserver(measure)
    for (const el of [row, words, nav, account, ...(searchEl ? [searchEl] : [])]) watch.observe(el)
    return () => watch.disconnect()
  }, [parts.row, parts.brand, parts.words, parts.nav, parts.account, centered])
  return level
}

export interface SiteHeaderProps {
  /** The desktop form, from 1024 pixels up (the default), or the tablet form, from 768 to 1023. */
  form?: HeaderForm
}

export function SiteHeader({ form = 'desktop' }: SiteHeaderProps) {
  const auth = useAuth()
  const location = useLocation()
  const tablet = form === 'tablet'
  const headerRef = useRef<HTMLElement>(null)
  const rowRef = useRef<HTMLDivElement>(null)
  const brandRef = useRef<HTMLAnchorElement>(null)
  const wordsRef = useRef<HTMLSpanElement>(null)
  const navRef = useRef<HTMLElement>(null)
  const accountRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLButtonElement>(null)
  /** The control the focus goes back to when the donation dialog closes. */
  const donateFrom = useRef<HTMLElement | null>(null)
  const dock = useDock()
  const ownSheetId = useId()
  const donation = useOnDemandPart()
  const ownSheet = useOnDemandPart()
  // The one sheet of the dock's provider, or, drawn on its own, a drawer of its own.
  const sheet = dock?.sheet ?? ownSheet
  const sheetId = dock?.sheetId ?? ownSheetId

  useHeaderHeight(headerRef)
  // The provider closes its own sheet on a change of page and from 1024
  // pixels up; these two close the header's own, when it is drawn alone.
  useClosedOnPageChange(ownSheet)
  const level = useSqueeze({ row: rowRef, brand: brandRef, words: wordsRef, nav: navRef, account: accountRef }, !tablet)
  // The drawer has no Menu button to come back to from 1024 pixels up, so
  // the window widening into the desktop form closes it.
  if (!tablet && ownSheet.open) ownSheet.setOpen(false)

  /**
   * Where the focus goes back to once the drawer, or a part that failed,
   * has closed: the Menu button, or the brand link, the header's first
   * control, once the Menu button has gone with the tablet form; in the page
   * frame, the dock's way back, which ends on the brand link too.
   */
  const back = (): HTMLElement | null => (dock ? dock.returnFocus() : (menuRef.current ?? brandRef.current))
  /**
   * The same for the drawer, but for one that goes with this header while
   * it is still open, as the window crosses 768 pixels; the provider is
   * asked whether the sheet is open now, as the app bar asks it.
   */
  const backFromSheet = (): HTMLElement | null => (dock?.isSheetOpen() ? null : back())
  /**
   * The same for the donation dialog, closed or failed: the control that
   * asked for it while it is still in the page, the About menu's button for
   * its Donate row or Menu for the drawer's; else, in the desktop form, the
   * About menu's button drawn now, as when the window has crossed 1024
   * pixels and come back, or widened from the tablet's drawer, with the
   * dialog open; else, as when the window narrows into the tablet form with
   * the dialog open and About goes with the desktop form, where back() sends
   * it, never the page's body.
   */
  const backFromDonation = (): HTMLElement | null =>
    donateFrom.current?.isConnected
      ? donateFrom.current
      : (navRef.current?.querySelector<HTMLElement>(':scope > div > button') ?? back())

  const section = sectionFor(location.pathname)
  const signedIn = !auth.loading && !!auth.user
  const [, account, slot] = headerUtilities({ signedIn, joinSlot: signedIn ? joinSlotOf(auth) : undefined })
  const donate = navEntry('donate')
  const joinEntry = !tablet && slot ? navEntry(slot) : null
  const logIn = navEntry('logIn')
  // Log in hands /login the page the person is on, its query and its hash
  // too, which src/pages/LoginPage.tsx returns them to once they are signed
  // in. On the sign-in pages it hands on the page that page was handed.
  const from = logInFrom(location)
  // The tablet form's two sections: Tournaments and Clubs, the first two,
  // which the phone's first two tabs reuse as well.
  const sections = tablet ? headerSections().slice(0, 2) : headerSections()

  function openDonate(from: HTMLElement | null) {
    donateFrom.current = from
    donation.show()
  }

  return (
    <header
      ref={headerRef}
      data-slot="site-header"
      data-form={form}
      data-ring-ground="navy"
      className="sticky top-0 z-50 h-16 bg-(--color-brand-navy) text-white shadow-md print:hidden"
    >
      <div ref={rowRef} data-slot="site-header-row" className={cn('mx-auto h-16 max-w-6xl items-center gap-4 px-6', tablet ? 'flex' : 'grid grid-cols-[1fr_auto_1fr]')}>
        <div data-slot="site-header-start" className="flex flex-none items-center gap-3 justify-self-start">
          <Link ref={brandRef} to="/" aria-label={HOME_NAME} data-slot="site-header-brand" className="flex flex-none items-center gap-3">
            <LcaMark title="" className="size-[30px]" />
            <span ref={wordsRef} data-slot="site-header-name" hidden={level === 1} className="leading-tight">
              <span className="block text-base font-bold">Louisiana Chess</span>{' '}
              <span className="block text-[10px] font-semibold uppercase tracking-[0.18em]">Association</span>
            </span>
          </Link>
          {searchOn() && <SearchTrigger form="field" />}
        </div>

        <nav ref={navRef} aria-label="Main" data-slot="site-header-sections" className="flex flex-none items-center">
          {sections.map((id) => {
            const current = section === id
            if (id === 'about') {
              return <AboutMenu key={id} current={current} buttonClassName={sectionClass(current)} onDonate={openDonate} />
            }
            const entry = navEntry(id)
            if (entry.href === null) return null
            return (
              <Link key={id} to={entry.href} aria-current={current ? 'page' : undefined} className={sectionClass(current)}>
                {entry.label}
              </Link>
            )
          })}
        </nav>

        <div className={cn('flex flex-none items-center gap-1', tablet ? 'ml-auto' : 'justify-self-end')}>
          <div ref={accountRef} data-slot="site-header-account" className="flex items-center gap-2">
            {account === 'myLca' ? (
              tablet ? <MyLcaMenu buttonClassName={UTILITY} /> : <MyLcaAccount linkClassName={UTILITY} />
            ) : (
              logIn.href !== null && (
                <Link to={logIn.href} state={{ from }} className={UTILITY}>
                  {logIn.label}
                </Link>
              )
            )}
            {joinEntry?.href && (
              <Button asChild variant="gold" size="lg" className="min-h-11 px-3.5">
                <Link to={joinEntry.href}>{joinEntry.label}</Link>
              </Button>
            )}
            {tablet && (
              <button
                ref={menuRef}
                type="button"
                data-slot="menu-button"
                aria-haspopup="dialog"
                aria-expanded={sheet.open}
                aria-controls={sheet.open ? sheetId : undefined}
                onClick={(event) => (dock ? dock.openSheet(event.currentTarget) : ownSheet.show())}
                className={MENU_BUTTON}
              >
                <MenuIcon aria-hidden="true" className="size-5" />
                {navLabel('menu')}
              </button>
            )}
          </div>
        </div>
      </div>
      {sheet.drawn && (
        <OnDemand
          notice="The menu could not be loaded. Reload the page to try again."
          onFailed={() => sheet.setOpen(false)}
          returnFocus={back}
          tries={sheet.tries}
        >
          <MobileMenu
            open={sheet.open}
            onOpenChange={sheet.setOpen}
            shape="drawer"
            id={sheetId}
            returnFocus={backFromSheet}
            onDonate={() => openDonate(menuRef.current)}
          />
        </OnDemand>
      )}
      {donate.href === null && donation.drawn && (
        // The control that asked for the dialog, the About menu's button for
        // its Donate row or Menu for the drawer's Donate, while it is still
        // in the page; else the About menu's button the desktop form draws
        // now, or where back() sends the focus.
        <OnDemand
          notice="The donation form could not be loaded. Reload the page to try again."
          onFailed={() => donation.setOpen(false)}
          returnFocus={backFromDonation}
          tries={donation.tries}
        >
          <DonateDialog open={donation.open} onOpenChange={donation.setOpen} returnFocus={backFromDonation} />
        </OnDemand>
      )}
    </header>
  )
}
