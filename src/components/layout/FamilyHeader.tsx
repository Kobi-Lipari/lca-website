// src/components/layout/FamilyHeader.tsx
//
// The navy family's header (navyFamily, option 1B of the header and footer
// options), which src/components/layout/Navbar.tsx draws in the place of the
// chrome's own header while the switch is on, with newNav and newLook. One
// header in two sizes, never a different component:
//
// - the bar, on every page: one navy bar with the cream rook, the
//   association's name in Fraunces and the same sections in the same order
//   everywhere (Tournaments, Clubs, Scholastic, News, Champions, Membership,
//   About), then Search, Log in (or My LCA) and the join slot, Join or Renew,
//   in gold. The tablet's bar keeps the first two sections and adds the
//   bordered Menu button; the phone's bar is Search, the lockup in the middle
//   and the join slot, with Menu where the phone's tab bar does not hold it;
// - the tall size, on the home page: the same navy, a bigger lockup in the
//   middle (the rook at the left of the name on one line, never over it) with Search on its left and Log in and Join on its right, and every
//   section on a line of its own under a thin rule. Once it has left the top
//   of the window the bar is fixed in its place (FamilyNavbar, below), as the
//   tucked masthead folds today.
//
// Every address and label is the navigation model's (src/lib/nav.ts and
// mastheadParts.ts), so a link that moves with a switch moves here too. About
// is the About menu (AboutMenu.tsx), named About here, so Donate and the
// governance pages stay where decision 68 put them. The logo plate beside page
// titles (decision 127) is not this header's and is not touched. The rook
// is LcaMark, as D1 has it in the header; the footer keeps the full-colour
// logo (ColophonFooter.tsx).
import { lazy, useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Menu as MenuIcon } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { LcaMark } from '@/components/LcaMark'
import { AboutMenu } from '@/components/layout/AboutMenu'
import { MyLcaAccount, MyLcaMenu } from '@/components/layout/MyLcaMenu'
import { OnDemand } from '@/components/layout/OnDemand'
import { SearchTrigger } from '@/components/layout/SearchTrigger'
import { useDock } from '@/components/layout/dockParts'
import { HOME_NAME, MENU_BUTTON, joinSlotOf, logInFrom, useClosedOnPageChange, useHeaderHeight, useOnDemandPart } from '@/components/layout/headerParts'
import { ruledLinks, type PlacedLink } from '@/components/layout/mastheadParts'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/auth-context'
import { useReflowFallback, useTabletScreen, useWideScreen } from '@/hooks/useWideScreen'
import { BAR_CHAMPIONS_LABEL, headerUtilities, navEntry, navLabel, pathIsUnder, searchOn, sectionFor } from '@/lib/nav'
import { FEATURES } from '@/lib/features'
import { useSiteEventSetting } from '@/lib/siteSettings'
import { cn } from '@/lib/utils'

/** The donation dialog, fetched the first time Donate is pressed. */
const DonateDialog = lazy(() => import('@/components/DonateButton').then((m) => ({ default: m.DonateDialog })))

/** The Menu sheet, fetched the first time Menu is pressed. */
const MobileMenu = lazy(() => import('@/components/layout/MobileMenu').then((m) => ({ default: m.MobileMenu })))

/** The member's card over the page, fetched the first time My card is pressed. */
const MyCardDialog = lazy(() => import('@/components/layout/MyCardDialog').then((m) => ({ default: m.MyCardDialog })))

/** No bar, for the height of a header that does not stay at the top: nothing is written. */
const NO_BAR: RefObject<HTMLElement | null> = { current: null }

/** The association's name in Fraunces, white on the navy. */
/*
 * The phone bar's three parts, Search at the left, the lockup in the middle and Join at the right, share the width. The lockup is 206 pixels
 * wide on the home page's tall bar (the mark at 36, the name at 19) and Join is 86, so from 360 pixels down they no longer fit side by side:
 * at 320 the lockup, centered, ran 28 pixels under Search and under Join, and cut the name's last word. The middle column is a container, and
 * the mark and the name are sized by its width (cqw), never past their full size: with the room there is (176 pixels at 320 and 220 at 390)
 * the lockup fills about nine tenths of it, and with Menu beside Join, where no tab bar holds it, it shrinks with the room instead of running
 * under either. Below 375 the bar's padding and gaps and Join are a little smaller as well. The lockup's link fills the middle column and
 * spreads the mark and the name evenly in it: its own gap is the row's, so the space before the mark, after it and after the name match.
 */
