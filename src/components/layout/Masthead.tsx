// src/components/layout/Masthead.tsx
//
// The home page's tucked masthead (build spec 5.1, behind mastheadTucked):
// the A2 masthead with no strip above it. The old strip's date, since-1915
// note, affiliate line, Donate and Log in are gone from here; Search, Log in
// and Donate sit on the logo line, and the ruled line of links is the page's
// way in. It is drawn in three layouts, chosen from the spec's breakpoints
// (src/hooks/useMastheadForm.ts):
//
// - desktop, 901 pixels and up, 132 pixels high: Search at the left, the
//   58 pixel logo and the name in Fraunces at the centre, Log in and an
//   outlined Donate at the right; under them the ruled line, a 3 pixel
//   double rule above and a 1 pixel rule below, with the sections and the
//   gold Join;
// - tablet, 601 to 900, 127 pixels high: the same with a 54 pixel logo, a
//   smaller name, 13 pixel links and no Donate;
// - phone, up to 600, 82 pixels high: a magnifier at the left, the 38 pixel
//   logo and the two-line name at the centre, Join at the right, and a 3
//   pixel double rule. Log in is the tab bar's, and Donate the Menu sheet's.
//
// Signed in, Log in becomes My LCA and opens the My LCA menu, as it does in
// the condensed bar. Join follows the condensed bar's rule: Join for a
// visitor signed out or with no membership, Renew once a membership has
// ended, nothing for an active member.
//
// Every link comes from src/lib/nav.ts by id (mastheadParts.ts). The masthead
// folds into the condensed bar once it has left the screen, which the page's
// header (HomeHeader in Navbar.tsx) decides; while it is folded `folded` is
// true, the masthead is inert (nothing in it can take the focus or be read
// twice) and Ctrl K belongs to the bar that took its place.
//
// Its colours are the spec's Heritage tokens (src/styles/homeHeritage.css),
// a scope of its own marked with data-home-heritage, so no other page changes.
// The brand link keeps the chrome's name for the home page's link, with the
// leading "The" the masthead writes, and the page's one h1 stays in the top
// section: the masthead's name is a link, not a heading.
import { lazy, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { LcaLogo } from '@/components/LcaLogo'
import { MyLcaMenu } from '@/components/layout/MyLcaMenu'
import { useDock } from '@/components/layout/dockParts'
import { OnDemand } from '@/components/layout/OnDemand'
import { SearchTrigger } from '@/components/layout/SearchTrigger'
import { joinSlotOf, logInFrom, useOnDemandPart } from '@/components/layout/headerParts'
import { joinLink, ruledLinks } from '@/components/layout/mastheadParts'
import { useAuth } from '@/contexts/auth-context'
import { useMastheadForm, type MastheadForm } from '@/hooks/useMastheadForm'
import { useTabletScreen } from '@/hooks/useWideScreen'
import { headerUtilities, navEntry, searchOn } from '@/lib/nav'
import { cn } from '@/lib/utils'

/** The donation dialog, fetched the first time Donate is pressed. */
const DonateDialog = lazy(() => import('@/components/DonateButton').then((m) => ({ default: m.DonateDialog })))

/** The Menu sheet, fetched the first time the phone's Menu tab asks for it. */
const MobileMenu = lazy(() => import('@/components/layout/MobileMenu').then((m) => ({ default: m.MobileMenu })))

/** The brand link's name: the name as the masthead writes it, with the word home. */
export const MASTHEAD_HOME_NAME = 'The Louisiana Chess Association, home'

/** The links' focus ring is the look's own on a light ground: data-ring-ground="light" on the header. */
const LINK = 'underline-offset-4 hover:underline focus-visible:underline'

/**
 * The ruled line's links are 17 or 18 pixels high and some are under 44 wide, so each one's hit area is drawn out by an
 * empty ::after: 14 pixels above, 13 below (the nav's padding, 12 below the links, and the gap above the line leave
 * room, so nothing beside it is covered) and 4 pixels at each side. Join, a short word, is drawn out 9 at each side.
 */
const HIT = "relative after:absolute after:-inset-x-1 after:-top-[14px] after:-bottom-[13px] after:content-['']"

/** Log in and My LCA: Geist 500 14px, at least 44 pixels each way. */
const UTILITY = cn('inline-flex min-h-11 min-w-11 items-center whitespace-nowrap rounded-md px-1 text-sm font-medium', LINK)

/** Donate's outline button: a 1px ink border, 6px by 12px, 6px corners. */
const DONATE =
  'inline-flex min-h-11 items-center whitespace-nowrap rounded-md border-[1px] border-(--hh-ink) px-3 text-sm font-medium hover:bg-(--hh-bg2) focus-visible:bg-(--hh-bg2)'

export interface MastheadProps {
  /** True once the masthead has left the screen and the condensed bar has taken its place. */
  folded?: boolean
  /** Forces a layout, for the tests; the window's width chooses otherwise. */
  form?: MastheadForm
}

export function Masthead({ folded = false, form: forced }: MastheadProps) {
  const measured = useMastheadForm()
  const form = forced ?? measured
  const auth = useAuth()
  const location = useLocation()
  const donation = useOnDemandPart()
  const donateRef = useRef<HTMLButtonElement>(null)
  /** Set while the donation dialog was asked for by the Menu sheet's Donate, whose focus goes back to the dock's way back. */
  const donateFromSheet = useRef(false)
  const dock = useDock()
  const drawer = useTabletScreen()
  const signedIn = !auth.loading && !!auth.user
  const [, , slot] = headerUtilities({ signedIn, joinSlot: signedIn ? joinSlotOf(auth) : undefined })
  const join = joinLink(slot)
  const links = ruledLinks()
  const logIn = navEntry('logIn')
  const donate = navEntry('donate')
  const from = logInFrom(location)
  const phone = form === 'phone'
  const tablet = form === 'tablet'
  const search = searchOn()

  /** Where the focus goes back to when the sheet, or the dialog the sheet's Donate asked for, closes: the control that opened the sheet (the Menu tab), by the dock's way back. */
  const back = (): HTMLElement | null => (dock ? dock.returnFocus() : null)
  const backFromSheet = (): HTMLElement | null => (dock?.isSheetOpen() ? null : back())
  const backFromDonation = (): HTMLElement | null => (donateFromSheet.current ? back() : donateRef.current)

  const brand = (
    <Link
      to="/"
      aria-label={MASTHEAD_HOME_NAME}
      data-slot="masthead-brand"
      className={cn('flex flex-none items-center rounded-md', phone ? "relative gap-[9px] after:absolute after:inset-x-0 after:-inset-y-[3px] after:content-['']" : tablet ? 'gap-3' : 'gap-[14px]')}
    >
      <LcaLogo width={phone ? 38 : tablet ? 54 : 58} height={phone ? 38 : tablet ? 54 : 58} alt="" sized />
      {phone ? (
        <span className="hh-head text-[19px] leading-[1.08] tracking-[-0.01em]">
          <span className="block">The Louisiana</span>
          <span className="block">Chess Association</span>
        </span>
      ) : (
        <span
          data-slot="masthead-name"
          className={cn('hh-head leading-none tracking-[-0.02em]', // The name takes what the search and the log in leave it, so a narrow window makes it smaller and never breaks a line.
            tablet ? 'whitespace-nowrap text-[clamp(21px,calc((100vw-258px)/15.5),32px)]' : 'whitespace-nowrap text-[clamp(26px,calc((100vw-464px)/15.5),40px)]')}
        >
          The Louisiana Chess Association
        </span>
      )}
    </Link>
  )

  return (
    <header
      data-slot="masthead"
      data-form={form}
      data-home-heritage=""
      data-ring-ground="light"
      inert={folded}
      className={cn('print:hidden', phone ? 'px-4 pt-[10px] pb-3' : tablet ? 'px-7 pt-4' : 'px-10 pt-4')}
    >
      <div className="mx-auto max-w-[1120px]">
        {phone ? (
          <>
            <div className="flex min-h-[48px] items-center justify-between">
              <div className="flex min-w-11 justify-start">
                {search && <SearchTrigger form="masthead-icon" shortcut={!folded} className="text-(--hh-mute)" />}
              </div>
              {brand}
              <div className="flex min-w-11 justify-end">
                {join?.href && (
                  <Link to={join.href} className={cn('inline-flex min-h-11 min-w-11 items-center justify-end text-[13px] font-semibold text-(--hh-acct)', LINK)}>
                    {join.label}
                  </Link>
                )}
              </div>
            </div>
            <div aria-hidden="true" data-slot="masthead-rule" className="mt-[9px] border-t-[3px] border-(--hh-ink) [border-top-style:double]" />
          </>
        ) : (
          <>
            <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 pb-[14px] min-[1200px]:grid-cols-[1fr_auto_1fr] [&>[data-slot=masthead-brand]]:justify-self-center">
              <div className="flex justify-start">
                {search && <SearchTrigger form={tablet ? 'masthead-icon' : 'masthead'} shortcut={!folded} className="text-(--hh-mute) hover:text-(--hh-ink)" />}
              </div>
              {brand}
              <div className="flex items-center justify-end gap-[14px]">
                {signedIn ? (
                  <MyLcaMenu buttonClassName={UTILITY} />
                ) : (
                  logIn.href !== null && (
                    <Link to={logIn.href} state={{ from }} className={UTILITY}>
                      {logIn.label}
                    </Link>
                  )
                )}
                {!tablet &&
                  (donate.href === null ? (
                    <button
                      ref={donateRef}
                      type="button"
                      onClick={() => {
                        donateFromSheet.current = false
                        donation.show()
                      }}
                      className={DONATE}
                    >
                      {donate.label}
                    </button>
                  ) : (
                    <Link to={donate.href} className={DONATE}>
                      {donate.label}
                    </Link>
                  ))}
              </div>
            </div>
            <nav
              aria-label="Main"
              data-slot="masthead-sections"
              className={cn(
                'flex items-center justify-center border-t-[3px] border-b-[1px] border-(--hh-ink) [border-top-style:double] [border-bottom-style:solid] pt-[10px] pb-3 font-medium',
                tablet ? 'gap-4 text-[13px] leading-[17px]' : 'gap-[26px] text-sm leading-[18px]',
              )}
            >
              {links.map((link) => (
                <Link key={link.id} to={link.href} className={cn('whitespace-nowrap', HIT, LINK)}>
                  {link.label}
                </Link>
              ))}
              {join?.href && (
                <Link to={join.href} className={cn('whitespace-nowrap font-bold text-(--hh-acct)', HIT, 'after:-inset-x-[9px]', LINK)}>
                  {join.label}
                </Link>
              )}
            </nav>
          </>
        )}
      </div>
      {dock && !folded && dock.sheet.drawn && (
        // The Menu tab of the phone's tab bar opens the dock's one sheet, which the bar on screen draws: the masthead
        // while it is on screen (the condensed bar draws it once the masthead has folded).
        <OnDemand
          notice="The menu could not be loaded. Reload the page to try again."
          onFailed={() => dock.sheet.setOpen(false)}
          returnFocus={back}
          tries={dock.sheet.tries}
        >
          <MobileMenu
            open={dock.sheet.open}
            onOpenChange={dock.sheet.setOpen}
            shape={drawer ? 'drawer' : 'full'}
            id={dock.sheetId}
            returnFocus={backFromSheet}
            onDonate={() => {
              donateFromSheet.current = true
              donation.show()
            }}
          />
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
