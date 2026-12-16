// src/components/layout/Navbar.tsx
//
// The site's header. With the chrome on (newNav and newLook, chromeOn in
// src/lib/nav.ts) it is the new chrome's header at every width: the new
// header, src/components/layout/SiteHeader.tsx, in its desktop form from
// 1024 pixels up and its tablet form from 768 to 1023, and the phone's app
// bar, src/components/layout/MobileAppBar.tsx, below 768 and wherever the
// window's width cannot be asked. With either switch off it is today's
// header, below, which every visitor sees with every switch off. Today's
// header marks the link of the page a visitor is on with
// aria-current="page", in the bar, the More menu and the drawer, and is
// otherwise as it was (test/unit/header-today.test.tsx).
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ChevronDown, Menu, UserCircle, X } from 'lucide-react'
import { LcaMark } from '@/components/LcaMark'
import { FamilyNavbar } from '@/components/layout/FamilyHeader'
import { Masthead } from '@/components/layout/Masthead'
import { MobileAppBar } from '@/components/layout/MobileAppBar'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { Button } from '@/components/ui/button'
import { FacebookIcon } from '@/components/ui/FacebookIcon'
import { InstagramIcon } from '@/components/ui/SocialIcons'
import { useAuth } from '@/contexts/auth-context'
import { WORKSPACE_ROLES, canAccessAdmin, holdsPresidentSeat, isViewOnlyAdmin } from '@/areas/admin/roles'
import { useMediaManager } from '@/areas/admin/useMediaManager'
import { useReflowFallback, useTabletScreen, useWideScreen } from '@/hooks/useWideScreen'
import { FEATURES } from '@/lib/features'
import { mayLeavePage } from '@/lib/leaveGuard'
import { chromeOn } from '@/lib/nav'
import { cn } from '@/lib/utils'
import lcaLogo from '@/assets/lca-logo.webp'

interface NavLink {
  label: string
  href: string
  /** Other path prefixes that should light this item up as active. */
  activeFor?: string[]
}

// What players come for, always inline on desktop.
const primaryLinks: NavLink[] = [
  { label: 'Tournaments', href: '/tournaments' },
  { label: 'Scholastic', href: '/scholastic' },
  { label: 'Clubs', href: '/clubs' },
  { label: 'News', href: '/news' },
  { label: 'Membership', href: '/membership' },
]

// The association's own pages, under "More", with the scoresheet scanner,
// which the footer links to as well (decision 113: Membership is in the bar).
const moreLinks: NavLink[] = [
  // Opens straight on Board members; the governance pages carry their own
  // navigation (GovLayout) to About, Bylaws and Minutes from there.
  { label: 'Governance', href: '/governance/board', activeFor: ['/governance', '/about'] },
  { label: 'Scanner', href: '/scanner' },
  // The honor roll: state and scholastic champions. The footer links here
  // too; the menu entry was asked for on Friday, October 23, 2026.
  { label: 'State champions', href: '/champions' },
  // Support tickets and site problems. The footer links here too; the menu
  // entry is back at the request (Friday, October 23, 2026).
  { label: 'Support', href: '/support' },
]

// Labels shown inline at the "hybrid" mid-width tier (md-lg). Everything
// else only appears inline at full desktop width (lg+) and otherwise lives
// in the hamburger drawer.
const HYBRID_VISIBLE_LABELS = ['Tournaments', 'Clubs']

// Gold tab-style underline for the active top-level item
const activeUnderline =
  'underline decoration-lca-gold decoration-2 underline-offset-[10px]'