const PHONE_BRAND_GAP = 'gap-1.5 min-[375px]:gap-2'
const PHONE_TALL_MARK = 'size-[clamp(20px,16cqw,36px)]'
const PHONE_BAR_MARK = 'size-[clamp(20px,16cqw,26px)]'
const PHONE_TALL_NAME = 'text-[clamp(11px,9cqw,19px)]'
const PHONE_BAR_NAME = 'text-[clamp(11px,9cqw,15.5px)]'
const PHONE_JOIN = 'h-11 px-2.5 text-[13px] min-[375px]:px-3 min-[375px]:text-sm'

const SERIF = 'font-[family-name:var(--font-fraunces,Georgia,serif)] font-semibold tracking-[-0.01em]'

/** The champions page's other addresses, so its link is current on each. */
const CHAMPIONS_ADDRESSES = ['/champions', '/state-champions', '/about/champions']

/**
 * A section of the row: 14 or 15 pixels at weight 500, at least 44 high. The
 * current one has a 2 pixel line in the gold for dark grounds at its foot,
 * hover a 1 pixel white one, both shadows inside the box, so nothing moves.
 * Forced colours draw no shadow, so there they are underlines.
 */
function sectionClass(current: boolean, size: 'bar' | 'tall'): string {
  return cn(
    'inline-flex min-h-11 items-center gap-1 whitespace-nowrap px-1.5 font-medium forced-colors:underline-offset-8',
    size === 'tall' ? 'text-[15px]' : 'text-sm',
    current
      ? 'shadow-[inset_0_-2px_0_var(--gold-on-dark)] forced-colors:underline forced-colors:decoration-2'
      : 'hover:shadow-[inset_0_-1px_0_currentColor] forced-colors:hover:underline',
  )
}

/** Log in and the My LCA button: 14 pixels at weight 500, 44 high, underlined on hover. */
const UTILITY = 'inline-flex min-h-11 items-center whitespace-nowrap px-2 text-sm font-medium underline-offset-4 hover:underline'

/** Which of the row's links is the page's: Champions on the champions pages, About elsewhere in its section, else the section's. */
function currentLink(pathname: string, links: readonly PlacedLink[]): PlacedLink['id'] | null {
  const champions = links.find((link) => link.id === 'stateChampions')
  // With headerNoChampions the bar has no Champions link, so the champions pages fall under About, their section.
  const onChampions = champions && [...CHAMPIONS_ADDRESSES, champions.href].some((address) => pathIsUnder(pathname, address))
  if (onChampions) return 'stateChampions'
  const section = sectionFor(pathname)
  return section && links.some((link) => link.id === section) ? section : null
}

/**
 * Whether the bar's name has room: measured in a ResizeObserver's callback
 * over the row and its parts, with the width the name had when last drawn
 * kept while it hides, so the answer depends on the room alone and never
 * flaps at its edge.
 */
function useNameFits(row: RefObject<HTMLDivElement | null>, words: RefObject<HTMLSpanElement | null>, enabled: boolean): boolean {
  const [fits, setFits] = useState(true)
  const kept = useRef(0)
  useLayoutEffect(() => {
    const el = row.current
    const name = words.current
    if (!enabled || !el || !name || typeof ResizeObserver === 'undefined') return
    const px = (value: string) => parseFloat(value) || 0
    const measure = () => {
      const nameWidth = name.getBoundingClientRect().width
      if (nameWidth > 0) kept.current = nameWidth
      const style = getComputedStyle(el)
      const room = el.clientWidth - px(style.paddingLeft) - px(style.paddingRight)
      const parts = [...el.children] as HTMLElement[]
      const used = parts.reduce((sum, part) => sum + part.getBoundingClientRect().width, 0) + px(style.columnGap) * Math.max(0, parts.length - 1)
      // The parts' widths as drawn, with the name put back at its kept width if it is hidden now.
      const natural = used + (nameWidth > 0 ? 0 : kept.current + 10)
      setFits(natural <= room + 0.5)
    }
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    for (const part of el.children) watch.observe(part)
    watch.observe(name)
    return () => watch.disconnect()
  }, [row, words, enabled])
  return fits
}

export interface FamilyHeaderProps {
  /** The bar, on every page (the default), or the tall size, the home page's. */
  size?: 'bar' | 'tall'
  /** The tall size has left the screen and the bar is fixed in its place: it is inert, and draws no sheet. */
  folded?: boolean
}

