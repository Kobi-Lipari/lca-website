// src/components/layout/MobileMenu.tsx
//
// The Menu sheet of the new chrome (WS02): what the bordered Menu button of
// the tablet header and of the phone's app bar, and the phone's Menu tab,
// open. It is a modal dialog named Menu, on the site's dialog primitive, the
// one the donation dialog uses: src/components/ui/dialog.tsx gives its root,
// portal, scrim, title and close control as they are, and only the content
// comes from the primitive itself, since the wrapper's content is a centred
// box with a close button of its own. Its shape comes from the bar that
// opens it: the window from the app bar, from its top down to the phone's
// dock where one is drawn, so the tab bar stays in view with its Menu tab
// shown as the current tab (decision 118), and a drawer 400 pixels wide from
// the right from the tablet header, over a scrim that leaves the dock
// undimmed as well. Each keeps its words and controls inside a phone's safe
// area.
//
// The primitive keeps the focus inside the sheet while it is open, closes
// it on Esc and on a press outside it, hides the page behind it from
// assistive technology and keeps that page from scrolling. The sheet opens
// on its one close control, "Close menu", first in it, so a screen reader
// hears that a dialog named Menu opened and how to leave it; when it closes
// the focus goes back to the button that opened it. Following a row closes
// it, and so does a change of page, which the bar that holds it sees; a row
// that opens another page of the site leaves the focus to that page, whose
// heading takes it (src/components/RouteFocus.tsx), as on any new page. Its
// Donate hands the focus on to the bar's donation dialog, which takes it
// once it is drawn; until then, or when the dialog's code cannot be had,
// nothing holds the focus, so it goes back to that button as well.
//
// On a page with a section bar of its own in place of the tab bar (My LCA on
// a phone), the sheet opens with that page's own links first, in their
// groups (PageMenu in src/components/layout/dockParts.ts), then everything
// below, with Home and Search as the first rows of Explore, since the site's
// tab bar is not drawn there.
//
// What it holds is navSheet's from src/lib/nav.ts, every label from there,
// in its order, drawn as the tiles design of decision 118, inside
// ScrollPanel, so the sheet scrolls inside itself while the page stays still
// (decision D16):
//
// - a navy band with a gold rule at its foot: the LCA logo on its own white
//   ground beside the two-line name, and the one close control, an icon
//   button named "Close menu"; under them, for someone signed out, Join LCA
//   (the gold Button) and Log in, which hands /login the page; for someone
//   signed in, the account card: a round mark with the letters of the
//   member's name (never the name or the email in words), "Your account",
//   the membership status in words (src/components/layout/sheetParts.ts)
//   with Join LCA or Renew beside it by the member's status, and My LCA and
//   My registrations. In the drawer the band leaves out Log in or My LCA,
//   which the tablet header's row beside it already holds, so the one
//   button left spans the band;
// - for someone signed in with an entry still on for an event that has not
//   passed, Your next event: its name, its date with its weekday and its
//   town, a link to the event; nothing when there is none;
// - Explore: the six sections as tiles, two to a row, each an icon, a title
//   and a line. Tournaments and Clubs, whose sections have pages of their
//   own, open a second level inside the sheet, which swaps in with a
//   short slide (none with reduced motion): Back, the section's title and
//   line, and its rows, "All of" the section first, the row of the page
//   itself marked "You are here" and aria-current="page". The other four go
//   straight to their pages, About's to Governance (decision 125), whose
//   tabs reach the rest of the section. The tile of the
//   section the page is in carries aria-current, a filled chip and a firmer
//   border, never a ring, which is the focus's alone;
// - Your tools, for someone signed in who holds them: today's role rows and
//   the Admin row the person holds, as the My LCA menu has them;
// - More: Donate, Contact, Website help, LCA on Facebook and LCA on
//   Instagram while the instagram switch is on (each in a new tab, with the
//   external link icon in place of the arrow the label ends with), the
//   theme switch, the footer's Appearance control in its compact segmented
//   form, and for someone signed in Log out, its last row, which signs the
//   person out and goes to the home page, as the My LCA menu's does.
//
// The row of the page itself in a second level is the one place this file
// writes gold on a light ground, as test/unit/fixtures/goldAllowlist.ts
// lists it (WS02_GOLD): "You are here" at 13 pixels and weight 600 in
// #866a1e on the row's tint #fbfaf6, 4.91:1. Both are hex classes, as the
// fixture and the brief's AC21 write them, and the gold guard
// (test/unit/goldText.test.ts) finds the words beside their label, at their
// size and on their ground. In dark mode the row takes the look's raised
// navy and the words the sheet's ink, never gold on the dark row. The tiles'
// gold is the gold-ink token on a soft gold chip, never brand gold as words
// on a light ground. The sheet is a light surface, so
// data-ring-ground="light" gives its controls the look's own focus ring
// (src/index.css), and the band data-ring-ground="navy", the gold one; a row
// inside a card draws its ring just inside its edge (data-ring="inset").
import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject } from 'react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import {
  Briefcase,
  Calendar,
  Building2,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  ExternalLink,
  Handshake,
  Heart,
  Inbox,
  LayoutDashboard,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  Shield,
  SunMoon,
  User,
  X,
  Trophy,
  type LucideIcon,
} from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AppearanceControl } from '@/components/AppearanceControl'
import { LcaMark } from '@/components/LcaMark'
import { ScrollPanel } from '@/components/ScrollPanel'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogOverlay, DialogPortal, DialogTitle } from '@/components/ui/dialog'
import { FacebookIcon, InstagramIcon } from '@/components/ui/SocialIcons'
import { useDock, type PageMenu } from '@/components/layout/dockParts'
import { focusIsHeld, joinSlotOf, logInFrom, membershipOf, personOf } from '@/components/layout/headerParts'
import { NAV_ICONS } from '@/components/layout/navIcons'
import { initialsOf, nextEvent, type MembershipLine } from '@/components/layout/sheetParts'
import { SHEET_AFFILIATE_LINE, SHEET_BUTTONS } from '@/components/layout/mastheadParts'
import { useAuth } from '@/contexts/auth-context'
import { FEATURES } from '@/lib/features'
import { mayLeavePage } from '@/lib/leaveGuard'
import { myPlaceLinks } from '@/areas/admin/roles'
import {
  navEntry,
  navLabel,
  tileEntry,
  navSheet,
  pathIsUnder,
  rowAddresses,
  plainLabel,
  sheetRowLabel,
  type NavEntry,
  type NavId,
  type NavSheet,
  type SectionId,
  type SheetSection,
} from '@/lib/nav'
import { cn } from '@/lib/utils'