function isPathActive(pathname: string, to: string): boolean {
  // A link to a tab of a page (/dashboard?tab=roles#region-clubs) is on that page's path.
  const href = to.split(/[?#]/)[0]
  return pathname === href || pathname.startsWith(href + '/')
}

function isLinkActive(pathname: string, link: NavLink): boolean {
  return [link.href, ...(link.activeFor ?? [])].some((href) => isPathActive(pathname, href))
}

/**
 * The words of the header's link to /dashboard: "My LCA" while mailOnePage is
 * on, where Your tools holds every account link below, and "Profile" as today.
 */
function accountButtonLabel(): string {
  return FEATURES.mailOnePage ? 'My LCA' : 'Profile'
}

/**
 * Links only some signed-in accounts get. They go under "More" with the
 * association pages rather than inline, so the bar reads the same for
 * everyone and an admin's bar is no wider than a player's. With mailOnePage
 * on there are none: the header's own My LCA link leads to every one.
 */
function useAccountLinks(): NavLink[] {
  const { user, loading, role, isBoardMember, seats, directedTournamentIds, managedClubs } = useAuth()
  // With mailLists on, a seat holder whose role Admin does not let in may be the
  // media manager (WS16 step 6), whose Admin is Group email alone, and so may an
  // LCA officer or LCA Observer who holds a seat; the server is asked once a
  // session, and only for them. With the switch off nothing is asked.
  const mayBeMediaManager = FEATURES.mailLists && isBoardMember && (!canAccessAdmin(role) || (isViewOnlyAdmin(role) && seats.length > 0))
  const mediaManager = useMediaManager(mayBeMediaManager)
  // The President seat's holder sends Group email and the newsletter whatever their role.
  const president = holdsPresidentSeat(seats)
  if (loading || !user) return []

  const links: NavLink[] = []
  if (canAccessAdmin(role)) {
    links.push({ label: 'Admin panel', href: '/admin' })
  } else if (WORKSPACE_ROLES.includes(role) || directedTournamentIds.length > 0) {
    links.push({ label: 'Workspace', href: '/workspace' })
  }
  // Not a role check: isBoardMember comes from a current seat assignment (or
  // lca_admin, who can read every seat). It appears the moment someone is
  // given a seat and disappears the moment their term ends, without their
  // account changing in any other way.
  if (isBoardMember) {
    links.push({ label: 'Board inbox', href: '/board/inbox' })
  }
  // Group email for the media manager, and for a President seat holder whose role Admin does not let in; anyone else who
  // sends finds it in Admin.
  if ((mayBeMediaManager && mediaManager.mediaManager) || (president && !canAccessAdmin(role))) {
    links.push({ label: 'Group email', href: '/admin/email' })
  }
  // The newsletter's own page, with mailPage on, for those it lets in: the LCA
  // admins, the President seat's holder and the media manager.
  if (FEATURES.mailPage && (role === 'lca_admin' || president || (mayBeMediaManager && mediaManager.mediaManager))) {
    links.push({ label: 'Newsletter', href: '/admin/newsletter' })
  }
  // Regional representatives manage their region's clubs from the dashboard.
  if (role !== 'lca_admin' && managedClubs.length > 0) {
    links.push({ label: 'My region\u2019s clubs', href: FEATURES.dashboardTabs ? '/dashboard?tab=roles#region-clubs' : '/dashboard' })
  }
  // With mailOnePage on, every one of these is a row of Your tools on My LCA,
  // which the header's own My LCA link opens.
  if (FEATURES.mailOnePage) return []
  return links
}

function MoreMenu({ groups }: { groups: NavLink[][] }) {
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const location = useLocation()
  const visibleGroups = groups.filter((group) => group.length > 0)
  const isActive = visibleGroups.some((group) =>
    group.some((link) => isLinkActive(location.pathname, link)),
  )

  // Adjusting state during render is what React recommends for resetting on
  // a changed value: the menu is shut before the new page paints, instead of
  // flashing open for one frame and being closed by an effect afterwards.
  const [lastPath, setLastPath] = useState(location.pathname)
  if (location.pathname !== lastPath) {
    setLastPath(location.pathname)
    setOpen(false)
  }

  useEffect(() => {
    if (!open) return
    function onPointerDown(e: MouseEvent | TouchEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div
      ref={wrapperRef}
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex items-center gap-1 text-sm font-medium transition-colors',
          isActive ? cn('text-lca-gold', activeUnderline) : 'text-white/90 hover:text-lca-gold',
        )}
      >
        More
        <ChevronDown className={cn('size-3 transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 pt-1">
          <div role="menu" className="min-w-[180px] rounded-lg border border-white/10 bg-brand-navy py-1 shadow-xl">
            {visibleGroups.map((group, i) => (
              <div key={group[0]!.href} className={cn(i > 0 && 'mt-1 border-t border-white/10 pt-1')}>
                {group.map((link) => (
                  <Link
                    key={link.href}
                    role="menuitem"
                    to={link.href}
                    aria-current={isLinkActive(location.pathname, link) ? 'page' : undefined}
                    className={cn(
                      'block px-4 py-2 text-sm hover:bg-white/10 hover:text-lca-gold',
                      isLinkActive(location.pathname, link) ? 'text-lca-gold' : 'text-white/80',
                    )}
                    onClick={() => setOpen(false)}
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function NavLinkItem({ link }: { link: NavLink }) {
  const location = useLocation()
  return (
    <Link
      to={link.href}
      aria-current={isLinkActive(location.pathname, link) ? 'page' : undefined}
      className={cn(
        'text-sm font-medium transition-colors',
        isLinkActive(location.pathname, link)
          ? cn('text-lca-gold', activeUnderline)
          : 'text-white/90 hover:text-lca-gold',
      )}
    >
      {link.label}
    </Link>
  )
}

function DrawerLink({ link, onNavigate }: { link: NavLink; onNavigate: () => void }) {
  const location = useLocation()
  return (
    <Link
      to={link.href}
      aria-current={isLinkActive(location.pathname, link) ? 'page' : undefined}
      className={cn(
        'rounded-md px-3 py-2 text-sm font-medium hover:bg-white/10 hover:text-lca-gold',
        isLinkActive(location.pathname, link) ? 'text-lca-gold' : 'text-white/90',
      )}
      onClick={onNavigate}
    >
      {link.label}
    </Link>
  )
}

/**
 * The site's header: the new chrome's with the chrome on, and today's
 * otherwise. It calls no hook itself, so the branch it takes is chosen
 * before any hook of the header it draws runs.
 */
export function Navbar() {
  const { pathname } = useLocation()
  if (!chromeOn()) return <TodaysHeader />
  // The navy family (navyFamily): one navy header on every page, taller on the home page, where it folds into the bar.
  if (FEATURES.navyFamily) return <FamilyNavbar home={pathname === '/'} />
  // The home page, with the tucked masthead on, draws the masthead, which folds into the condensed bar; every other page keeps the bar.
  return FEATURES.mastheadTucked && pathname === '/' ? <HomeHeader /> : <ChromeHeader />
}

/**
 * With the chrome on: the new header from 768 pixels up, in its desktop form
 * from 1024 and its tablet form below that, the same element either way, so
 * crossing 1024 keeps it and changes its form; and the app bar below 768,
 * and where there is no matchMedia to ask, as in the unit tests that draw
 * the whole app. Both widths are asked on every draw.
 */
function ChromeHeader() {
  const wide = useWideScreen()
  const tablet = useTabletScreen()
  return wide || tablet ? <SiteHeader form={wide ? 'desktop' : 'tablet'} /> : <MobileAppBar />
}

/**
 * The home page's header with mastheadTucked on (build spec 5.1): the tucked
 * masthead in the page's flow, and, once it has left the top of the window,
 * the condensed bar (the chrome's own header) fixed in its place, so the page
 * never moves under the reader. The masthead stays in the page, inert while
 * folded. Where the window is in the reflow fallback the condensed bar scrolls
 * away with the page and nothing folds; where there is no
 * IntersectionObserver the masthead simply stays as it is.
 */
function HomeHeader() {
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
      <div ref={spot} data-slot="masthead-spot">
        <Masthead folded={folded} />
      </div>
      {folded && (
        <div data-slot="folded-bar" className="fixed inset-x-0 top-0 z-50">
          <ChromeHeader />
        </div>
      )}
    </>
  )
}

/** Today's header. */
function TodaysHeader() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { user, loading, signOut } = useAuth()
  const navigate = useNavigate()
  const accountLinks = useAccountLinks()

  function closeMobile() {
    setMobileOpen(false)
  }

  async function handleSignOut() {
    // A page with words not yet saved asks first; a person who stays keeps the page.
    if (!mayLeavePage()) return
    await signOut()
    closeMobile()
    navigate('/')
  }

  const hybridLinks = primaryLinks.filter((link) => HYBRID_VISIBLE_LABELS.includes(link.label))
  const desktopOnlyLinks = primaryLinks.filter((link) => !HYBRID_VISIBLE_LABELS.includes(link.label))

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-brand-navy text-white shadow-md print:hidden">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-3 transition-opacity hover:opacity-90" onClick={closeMobile}>
          {/* Under the new look the rook mark at every width (decision D1), 28px
              on a phone and 30px wider, as the decided boards draw it. It has no
              colour of its own and takes the header's white, so a contrast theme
              recolours it along with the name beside it. It is decoration: the
              name names the link once. */}
          {FEATURES.newLook ? (
            <LcaMark title="" className="size-7 md:size-[30px]" />
          ) : (
            <img src={lcaLogo} alt="Louisiana Chess Association" className="h-11 w-11 rounded-lg object-contain" />
          )}
          <div>
            <div className="text-base font-bold leading-tight text-white">Louisiana Chess</div>
            <div className="text-[10px] font-semibold uppercase leading-tight tracking-[0.18em] text-lca-gold/90">
              Association
            </div>
          </div>
        </Link>

        <nav className="hidden items-center gap-5 md:flex">
          {hybridLinks.map((link) => <NavLinkItem key={link.href} link={link} />)}
          <div className="hidden items-center gap-5 lg:flex">
            {desktopOnlyLinks.map((link) => <NavLinkItem key={link.href} link={link} />)}
            <MoreMenu groups={[moreLinks, accountLinks]} />
          </div>
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          
            <a href="https://www.facebook.com/LouisianaChessAssociation"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Follow LCA on Facebook"
            className="hidden h-8 w-8 items-center justify-center rounded-md text-white/70 transition-colors hover:bg-white/10 hover:text-[#1877F2] lg:flex"
          >
            <FacebookIcon className="size-4" />
          </a>
          {FEATURES.instagram && (
            <a href="https://www.instagram.com/chesslouisiana/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Follow LCA on Instagram"
              className="hidden h-8 w-8 items-center justify-center rounded-md text-white/70 transition-colors hover:text-white lg:flex"
            >
              <InstagramIcon className="size-4" />
            </a>
          )}
          {!loading && user ? (
            <>
              <Button asChild variant="outline" className="h-10 gap-2 border-white/40 bg-white/5 px-4 text-[15px] font-semibold text-white hover:bg-white/15 hover:text-white">
                <Link to="/dashboard"><UserCircle className="size-5 text-lca-gold" /> {accountButtonLabel()}</Link>
              </Button>
              <Button type="button" size="sm" onClick={handleSignOut} className="bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90">Log out</Button>
            </>
          ) : (
            <>
              <Button asChild variant="outline" size="sm" className="border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white">
                <Link to="/login">Log in</Link>
              </Button>
              <Button asChild size="sm" className="bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90">
                <Link to="/membership">Join LCA</Link>
              </Button>
            </>
          )}
        </div>

        <button type="button" className="inline-flex items-center justify-center rounded-md p-2 text-white hover:bg-white/10 lg:hidden" aria-expanded={mobileOpen} aria-label={mobileOpen ? 'Close menu' : 'Open menu'} onClick={() => setMobileOpen((o) => !o)}>
          {mobileOpen ? <X className="size-6" /> : <Menu className="size-6" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-white/10 bg-brand-navy lg:hidden">
          <nav className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-4 sm:px-6">
            {primaryLinks.map((link) => (
              <DrawerLink key={link.href} link={link} onNavigate={closeMobile} />
            ))}
            <p className="mt-3 px-3 text-[10px] font-semibold uppercase tracking-widest text-white/45">More</p>
            {[...moreLinks, ...accountLinks].map((link) => (
              <DrawerLink key={link.href} link={link} onNavigate={closeMobile} />
            ))}
            <div className="mt-2 flex flex-col gap-2 border-t border-white/10 pt-3">
              <a href="https://www.facebook.com/LouisianaChessAssociation" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-white/90 hover:bg-white/10 hover:text-lca-gold" onClick={closeMobile}>
                <FacebookIcon className="size-4" />
                Facebook
              </a>
              {FEATURES.instagram && (
                <a href="https://www.instagram.com/chesslouisiana/" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-white/90 underline-offset-4 hover:text-white hover:underline" onClick={closeMobile}>
                  <InstagramIcon className="size-4" />
                  Instagram
                </a>
              )}
              {!loading && user ? (
                <>
                  <Link to="/dashboard" className="flex items-center gap-2.5 rounded-md border border-white/20 bg-white/5 px-3 py-2.5 text-base font-semibold text-white hover:bg-white/10 hover:text-lca-gold" onClick={closeMobile}>
                    <UserCircle className="size-6 text-lca-gold" /> {accountButtonLabel()}
                  </Link>
                  <Button type="button" onClick={handleSignOut} className="w-full bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90">Log out</Button>
                </>
              ) : (
                <>
                  <Button asChild variant="outline" className="w-full border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white">
                    <Link to="/login" onClick={closeMobile}>Log in</Link>
                  </Button>
                  <Button asChild className="w-full bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90">
                    <Link to="/membership" onClick={closeMobile}>Join LCA</Link>
                  </Button>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  )
}