export function FamilyHeader({ size = 'bar', folded = false }: FamilyHeaderProps) {
  const auth = useAuth()
  const location = useLocation()
  const wide = useWideScreen()
  const tabletWidth = useTabletScreen()
  const reflow = useReflowFallback()
  const form = wide ? 'desktop' : tabletWidth ? 'tablet' : 'phone'
  const tall = size === 'tall'
  const headerRef = useRef<HTMLElement>(null)
  const rowRef = useRef<HTMLDivElement>(null)
  const wordsRef = useRef<HTMLSpanElement>(null)
  const menuRef = useRef<HTMLButtonElement>(null)
  const brandRef = useRef<HTMLAnchorElement>(null)
  /** The control the focus goes back to when the donation dialog closes. */
  const donateFrom = useRef<HTMLElement | null>(null)
  const dock = useDock()
  const ownSheetId = useId()
  const donation = useOnDemandPart()
  const ownSheet = useOnDemandPart()
  const [menuHeld, setMenuHeld] = useState(false)
  const card = useOnDemandPart()
  const cardRef = useRef<HTMLButtonElement>(null)
  /** The page the card was opened on, and the one drawn now: the focus goes back to My card only on the same page. */
  const cardOpenedOn = useRef('')
  const pageNow = useRef(location.pathname)
  const cardOn = useSiteEventSetting('eventDayCard', null)
  const sheet = dock?.sheet ?? ownSheet
  const sheetId = dock?.sheetId ?? ownSheetId

  // The bar stays at the top of the window and says how tall it is; the tall size scrolls with the page, as does the
  // phone's bar in the reflow fallback.
  useHeaderHeight(tall || (form === 'phone' && reflow) ? NO_BAR : headerRef)
  useClosedOnPageChange(ownSheet)
  useClosedOnPageChange(card)
  useLayoutEffect(() => {
    pageNow.current = location.pathname
  }, [location.pathname])
  const nameFits = useNameFits(rowRef, wordsRef, !tall && form !== 'phone')
  // The desktop form has no Menu button to come back to, so the window widening into it closes the header's own sheet.
  if (form === 'desktop' && ownSheet.open) ownSheet.setOpen(false)

  const back = (): HTMLElement | null => (dock ? dock.returnFocus() : (menuRef.current ?? brandRef.current))
  const backFromSheet = (): HTMLElement | null => (dock?.isSheetOpen() ? null : back())
  const backFromDonation = (): HTMLElement | null => (donateFrom.current?.isConnected ? donateFrom.current : back())

  const signedIn = !auth.loading && !!auth.user
  const [, account, slot] = headerUtilities({ signedIn, joinSlot: signedIn ? joinSlotOf(auth) : undefined })
  const join = slot ? navEntry(slot) : null
  const logIn = navEntry('logIn')
  const donate = navEntry('donate')
  const from = logInFrom(location)
  const search = searchOn()
  // headerNoChampions: the bar leaves the State champions link out; the footer, the Menu sheet and the About pages keep theirs.
  const links = ruledLinks().filter((link) => !(FEATURES.headerNoChampions && link.id === 'stateChampions'))
  const here = currentLink(location.pathname, links)
  const tabBar = dock?.tabBar ?? false
  // The Menu button: the tablet's bar, and the phone's where no tab bar holds the Menu tab (or while it holds the focus).
  const menuButton = !tall && (form === 'tablet' || (form === 'phone' && (!tabBar || menuHeld)))
  const rowLinks = form === 'tablet' && !tall ? links.slice(0, 2) : links

  function openDonate(opener: HTMLElement | null) {
    donateFrom.current = opener
    donation.show()
  }

  const brand = (
    <Link
      ref={brandRef}
      to="/"
      aria-label={HOME_NAME}
      data-slot="family-brand"
      className={cn('flex min-h-11 min-w-0 items-center', form === 'phone' ? cn('flex-1 justify-evenly', PHONE_BRAND_GAP) : cn('flex-none', tall ? 'gap-3.5' : 'gap-2.5'))}
    >
      {/* The rook takes the cream of the span around it, as LcaMark is never given a colour of its own. */}
      <span className={cn('flex flex-none text-lca-cream', form === 'phone' ? (tall ? PHONE_TALL_MARK : PHONE_BAR_MARK) : tall ? (form === 'tablet' ? 'size-9' : 'size-11') : 'size-[30px]')}>
        <LcaMark title="" className="size-full" />
      </span>
      {form === 'phone' ? (
        <span data-slot="family-name" className={cn(SERIF, 'flex flex-col leading-[1.08]', tall ? PHONE_TALL_NAME : PHONE_BAR_NAME)}>
          <span>The Louisiana</span> <span>Chess Association</span>
        </span>
      ) : tall ? (
        <span data-slot="family-name" className={cn(SERIF, 'leading-[1.1] [text-wrap:balance]', form === 'tablet' ? 'text-[22px]' : 'text-[32px]')}>
          The Louisiana Chess Association
        </span>
      ) : (
        <span ref={wordsRef} data-slot="family-name" hidden={!nameFits} className={cn(SERIF, 'whitespace-nowrap text-lg leading-tight')}>
          Louisiana Chess Association
        </span>
      )}
    </Link>
  )

  const sections = (
    <nav aria-label="Main" data-slot="family-sections" className={cn('flex flex-none items-center', tall ? 'flex-wrap justify-center gap-x-5' : 'gap-x-2')}>
      {rowLinks.map((link) => {
        const current = here === link.id
        if (link.id === 'about') {
          return <AboutMenu key={link.id} current={current} buttonClassName={sectionClass(current, size)} onDonate={openDonate} label={link.label} />
        }
        // In the condensed bar the champions link reads Champions, so the row fits; its name for a screen reader stays the page's.
        const short = !tall && link.id === 'stateChampions'
        return (
          <Link key={link.id} to={link.href} aria-current={current ? 'page' : undefined} aria-label={short ? link.label : undefined} className={sectionClass(current, size)}>
            {short ? BAR_CHAMPIONS_LABEL : link.label}
          </Link>
        )
      })}
    </nav>
  )

  const accountPart =
    account === 'myLca' ? (
      form === 'desktop' ? <MyLcaAccount linkClassName={UTILITY} /> : <MyLcaMenu buttonClassName={UTILITY} />
    ) : (
      logIn.href !== null && (
        <Link to={logIn.href} state={{ from }} className={UTILITY}>
          {logIn.label}
        </Link>
      )
    )

  const joinButton = join?.href ? (
    <Button asChild variant="gold" className={cn('font-semibold', form === 'phone' ? PHONE_JOIN : 'h-10 px-3.5 text-sm')}>
      <Link to={join.href}>{join.label}</Link>
    </Button>
  ) : null

  const menu = menuButton ? (
    <button
      ref={menuRef}
      type="button"
      data-slot="menu-button"
      aria-haspopup="dialog"
      aria-expanded={sheet.open}
      aria-controls={sheet.open ? sheetId : undefined}
      onClick={(event) => (dock ? dock.openSheet(event.currentTarget) : ownSheet.show())}
      onFocus={() => setMenuHeld(true)}
      onBlur={() => setMenuHeld(false)}
      className={MENU_BUTTON}
    >
      <MenuIcon aria-hidden="true" className="size-5" />
      {navLabel('menu')}
    </button>
  ) : null

  // The phone bar's right side, where neither Join, Renew nor Menu is drawn: a member gets My card, as does someone whose
  // account could not be read (the card says so and offers to try again). While the account is on its way, or with no card
  // to show, the room alone is held.
  const nothingRight = !joinButton && !menu
  const offerCard = nothingRight && signedIn && cardOn && (auth.member ? auth.member.membership_status === 'active' : !auth.memberLoading)
  const backFromCard = (): HTMLElement | null => (pageNow.current === cardOpenedOn.current ? cardRef.current : null)

  return (
    <header
      ref={headerRef}
      data-slot="family-header"
      data-size={size}
      data-form={form}
      data-ring-ground="navy"
      inert={folded}
      className={cn(
        'z-50 border-b border-white/15 bg-(--color-brand-navy) text-white print:hidden',
        !tall && (form === 'phone' && reflow ? 'static' : 'sticky top-0'),
        form === 'phone' && 'box-content pt-[env(safe-area-inset-top)]',
      )}
    >
      {form === 'phone' ? (
        <div data-slot="family-row" className={cn('grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1.5 px-2 min-[375px]:gap-2 min-[375px]:px-3', tall ? 'min-h-[78px]' : 'min-h-[60px]')}>
          <div className="flex min-w-11 justify-start">{search && <SearchTrigger form="link" />}</div>
          <div className="flex min-w-0 justify-center [container-type:inline-size]">{brand}</div>
          <div className="flex min-w-11 items-center justify-end gap-2">
            {joinButton}
            {menu}
            {/* My card, or nothing, takes Join's own width, so the mark and the name stand where they do signed out. */}
            {offerCard ? (
              <Button
                ref={cardRef}
                type="button"
                variant="gold"
                data-slot="my-card-button"
                aria-haspopup="dialog"
                aria-expanded={card.open}
                className={cn('font-semibold', PHONE_JOIN)}
                onClick={() => {
                  cardOpenedOn.current = location.pathname
                  card.show()
                }}
              >
                <span className="grid justify-items-center">
                  <span aria-hidden="true" className="invisible col-start-1 row-start-1">{navLabel('joinLca')}</span>
                  <span className="col-start-1 row-start-1">My card</span>
                </span>
              </Button>
            ) : nothingRight && (
              <span aria-hidden="true" data-slot="join-space" className={cn('invisible inline-flex items-center font-semibold', PHONE_JOIN)}>
                {navLabel('joinLca')}
              </span>
            )}
          </div>
        </div>
      ) : tall ? (
        <div className="mx-auto max-w-6xl px-8">
          <div data-slot="family-row" className="grid grid-cols-[minmax(max-content,1fr)_minmax(0,auto)_minmax(max-content,1fr)] items-center gap-6 py-3.5">
            <div className="flex justify-start">{search && <SearchTrigger form="masthead" shortcut={!folded} />}</div>
            <div className="flex min-w-0 justify-center">{brand}</div>
            <div className="flex items-center justify-end gap-2">
              {accountPart}
              {joinButton}
            </div>
          </div>
          <div className="border-t border-white/15 py-1.5">{sections}</div>
        </div>
      ) : (
        <div ref={rowRef} data-slot="family-row" className="mx-auto flex h-[66px] max-w-6xl items-center gap-4 px-6">
          {brand}
          {/* Never narrower than its links: the name measures the room from this width, so a row that is too full hides the name and never runs the links under Search. */}
          <div className="mx-auto flex flex-none items-center">{sections}</div>
          <div className="flex flex-none items-center gap-2">
            {search && <SearchTrigger form="masthead-icon" className="justify-center" />}
            {accountPart}
            {joinButton}
            {menu}
          </div>
        </div>
      )}
      {!folded && sheet.drawn && (
        <OnDemand notice="The menu could not be loaded. Reload the page to try again." onFailed={() => sheet.setOpen(false)} returnFocus={back} tries={sheet.tries}>
          <MobileMenu
            open={sheet.open}
            onOpenChange={sheet.setOpen}
            shape={form === 'phone' ? 'full' : 'drawer'}
            id={sheetId}
            returnFocus={backFromSheet}
            onDonate={() => openDonate(menuRef.current)}
          />
        </OnDemand>
      )}
      {card.drawn && (
        <OnDemand notice="Your card could not be loaded. Reload the page to try again." onFailed={() => card.setOpen(false)} returnFocus={backFromCard} tries={card.tries}>
          <MyCardDialog open={card.open} onOpenChange={card.setOpen} returnFocus={backFromCard} />
        </OnDemand>
      )}
      {donate.href === null && donation.drawn && (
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

/**
 * The navy family's header for the page: the tall size on the home page,
 * and, once it has left the top of the window, the bar fixed in its place, so
 * the page never moves under the reader; the bar on every other page. Where
 * the window is in the reflow fallback nothing folds, and where there is no
 * IntersectionObserver the tall size simply stays as it is.
 */
export function FamilyNavbar({ home }: { home: boolean }) {
  return home ? <FamilyHome /> : <FamilyHeader />
}

function FamilyHome() {
  const spot = useRef<HTMLDivElement>(null)
  const [gone, setGone] = useState(false)
  const reflow = useReflowFallback()
  useEffect(() => {
    const el = spot.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const watch = new IntersectionObserver((entries) => {
      const last = entries[entries.length - 1]
      if (last) setGone(!last.isIntersecting && last.boundingClientRect.bottom <= 0)
    })
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  const folded = gone && !reflow
  return (
    <>
      <div ref={spot} data-slot="family-spot">
        <FamilyHeader size="tall" folded={folded} />
      </div>
      {folded && (
        <div data-slot="folded-bar" className="fixed inset-x-0 top-0 z-50">
          <FamilyHeader />
        </div>
      )}
    </>
  )
}