const SheetContent = DialogPrimitive.Content

export interface MobileMenuProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The window down to the phone's dock, from the phone's app bar, or a drawer 400 pixels wide from the right, from the tablet header. */
  shape: 'full' | 'drawer'
  /** The sheet's id, which the Menu button's aria-controls names while it is open. */
  id: string
  /** The button that opened the sheet, which the focus goes back to as it closes. */
  returnFocus: () => HTMLElement | null
  /** Asks the bar for its donation dialog, the sheet's Donate while Donate has no page of its own. */
  onDonate: () => void
}

/**
 * The sheet's two shapes, each a column the sheet scrolls inside. The full
 * sheet runs from the window's top to the top of the phone's dock, the
 * dock's height, --bottom-chrome-h, which is unset where no dock is drawn,
 * so the sheet is then the whole window; its band reaches the window's top
 * edge and keeps its words below a phone's status bar. The drawer is the
 * window's height, against its right edge.
 */
const SHAPES = {
  full: 'inset-x-0 top-0 bottom-[var(--bottom-chrome-h,0px)]',
  drawer:
    'inset-y-0 right-0 w-[400px] max-w-full border-l border-hairline shadow-xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:slide-in-from-right data-[state=closed]:slide-out-to-right',
} as const

/** A store's subscription for where there is no dock: nothing ever changes. */
const NO_STORE = () => () => {}

/** What a row does when it is followed: the sheet closes, and a page of the site it opens takes the focus. */
type Follow = (event: ReactMouseEvent<HTMLElement>) => void

/** The close control's name: what it does and what it closes. */
const CLOSE_NAME = 'Close menu'

/** The sheet's side gutters: 16 pixels, or a phone's safe area where that is wider. */
const GUTTER = 'pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))]'

/** A group's small heading on the sheet's ground: Explore, Your tools, More. */
const GROUP_HEADING = 'px-1 pb-2 text-[11.5px] font-semibold uppercase tracking-[0.1em] text-ink-muted'

/** A card of rows on the sheet's ground: white in the light look, the look's slate in dark mode, one hairline between rows. */
const CARD = 'overflow-hidden rounded-[14px] border border-hairline bg-surface shadow-xs divide-y divide-hairline'

/** A row of a card: 48 pixels high, 15 pixels at weight 500, its ring drawn inside it. */
const ROW = 'flex min-h-12 w-full items-center gap-3 px-3.5 py-1.5 text-left text-[15px] font-medium hover:bg-surface-2'

/** A row's icon chip: a 32 pixel rounded square on the sheet's ground. */
const ROW_CHIP = 'flex size-8 flex-none items-center justify-center rounded-lg bg-surface-2 text-ink'

/** The band's buttons: 46 pixels high, side by side. */
const BAND_BUTTON = 'h-[46px] min-w-0 rounded-[10px] px-2 text-[15px] font-semibold max-[359px]:px-1'

/** A band button outlined in white on the navy. */
const OUTLINED_ON_NAVY = 'inline-flex items-center justify-center gap-2 border-[1.5px] border-white/70 text-white hover:border-white'

/** The icon of each role row and of each More row that has one. */
const ROW_ICONS: Partial<Record<NavId, LucideIcon>> = {
  results: Trophy,
  donate: Heart,
  contact: Mail,
  websiteHelp: CircleHelp,
  becomeSponsor: Handshake,
  workspace: Briefcase,
  boardInbox: Inbox,
  myRegionClubs: MapPin,
  admin: Shield,
  adminViewOnly: Shield,
}
/** The link of the page itself among a level's rows: the one whose address the path is at or under, the longest when several are. */
function currentLink(pathname: string, entries: readonly NavEntry[]): NavEntry | null {
  let best: { entry: NavEntry; length: number } | null = null
  for (const entry of entries) {
    if (entry.href === null || entry.leavesSite) continue
    for (const address of rowAddresses(entry.id)) {
      if (pathIsUnder(pathname, address) && (!best || address.length > best.length)) best = { entry, length: address.length }
    }
  }
  return best?.entry ?? null
}

/**
 * A tile's or a level's icon chip: a 40 pixel rounded square of soft gold
 * holding the section's line icon in the gold-ink token. Each is drawn in
 * place, beside the section's words in the same tree, so the gold is never
 * the only sign of what it marks (test/unit/gold-icons-words.test.ts).
 */
const CHIP = 'flex size-10 flex-none items-center justify-center rounded-[10px] bg-lca-gold/15'

/** A row of a card, its icon chip and its words, with something at its end. */
function RowInside({ icon, children, end }: { icon?: ReactNode; children: ReactNode; end?: ReactNode }) {
  return (
    <>
      {icon && (
        <span aria-hidden="true" className={ROW_CHIP}>
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{children}</span>
      {end}
    </>
  )
}

/** One of the band's two buttons: Join LCA in gold, the others outlined in white, each with its icon. */
function BandButton({ id, from, onFollow }: { id: NavId; from: string | undefined; onFollow: Follow }) {
  const entry = navEntry(id)
  if (entry.href === null) return null
  if (id === 'joinLca') {
    return (
      <Button asChild variant="gold" className={BAND_BUTTON}>
        <Link to={entry.href} onClick={onFollow}>
          {entry.label}
        </Link>
      </Button>
    )
  }
  const Icon = id === 'logIn' ? LogIn : id === 'myRegistrations' ? Calendar : LayoutDashboard
  return (
    <Link
      to={entry.href}
      state={id === 'logIn' ? { from } : undefined}
      onClick={onFollow}
      className={cn(BAND_BUTTON, OUTLINED_ON_NAVY, id !== 'logIn' && 'border-white/45 text-[14.5px] max-[359px]:text-[13.5px]')}
    >
      {/* Below 360 pixels the two account buttons give their icons' room to their words. */}
      <Icon aria-hidden="true" className={cn('size-[18px] flex-none', id !== 'logIn' && 'max-[359px]:hidden')} />
      <span className="min-w-0 text-center leading-tight">{entry.label}</span>
    </Link>
  )
}

interface AccountCardProps {
  sheet: NavSheet
  membership: MembershipLine | null
  initials: string | null
  from: string | undefined
  onFollow: Follow
}

/**
 * The band's account card for someone signed in: the round mark with the
 * letters of the member's name, "Your account", the membership status in
 * words with Join LCA or Renew under it by the member's status, then My LCA
 * and My registrations side by side.
 */
function AccountCard({ sheet, membership, initials, from, onFollow }: AccountCardProps) {
  return (
    <div data-slot="menu-sheet-account" className="rounded-[14px] border border-white/20 p-3 max-[359px]:px-2.5">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" data-slot="menu-sheet-avatar" className="flex size-11 flex-none items-center justify-center rounded-full bg-lca-gold text-[15px] font-bold tracking-wide text-(--color-brand-navy)">
          {initials ?? <User className="size-5" />}
        </span>
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5 pt-0.5">
          <p className="text-[15px] leading-tight font-semibold">Your account</p>
          <div className="flex max-w-full flex-wrap items-center gap-x-3">
            {membership && (
              <p
                data-slot="menu-sheet-membership"
                data-state={membership.state}
                className="inline-flex max-w-full items-start gap-1.5 rounded-lg border border-white/25 px-2 py-1 text-[12.5px] leading-snug font-medium text-white"
              >
                <span aria-hidden="true" className={cn('mt-[5px] size-2 flex-none rounded-full', membership.state === 'active' ? 'bg-lca-gold' : 'border border-white/80')} />
                {/* Two even lines where the words need two, never a year left alone on the second. */}
                <span className="text-balance">{membership.words}</span>
              </p>
            )}
            {sheet.join.map((id) => {
              const entry = navEntry(id)
              if (entry.href === null) return null
              return (
                <Link
                  key={id}
                  to={entry.href}
                  data-slot="menu-sheet-join"
                  onClick={onFollow}
                  className="inline-flex min-h-11 items-center text-[14px] font-semibold text-lca-gold underline underline-offset-4 hover:text-white"
                >
                  {entry.label}
                </Link>
              )
            })}
          </div>
        </div>
      </div>
      <div className={cn('mt-3 grid gap-2', sheet.utilities.length > 1 && 'grid-cols-2')}>
        {sheet.utilities.map((id) => (
          <BandButton key={id} id={id} from={from} onFollow={onFollow} />
        ))}
      </div>
    </div>
  )
}

interface TileProps {
  section: SheetSection
  pathname: string
  /** Opens the tile's second level. */
  onOpen: (section: SectionId) => void
  onFollow: Follow
  /** Keeps the button of a tile that opens a level, for the focus to come back to from Back. */
  tileRef: (section: SectionId, el: HTMLButtonElement | null) => void
}

/**
 * A section as the navy family (navyFamily) lists it: a row of one card in
 * place of a tile, its title and a chevron, opening its second level where it
 * has one and its page otherwise, as the tile does. The row of the section the
 * page is in is drawn on the card's second ground, in bold, and says it is
 * current to a screen reader as the tile does.
 */
function SectionRow({ section, pathname, onOpen, onFollow, tileRef }: TileProps) {
  const page = tileEntry(section.section)
  const opens = section.rows.length > 0
  const marked = section.current && !opens && section.section !== 'about' ? currentLink(pathname, [page]) : null
  const look = cn(ROW, 'justify-between', section.current && 'bg-surface-2 font-semibold')
  const inside = (
    <>
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{section.title}</span>
      <ChevronRight aria-hidden="true" className="size-4 flex-none text-ink-muted" />
    </>
  )
  if (opens) {
    return (
      <li>
        <button
          type="button"
          ref={(el) => tileRef(section.section, el)}
          data-slot="menu-sheet-row"
          data-section={section.section}
          data-ring="inset"
          aria-current={section.current ? 'true' : undefined}
          onClick={() => onOpen(section.section)}
          className={look}
        >
          {inside}
        </button>
      </li>
    )
  }
  if (page.href === null) return null
  return (
    <li>
      <Link
        to={page.href}
        data-slot="menu-sheet-row"
        data-section={section.section}
        data-ring="inset"
        aria-current={section.current ? (marked ? 'page' : 'true') : undefined}
        onClick={onFollow}
        className={look}
      >
        {inside}
      </Link>
    </li>
  )
}

/**
 * The Champions row, after News, as the bar's row of sections has it. The navy family's bar words it Champions, and the
 * sheet with it; with the family off, where the bar and the footer say State Champions, so does the sheet, as every
 * link to one page keeps the one label nav.ts gives it.
 */
function ChampionsRow({ pathname, onFollow }: { pathname: string; onFollow: Follow }) {
  return <PlainRow id="stateChampions" section="champions" pathname={pathname} onFollow={onFollow} />
}

/** A page as one row of the sections' card, with no second level. */
function PlainRow({ id, section, pathname, onFollow }: { id: NavId; section: string; pathname: string; onFollow: Follow }) {
  const entry = navEntry(id)
  if (entry.href === null) return null
  const current = pathIsUnder(pathname, entry.href)
  return (
    <li>
      <Link
        to={entry.href}
        data-slot="menu-sheet-row"
        data-section={section}
        data-ring="inset"
        aria-current={current ? 'page' : undefined}
        onClick={onFollow}
        className={cn(ROW, 'justify-between', current && 'bg-surface-2 font-semibold')}
      >
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{entry.label}</span>
        <ChevronRight aria-hidden="true" className="size-4 flex-none text-ink-muted" />
      </Link>
    </li>
  )
}

/** A page's own links, in their groups, the open one marked and each count shown at the row's end. */
function PageGroups({ page, idBase, onPick }: { page: PageMenu; idBase: string; onPick: Follow }) {
  return (
    <div data-slot="menu-sheet-page" className={cn('flex flex-col gap-4 py-5', GUTTER)}>
      {page.groups.map((group) => (
        <section key={group.id} aria-labelledby={`${idBase}-page-${group.id}`}>
          <h3 id={`${idBase}-page-${group.id}`} className={GROUP_HEADING}>
            {group.label}
          </h3>
          <ul aria-labelledby={`${idBase}-page-${group.id}`} data-group={group.id} className={CARD}>
            {group.items.map((item) => (
              <li key={item.id}>
                <Link
                  to={item.to}
                  data-ring="inset"
                  aria-current={item.current ? 'page' : undefined}
                  aria-label={item.name}
                  onClick={onPick}
                  className={cn(ROW, item.current && 'border-l-4 border-l-lca-gold bg-surface-2 font-bold')}
                >
                  <RowInside
                    icon={item.icon && <item.icon className="size-[18px]" strokeWidth={1.75} />}
                    end={
                      item.count !== null && (
                        <span aria-hidden="true" className="inline-flex min-w-6 flex-none items-center justify-center rounded-full bg-brand-navy px-2 py-0.5 text-xs font-bold text-white">
                          {item.count.toLocaleString('en-US')}
                        </span>
                      )
                    }
                  >
                    {item.label}
                  </RowInside>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** The icon of a role row or a More row, for the row's chip: LCA on Facebook in Facebook's own mark and blue. */
function RowIcon({ id }: { id: NavId }) {
  if (id === 'facebook') return <FacebookIcon className="size-[18px] text-facebook-link" />
  if (id === 'instagram') return <InstagramIcon className="size-[18px]" />
  const Icon = ROW_ICONS[id]
  return Icon ? <Icon className="size-[18px]" strokeWidth={1.75} /> : null
}

/**
 * A row of a card by its entry: Donate, which hands the bar its donation
 * dialog while it has no page of its own; a page of the site; or a page
 * that leaves it, in a new tab, with the external link icon at its end.
 */
function EntryRow({ id, onFollow, onDonate }: { id: NavId; onFollow: Follow; onDonate: () => void }) {
  const entry = navEntry(id)
  const icon = <RowIcon id={id} />
  if (entry.href === null) {
    if (entry.does !== 'donate-dialog') return null
    return (
      <li>
        <button type="button" data-ring="inset" onClick={onDonate} className={ROW}>
          <RowInside icon={icon}>{entry.label}</RowInside>
        </button>
      </li>
    )
  }
  if (entry.leavesSite) {
    return (
      <li>
        <a href={entry.href} target={entry.newTab ? '_blank' : undefined} rel="noopener noreferrer" data-ring="inset" onClick={onFollow} className={ROW}>
          <RowInside icon={icon} end={entry.newTab && <ExternalLink aria-hidden="true" className="size-4 flex-none text-ink-muted" />}>
            {plainLabel(id)}
            {entry.newTab && ' '}
            {entry.newTab && <span className="sr-only">(opens in a new tab)</span>}
          </RowInside>
        </a>
      </li>
    )
  }
  return (
    <li>
      <Link to={entry.href} data-ring="inset" onClick={onFollow} className={ROW}>
        <RowInside icon={icon} end={<ChevronRight aria-hidden="true" className="size-4 flex-none text-ink-muted" />}>
          {entry.label}
        </RowInside>
      </Link>
    </li>
  )
}

export function MobileMenu({ open, onOpenChange, shape, id, returnFocus, onDonate }: MobileMenuProps) {
  const auth = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const closeRef = useRef<HTMLButtonElement>(null)
  const backRef = useRef<HTMLButtonElement>(null)
  const topRef = useRef<HTMLDivElement>(null)
  /** Each tile that opens a level, for the focus to come back to from Back. */
  const tiles = useRef(new Map<SectionId, HTMLButtonElement>())
  /** Set when the level changes, so the focus moves once the new level is drawn; never on opening. */
  const focusTo = useRef<'back' | SectionId | null>(null)
  /** Set when the sheet closes for the bar's donation dialog, which takes the focus once it is drawn. */
  const handedOn = useRef(false)
  /** Set when a followed row opens another page of the site, whose heading takes the focus. */
  const toNewPage = useRef(false)
  const ids = useId()
  const appearanceLabel = useId()
  const bars = useDock()?.bars ?? null
  const page = useSyncExternalStore(bars?.subscribe ?? NO_STORE, () => bars?.menu() ?? null, () => null)
  /** Set when one of the page's own links is followed: moves the focus into the page once the sheet has closed. */
  const chosen = useRef<(() => void) | null>(null)

  // The second level shown, or null for the top. Each opening starts at the
  // top. Adjusted while drawing, as React recommends for state that follows
  // a changed value, so the sheet never opens on the level left open last time.
  const [level, setLevel] = useState<SectionId | null>(null)
  /** The top came back from a level, so it slides in from the left; on opening it only fades in. */
  const [returned, setReturned] = useState(false)
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setLevel(null)
      setReturned(false)
    }
  }

  // The focus follows the level: to Back as a level opens, and back to the
  // tile that opened it on Back, each without scrolling the page; the sheet
  // itself goes back to its top, so a level starts where it is read from.
  useLayoutEffect(() => {
    const to = focusTo.current
    if (to === null) return
    focusTo.current = null
    const panel = topRef.current?.closest<HTMLElement>('[data-slot="scroll-panel"]')
    if (panel) panel.scrollTop = 0
    const target = to === 'back' ? backRef.current : tiles.current.get(to)
    target?.focus({ preventScroll: to === 'back' })
  }, [level])

  const signedIn = !auth.loading && !!auth.user
  const sheet = navSheet({
    pathname: location.pathname,
    signedIn,
    joinSlot: signedIn ? joinSlotOf(auth) : undefined,
    person: signedIn ? personOf(auth) : null,
    // The drawer opens from the tablet header, whose row already holds Log in or the My LCA menu.
    bar: shape === 'drawer' ? 'tablet' : 'phone',
  })
  const next = signedIn ? nextEvent(auth.registrations) : null
  const membership = signedIn ? membershipOf(auth) : null
  const initials = signedIn ? initialsOf(auth.member) : null
  const from = logInFrom(location)
  // With the tucked masthead on, Donate and Contact are the two buttons under the sections, so the More card does not repeat them.
  const tucked = FEATURES.mastheadTucked
  // The navy family (navyFamily): the bar's lockup, the sections as rows with Champions among them, and the two buttons.
  const family = FEATURES.navyFamily
  const twoButtons = tucked || family
  const donateEntry = navEntry('donate')
  const contactEntry = navEntry('contact')
  const moreRows = twoButtons ? sheet.more.filter((row) => !(SHEET_BUTTONS as readonly NavId[]).includes(row)) : sheet.more
  const shown = level ? (sheet.sections.find((s) => s.section === level) ?? null) : null
  // Your club and My region, for whoever has them, above the sections.
  const places = signedIn ? myPlaceLinks({ role: auth.role, accountRole: auth.member?.role, clubId: auth.member?.club_id, seats: auth.seats }) : []

  const close = () => onOpenChange(false)
  // A row followed with a plain press or Enter that opens another path of the
  // site: the new page's heading takes the focus as it is drawn, so the sheet
  // gives none back to Menu as it goes, whichever comes first. A row that
  // stays on this path, goes to a hash, leaves the site or opens in a new tab
  // keeps this page, and the focus comes back to Menu as on Esc.
  const follow: Follow = (event) => {
    const link = event.currentTarget instanceof HTMLAnchorElement ? event.currentTarget : null
    const plain = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
    toNewPage.current = !!link && plain && !link.target && !link.hash && link.origin === window.location.origin && link.pathname !== location.pathname
    close()
  }
  const pick: Follow = (event) => {
    chosen.current = page?.focusChosen ?? null
    page?.onChoose?.()
    follow(event)
  }
  const openLevel = (section: SectionId) => {
    focusTo.current = 'back'
    setLevel(section)
  }
  const backToTop = () => {
    focusTo.current = level
    setReturned(true)
    setLevel(null)
  }
  const keepTile = (section: SectionId, el: HTMLButtonElement | null) => {
    if (el) tiles.current.set(section, el)
    else tiles.current.delete(section)
  }
  const donate = () => {
    handedOn.current = true
    close()
    onDonate()
  }

  async function logOut() {
    // A page with words not yet saved asks first; a person who stays keeps the page and the menu.
    if (!mayLeavePage()) return
    close()
    await auth.signOut()
    navigate('/')
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        {/* The scrim stops at the dock's top too, so the tab bar is never dimmed. */}
        <DialogOverlay data-slot="menu-sheet-scrim" className="bottom-[var(--bottom-chrome-h,0px)] bg-black/50" />
        <SheetContent
          id={id}
          data-slot="menu-sheet"
          data-shape={shape}
          data-level={level ?? 'top'}
          data-ring-ground="light"
          aria-describedby={undefined}
          // Both moves of the focus leave the page where it is, as the
          // primitive's own do: the sheet and the bar that opened it are
          // fixed to the window, so neither needs the page scrolled to be
          // seen, and a scroll would lose the reader's place.
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            closeRef.current?.focus({ preventScroll: true })
          }}
          onCloseAutoFocus={(event) => {
            const into = chosen.current
            chosen.current = null
            if (into) {
              event.preventDefault()
              into()
              return
            }
            const handed = handedOn.current
            handedOn.current = false
            // A row that opened another page leaves the focus to that page's heading.
            if (toNewPage.current) {
              toNewPage.current = false
              event.preventDefault()
              return
            }
            // Handed on, the sheet leaves the focus where the donation dialog
            // has put it. A dialog still on its way, or one whose code cannot
            // be had, holds nothing, so the focus comes back to the button.
            if (handed && focusIsHeld()) {
              event.preventDefault()
              return
            }
            const to = returnFocus()
            if (!to || !to.isConnected) return
            event.preventDefault()
            to.focus({ preventScroll: true })
          }}
          className={cn('fixed z-50 flex flex-col bg-surface-2 text-ink outline-none', SHAPES[shape])}
        >
          <DialogTitle className="sr-only">{navLabel('menu')}</DialogTitle>
          {/* The band's top row stays while the sheet scrolls under it, with the one close control. */}
          <div data-slot="menu-sheet-bar" data-ring-ground="navy" className="flex-none bg-(--color-brand-navy) pt-[env(safe-area-inset-top)] text-white">
            <div className={cn('flex min-h-16 items-center gap-3 py-2', GUTTER, 'pr-[max(0.75rem,env(safe-area-inset-right))]')}>
              {family ? (
                <>
                  <span className="flex flex-none text-lca-cream">
                    <LcaMark title="" className="size-[26px]" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col font-[family-name:var(--font-fraunces,Georgia,serif)] text-[15.5px] leading-[1.08] font-semibold tracking-[-0.01em]">
                    <span>The Louisiana</span> <span>Chess Association</span>
                  </span>
                </>
              ) : (
                <>
                  {/* The bar's own lockup (src/components/layout/MobileAppBar.tsx): the rook mark and the two-line name. */}
                  <span className="flex flex-none text-white">
                    <LcaMark title="" className="size-7" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col leading-[1.12]">
                    <span className="text-sm font-bold">Louisiana Chess</span>{' '}
                    <span className="text-[11px] font-medium text-white/80">Association</span>
                  </span>
                </>
              )}
              <DialogClose
                ref={closeRef}
                aria-label={CLOSE_NAME}
                data-slot="menu-sheet-close"
                className="inline-flex size-11 flex-none items-center justify-center rounded-[10px] border border-white/30 text-white transition-colors hover:border-white/80"
              >
                <X aria-hidden="true" className="size-[22px]" />
              </DialogClose>
            </div>
            {shown !== null && <div aria-hidden="true" className="h-[3px] bg-lca-gold" />}
          </div>

          <ScrollPanel label="Sections and links" className="max-h-none min-h-0 flex-1 rounded-none border-0 bg-surface-2">
            <div ref={topRef} />
            {shown === null ? (
              <div key="top" data-slot="menu-sheet-top" className={cn('animate-in fade-in duration-200', returned && 'slide-in-from-left-6')}>
                {page && <PageGroups page={page} idBase={ids} onPick={pick} />}
                {/* Under a page's own links the band is a card of its own, no longer the close bar's foot. */}
                <div data-slot="menu-sheet-band" data-ring-ground="navy" className={cn('border-b-[3px] border-lca-gold bg-(--color-brand-navy) pt-1 pb-4 text-white', GUTTER, page && 'mx-4 rounded-[14px] px-3 pt-4')}>
                  {signedIn ? (
                    <AccountCard sheet={sheet} membership={membership} initials={initials} from={from} onFollow={follow} />
                  ) : (
                    <div data-slot="menu-sheet-buttons" className={cn('grid gap-2.5', sheet.utilities.length > 1 && 'grid-cols-2')}>
                      {sheet.utilities.map((id) => (
                        <BandButton key={id} id={id} from={from} onFollow={follow} />
                      ))}
                    </div>
                  )}
                </div>

                <div className={cn('flex flex-col gap-6 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]', GUTTER)}>
                  {next && (
                    <section aria-labelledby={`${ids}-next`}>
                      <h3 id={`${ids}-next`} className={GROUP_HEADING}>
                        Your next event
                      </h3>
                      <Link
                        to={`/tournaments/${next.tournamentId}`}
                        data-slot="menu-sheet-next"
                        onClick={follow}
                        className="flex min-h-16 items-center gap-3 rounded-[14px] border border-l-[3px] border-hairline border-l-lca-gold bg-surface py-3 pr-3 pl-3.5 shadow-xs hover:bg-surface-2"
                      >
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="text-[15px] leading-snug font-semibold [overflow-wrap:anywhere]">{next.name}</span>{' '}
                          <span className="text-[13px] text-ink-muted">
                            {next.when}
                            {next.town && <> · {next.town}</>}
                          </span>
                        </span>
                        <ChevronRight aria-hidden="true" className="size-4 flex-none text-ink-muted" />
                      </Link>
                    </section>
                  )}

                  {places.length > 0 && (
                    <section aria-labelledby={`${ids}-places`}>
                      <h3 id={`${ids}-places`} className={GROUP_HEADING}>
                        Club and region
                      </h3>
                      <ul data-slot="menu-sheet-places" className={CARD}>
                        {places.map((place) => (
                          <li key={place.href}>
                            <Link to={place.href} data-ring="inset" onClick={follow} className={ROW}>
                              <RowInside icon={<Building2 className="size-[18px]" strokeWidth={1.75} />}>{place.label}</RowInside>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  <section aria-labelledby={`${ids}-explore`}>
                    <h3 id={`${ids}-explore`} className={GROUP_HEADING}>
                      Explore
                    </h3>
                    <ul data-slot="menu-sheet-sections" className={CARD}>
                      {/* The tab bar is not drawn on a page that gives its own links, so its Home is here, and Search. */}
                      {page && <PlainRow id="home" section="home" pathname={location.pathname} onFollow={follow} />}
                      {page && <PlainRow id="search" section="search" pathname={location.pathname} onFollow={follow} />}
                      {sheet.sections.flatMap((raw) => {
                        // Champions has its own row after News, so on its page that row is the one marked, never About's as well.
                        const championsHref = navEntry('stateChampions').href
                        const section = raw.section === 'about' && championsHref !== null && pathIsUnder(location.pathname, championsHref) ? { ...raw, current: false } : raw
                        return [
                          <SectionRow key={section.section} section={section} pathname={location.pathname} onOpen={openLevel} onFollow={follow} tileRef={keepTile} />,
                          ...(section.section === 'news' ? [<ChampionsRow key="champions" pathname={location.pathname} onFollow={follow} />] : []),
                        ]
                      })}
                    </ul>
                    {/* Finished events, one tap from the phone's Menu; also a row under Tournaments. */}
                    {shape === 'full' && navEntry('results').href !== null && (
                      <ul data-slot="menu-sheet-results" className={cn(CARD, 'mt-2.5')}>
                        <EntryRow id="results" onFollow={follow} onDonate={donate} />
                      </ul>
                    )}
                  </section>

                  {twoButtons && (
                    <div data-slot="menu-sheet-actions">
                      <div className="grid grid-cols-2 gap-2.5">
                        {donateEntry.href === null ? (
                          <Button type="button" variant="gold" className="h-12 rounded-[10px] text-[15px] font-semibold" onClick={donate}>
                            {donateEntry.label}
                          </Button>
                        ) : (
                          <Button asChild variant="gold" className="h-12 rounded-[10px] text-[15px] font-semibold">
                            <Link to={donateEntry.href} onClick={follow}>
                              {donateEntry.label}
                            </Link>
                          </Button>
                        )}
                        {contactEntry.href !== null && (
                          <Button asChild variant="outline" className="h-12 rounded-[10px] border-[1px] border-ink bg-transparent text-[15px] font-semibold hover:bg-transparent dark:border-ink dark:bg-transparent dark:hover:bg-transparent">
                            <Link to={contactEntry.href} onClick={follow}>
                              {contactEntry.label}
                            </Link>
                          </Button>
                        )}
                      </div>
                      <p className="mt-4 text-center text-[13px] text-ink-muted">{SHEET_AFFILIATE_LINE}</p>
                    </div>
                  )}

                  {sheet.roles.length > 0 && (
                    <section aria-labelledby={`${ids}-tools`}>
                      <h3 id={`${ids}-tools`} className={GROUP_HEADING}>
                        Your tools
                      </h3>
                      <ul data-slot="menu-sheet-roles" className={CARD}>
                        {sheet.roles.map((id) => (
                          <EntryRow key={id} id={id} onFollow={follow} onDonate={donate} />
                        ))}
                      </ul>
                    </section>
                  )}

                  <section aria-labelledby={`${ids}-more`}>
                    <h3 id={`${ids}-more`} className={GROUP_HEADING}>
                      More
                    </h3>
                    <ul data-slot="menu-sheet-more" className={CARD}>
                      {moreRows.map((id) => (
                        <EntryRow key={id} id={id} onFollow={follow} onDonate={donate} />
                      ))}
                      {sheet.controls.includes('appearance') && (
                        <li className="px-3.5 py-2">
                          <AppearanceControl labelId={appearanceLabel} on="light" segmented lead={<span aria-hidden="true" className={ROW_CHIP}><SunMoon className="size-[18px]" strokeWidth={1.75} /></span>} />
                        </li>
                      )}
                      {sheet.logOut.map((id) => (
                        <li key={id}>
                          <button type="button" data-ring="inset" onClick={logOut} className={ROW}>
                            <RowInside icon={<LogOut className="size-[18px]" strokeWidth={1.75} />}>{navLabel(id)}</RowInside>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                </div>
              </div>
            ) : (
              <Level
                key={shown.section}
                section={shown}
                pathname={location.pathname}
                backRef={backRef}
                headingId={`${ids}-level`}
                onBack={backToTop}
                onFollow={follow}
              />
            )}
          </ScrollPanel>
        </SheetContent>
      </DialogPortal>
    </Dialog>
  )
}

interface LevelProps {
  section: SheetSection
  pathname: string
  backRef: RefObject<HTMLButtonElement | null>
  headingId: string
  onBack: () => void
  onFollow: Follow
}

/**
 * A section's second level: Back, the section's title and line, and its
 * rows in one card, "All of" the section first. It swaps in with a short
 * slide from the right, which reduced motion turns off (src/index.css).
 */
function Level({ section, pathname, backRef, headingId, onBack, onFollow }: LevelProps) {
  const Icon = NAV_ICONS[section.icon]
  const entries = section.rows.map((row) => navEntry(row.entry))
  const marked = section.current ? currentLink(pathname, entries) : null
  return (
    <div data-slot="menu-sheet-level" data-section={section.section} className={cn('animate-in fade-in slide-in-from-right-6 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))] duration-200', GUTTER)}>
      <button
        ref={backRef}
        type="button"
        data-slot="menu-sheet-back"
        onClick={onBack}
        className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-[10px] pr-3 pl-1.5 text-[15px] font-semibold hover:bg-surface"
      >
        <ChevronLeft aria-hidden="true" className="size-5" />
        Back
      </button>
      <div className="mt-2 mb-4 flex items-center gap-3 px-1">
        <span aria-hidden="true" className={CHIP}>
          <Icon className="size-5 text-gold-ink" strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <h3 id={headingId} className="text-xl leading-tight font-bold">
            {section.title}
          </h3>
          <p className="text-[13px] text-ink-muted">{section.note}</p>
        </div>
      </div>
      <ul aria-labelledby={headingId} data-slot="menu-sheet-rows" className={CARD}>
        {section.rows.map((row, i) => {
          const entry = entries[i]
          if (entry.href === null) return null
          const words = <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{sheetRowLabel(row)}</span>
          if (marked?.id === entry.id) {
            // The row of the page itself, on its tint, with "You are here" where the others have their chevron.
            return (
              <li key={row.entry} className="bg-[#fbfaf6] dark:bg-raised">
                <Link to={entry.href} data-ring="inset" aria-current="page" onClick={onFollow} className={cn(ROW, 'min-h-[52px] hover:bg-transparent', row.all && 'font-semibold')}>
                  {words}
                  <span aria-hidden="true" className="flex-none text-[13px] font-semibold text-[#866a1e] dark:text-ink">
                    You are here
                  </span>
                </Link>
              </li>
            )
          }
          return (
            <li key={row.entry}>
              <Link to={entry.href} data-ring="inset" onClick={onFollow} className={cn(ROW, 'min-h-[52px]', row.all && 'font-semibold')}>
                {words}
                <ChevronRight aria-hidden="true" className="size-4 flex-none text-ink-muted" />
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
