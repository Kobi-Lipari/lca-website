// @vitest-environment jsdom
//
// The Menu sheet, src/components/layout/MobileMenu.tsx, at the edges
// test/unit/mobile-menu.test.tsx leaves, drawn open beside a page under a
// router and a sign-in context, with the switches it reads set through a
// mocked FEATURES:
//
// - the page behind: while the sheet is open the dialog primitive locks it
//   (its scroll held, presses outside the sheet stopped, everything outside
//   the sheet hidden from screen readers), and every way the sheet closes
//   gives the page back whole: Esc, the close control, a press on the scrim,
//   a tile or a second level's row followed, a link out of the site, the
//   sheet's Donate and Log out;
// - what is marked as current: one tile at most, the section the page is
//   in, and in that section's second level one row at most, the first of
//   the rows that tie for the longest address the path sits under, in the
//   About section the same row the About menu marks, with newAbout and
//   newNews off and on; no row of any other level;
// - every link's address, at the top and in each second level: the one
//   src/lib/nav.ts gives its words, for every person, with each mix of the
//   switches the rows wait for;
// - the sheet opening again at its top after the page changed while it was
//   closed, the new page's tile marked;
// - while the sign-in context still reads the person or their member: no
//   membership words or Join slot that could be wrong, and Join LCA and Log
//   in while the sign-in itself is read;
// - the theme switch in the sheet sets the browser bar's colour as the
//   footer's control does (decision 118 for the tiles design).
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { User } from '@supabase/supabase-js'
import { useRef, useState } from 'react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { NavId } from '@/lib/nav'
import { PERSONA_KEYS, navPersona, type NavPersona } from './fixtures/navPersonas'

/** The switches the sheet reads; each test starts from the a11y-on build's (test/a11y/global-setup.ts). */
const A11Y_ON = {
  newLook: true,
  themeHeritage: true,
  newNav: true,
  siteSearch: true,
  eventStrip: true,
  eventStripLive: true,
  liveMarker: true,
  newTournaments: false,
  newNews: false,
  newClubs: false,
  newAbout: false,
  newMembership: false,
  myLcaRail: false,
}
const flags = vi.hoisted(() => ({
  newLook: true,
  themeHeritage: true,
  newNav: true,
  siteSearch: true,
  eventStrip: true,
  eventStripLive: true,
  liveMarker: true,
  newTournaments: false,
  newNews: false,
  newClubs: false,
  newAbout: false,
  newMembership: false,
  myLcaRail: false,
}))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  const switched = Object.fromEntries(
    Object.keys(flags).map((name) => [name, { get: () => flags[name as keyof typeof flags], enumerable: true }]),
  )
  return { ...real, FEATURES: Object.defineProperties({ ...real.FEATURES }, switched) }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const { MobileMenu } = await import('@/components/layout/MobileMenu')
const { AboutMenu } = await import('@/components/layout/AboutMenu')
const { FEATURES } = await import('@/lib/features')
const { FACEBOOK_URL, navEntry, navSheet, plainLabel, sheetRowLabel } = await import('@/lib/nav')
const { THEME_COLOR_ATTRIBUTE, THEME_COLOR_DARK, THEME_COLOR_LIGHT } = await import('@/lib/colorScheme')

/** The sign-in context for one of the twelve people, as the site's own context holds them. */
function authOf(person: NavPersona, more: Partial<AuthContextValue> = {}): AuthContextValue {
  const answers = person.answers
  return {
    user: person.user ? ({ id: person.user.id, email: person.user.email } as User) : null,
    session: null,
    member: answers?.me.member ?? null,
    role: person.holds?.role ?? 'member',
    seats: answers?.mySeats.seats ?? [],
    managedClubs: answers?.mySeats.managedClubs ?? [],
    isBoardMember: person.holds?.isBoardMember ?? false,
    assuranceLevel: person.aal,
    mfaRequired: false,
    directedTournaments: answers?.me.directedTournaments ?? [],
    directedTournamentIds: (answers?.me.directedTournaments ?? []).map((t) => t.id),
    registrations: answers?.me.registrations ?? [],
    loading: false,
    memberLoading: false,
    signOut: async () => {},
    ...more,
  } as unknown as AuthContextValue
}

/** Writes out where the page is. */
function Where() {
  const location = useLocation()
  return <output data-testid="where">{`${location.pathname}${location.search}${location.hash}`}</output>
}

interface PageProps {
  shape: 'full' | 'drawer'
  onDonate: () => void
}

/** A page with the sheet a bar draws over it: the button that opens it, a way to change the page, and the sheet, open to start with. */
function Page({ shape, onDonate }: PageProps) {
  const [open, setOpen] = useState(true)
  const opener = useRef<HTMLButtonElement>(null)
  const navigate = useNavigate()
  return (
    <>
      <main>
        <button ref={opener} type="button" onClick={() => setOpen(true)}>
          Open the sheet
        </button>
        <button type="button" onClick={() => navigate('/clubs')}>
          Go to the clubs page
        </button>
      </main>
      <MobileMenu open={open} onOpenChange={setOpen} shape={shape} id="fx-menu-sheet" returnFocus={() => opener.current} onDonate={onDonate} />
    </>
  )
}

function draw(path = '/', auth: AuthContextValue = authOf(navPersona('signed-out')), shape: PageProps['shape'] = 'full') {
  const onDonate = vi.fn()
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <Page shape={shape} onDonate={onDonate} />
        <Routes>
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  return { onDonate }
}

const sheet = () => screen.getByRole('dialog', { name: 'Menu' })
const inSheet = () => within(sheet())
const where = () => screen.getByTestId('where').textContent
const opener = () => screen.getByRole('button', { name: 'Open the sheet', hidden: true })
const words = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
/** The six tiles, in order. */
const tiles = () => [...sheet().querySelectorAll<HTMLElement>('[data-slot="menu-sheet-tile"]')]
const tileOf = (section: string) => sheet().querySelector<HTMLElement>(`[data-slot="menu-sheet-tile"][data-section="${section}"]`)!
/** The second level drawn, if one is. */
const level = () => sheet().querySelector<HTMLElement>('[data-slot="menu-sheet-level"]')
/** Opens a tile's second level. */
const openLevel = (section: string) => fireEvent.click(tileOf(section))
/** Back to the top from a second level. */
const back = () => fireEvent.click(inSheet().getByRole('button', { name: 'Back' }))
/** The tiles that open a second level. */
const opening = () => tiles().filter((tile) => tile.tagName === 'BUTTON').map((tile) => tile.getAttribute('data-section')!)

/** How the dialog primitive holds the page behind the sheet: its scroll, presses outside the sheet, and what screen readers hear. */
function pageHold() {
  return {
    scrollHeld: document.body.hasAttribute('data-scroll-locked'),
    pressesStopped: document.body.style.pointerEvents === 'none',
    hiddenFromScreenReaders: document.querySelectorAll('[data-aria-hidden]').length > 0 || !!opener().closest('[aria-hidden="true"]'),
  }
}

const HELD = { scrollHeld: true, pressesStopped: true, hiddenFromScreenReaders: true }
const FREE = { scrollHeld: false, pressesStopped: false, hiddenFromScreenReaders: false }

beforeEach(() => {
  Object.assign(flags, A11Y_ON)
  window.localStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  document.documentElement.classList.remove('dark')
  window.localStorage.clear()
})

// ── The page behind the sheet ──────────────────────────────────────────────

describe('the page behind the sheet', () => {
  it('is held while the sheet is open: its scroll, presses outside the sheet, and what screen readers hear', async () => {
    draw('/')
    await waitFor(() => expect(document.activeElement).toBe(inSheet().getByRole('button', { name: 'Close menu' })))
    expect(pageHold()).toEqual(HELD)
    // The sheet itself is heard, and the page's controls are not reached by role.
    expect(sheet().closest('[aria-hidden="true"]')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Open the sheet' })).toBeNull()
  })

  it.each([
    ['Esc', () => fireEvent.keyDown(sheet(), { key: 'Escape' })],
    ['Esc from a second level', () => {
      openLevel('about')
      fireEvent.keyDown(sheet(), { key: 'Escape' })
    }],
    ['the close control', () => fireEvent.click(inSheet().getByRole('button', { name: 'Close menu' }))],
    ['a tile that is a link followed', () => fireEvent.click(inSheet().getByRole('link', { name: /^Scholastic/ }))],
    ['a second level\'s row followed', () => {
      openLevel('clubs')
      fireEvent.click(inSheet().getByRole('link', { name: 'Club map' }))
    }],
    ['a link out of the site followed', () => fireEvent.click(inSheet().getByRole('link', { name: /^LCA on Facebook/ }))],
    ['its Donate, handed on to the bar', () => fireEvent.click(inSheet().getByRole('button', { name: 'Donate' }))],
  ])('is given back whole once the sheet closes on %s', async (_, closeIt) => {
    draw('/news')
    await waitFor(() => expect(document.activeElement).toBe(inSheet().getByRole('button', { name: 'Close menu' })))
    expect(pageHold()).toEqual(HELD)
    closeIt()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(pageHold()).toEqual(FREE))
    expect(screen.getByRole('button', { name: 'Open the sheet' })).toBeTruthy()
  })

  it('is given back whole once the drawer closes on a press on its scrim', async () => {
    draw('/news', undefined, 'drawer')
    await waitFor(() => expect(document.activeElement).toBe(inSheet().getByRole('button', { name: 'Close menu' })))
    await new Promise((settled) => setTimeout(settled, 0))
    const scrim = document.querySelector('[data-slot="menu-sheet-scrim"]')!
    fireEvent.pointerDown(scrim)
    fireEvent.click(scrim)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(pageHold()).toEqual(FREE))
  })

  it('is given back whole once the person logs out from the sheet, and the home page opens', async () => {
    const signOut = vi.fn(async () => {})
    draw('/clubs', authOf(navPersona('active-member'), { signOut }))
    await waitFor(() => expect(document.activeElement).toBe(inSheet().getByRole('button', { name: 'Close menu' })))
    fireEvent.click(inSheet().getByRole('button', { name: 'Log out' }))
    await waitFor(() => expect(where()).toBe('/'))
    expect(signOut).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(pageHold()).toEqual(FREE))
  })

  it('is held again, and given back again, each time the sheet opens and closes', async () => {
    draw('/')
    for (let time = 1; time <= 3; time++) {
      await waitFor(() => expect(pageHold(), `open, time ${time}`).toEqual(HELD))
      fireEvent.keyDown(sheet(), { key: 'Escape' })
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      await waitFor(() => expect(pageHold(), `closed, time ${time}`).toEqual(FREE))
      fireEvent.click(opener())
      await screen.findByRole('dialog', { name: 'Menu' })
    }
  })
})

// ── What is marked as current ──────────────────────────────────────────────

/** The words of a control the sheet marks: a tile's title, or a row's words without its "You are here". */
const markWords = (el: Element) => words(el.querySelector(':scope > span:not([aria-hidden]) > span') ?? el.querySelector(':scope > span:not([aria-hidden])') ?? el)
/** The controls the sheet marks as current, by their words. */
const markedIn = (root: Element) => [...root.querySelectorAll('[aria-current]')].map((el) => `${markWords(el)} ${el.getAttribute('aria-current')}`)

/** The row the About menu marks as the page at a path, by its words, drawn on its own as the header draws it. */
function markedInAboutMenu(path: string): string[] {
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <AboutMenu current buttonClassName="" onDonate={() => {}} />
    </MemoryRouter>,
  )
  fireEvent.click(within(view.container).getByRole('button', { name: 'About' }))
  const panel = view.container.querySelector('[data-slot="about-menu"]')!
  const marked = [...panel.querySelectorAll('[aria-current]')].map((el) => `${el.querySelector('span')!.textContent} ${el.getAttribute('aria-current')}`)
  view.unmount()
  return marked
}

describe('what the sheet marks as current', () => {
  const ABOUT_PATHS = [
    '/about',
    '/about/board',
    '/about/bylaws',
    '/about/minutes',
    '/about/champions',
    '/governance/board',
    '/governance/bylaws',
    '/governance/minutes',
    '/governance/minutes/2026-03',
    '/meeting',
    '/champions',
    '/contact',
  ]
  const MIXES = [
    ['newAbout and newNews off', {}],
    ['newAbout on', { newAbout: true }],
    ['newNews on', { newNews: true }],
    ['newAbout and newNews on', { newAbout: true, newNews: true }],
  ] as const

  it.each(MIXES)('in the About level is the row the About menu marks, at every About page, with %s', (mix, switches) => {
    Object.assign(flags, A11Y_ON, switches)
    for (const path of ABOUT_PATHS) {
      const menu = markedInAboutMenu(path)
      draw(path)
      // The About tile is the current one at the top.
      expect(markedIn(sheet()), `${path}, ${mix}`).toEqual(['About LCA true'])
      openLevel('about')
      // One row at most: none where a switch has moved the page's row to an address of its own, and none for Contact,
      // the More card's row rather than the level's. The level's own page reads "All of About LCA" where the About
      // menu's row reads "About LCA".
      expect(menu.length, `${path}, ${mix}`).toBeLessThanOrEqual(1)
      expect(markedIn(level()!).map((m) => m.replace(/^All of /, '')), `${path}, ${mix}`).toEqual(menu.filter((m) => m !== 'Contact page'))
      cleanup()
    }
  })

  it('in the About level marks a row at every About page but Contact while newAbout and newNews are off, as the site runs today', () => {
    for (const path of ABOUT_PATHS.filter((p) => p !== '/contact')) {
      draw(path)
      openLevel('about')
      expect(markedIn(level()!), path).toHaveLength(1)
      cleanup()
    }
  })

  it.each([
    ['/clubs', {}, 'clubs', 'All of Clubs'],
    ['/clubs', { newClubs: true }, 'clubs', 'All of Clubs'],
    ['/clubs/fx-club-north', {}, 'clubs', 'All of Clubs'],
    ['/tournaments', { newTournaments: true }, 'tournaments', 'All of Tournaments'],
    ['/tournaments/fx-open-2026', { newTournaments: true, newNews: true }, 'tournaments', 'All of Tournaments'],
    ['/scanner', { newTournaments: true }, 'tournaments', 'Scoresheet scanner'],
  ] as const)('at %s with %j is, in the %s level, %s alone: the first of the rows that tie for the longest address the path sits under', (path, switches, section, expected) => {
    Object.assign(flags, A11Y_ON, switches)
    draw(path)
    openLevel(section)
    expect(markedIn(level()!)).toEqual([`${expected} page`])
  })

  it('is one tile at most, the page\'s section, and one row at most of that section\'s level and of no other, on every page a section owns, with every mix of the switches its rows wait for', { timeout: 120_000 }, () => {
    const PATHS = ['/', '/tournaments', '/tournaments/fx-open-2026', '/scanner', '/clubs', '/clubs/fx-club-north', '/scholastic', '/news', '/news/fx-post', '/membership', '/membership/success', '/donate/success', ...ABOUT_PATHS, '/support', '/dashboard', '/login']
    const SWITCHES = ['newTournaments', 'newNews', 'newClubs', 'newAbout'] as const
    for (let mask = 0; mask < 1 << SWITCHES.length; mask++) {
      const on = Object.fromEntries(SWITCHES.map((name, i) => [name, (mask & (1 << i)) !== 0]))
      Object.assign(flags, A11Y_ON, on)
      for (const path of PATHS) {
        const at = `${path} with ${JSON.stringify(on)}`
        draw(path)
        const marked = tiles().filter((tile) => tile.hasAttribute('aria-current'))
        expect(marked.length, at).toBeLessThanOrEqual(1)
        expect([...sheet().querySelectorAll('[aria-current]')], at).toEqual(marked)
        // A tile that opens a level is current for its section; a tile that is a link is the page where the path is under its address.
        for (const tile of marked) {
          const value = tile.getAttribute('aria-current')
          if (tile.tagName === 'BUTTON') expect(value, at).toBe('true')
          else expect(['page', 'true'], at).toContain(value)
        }
        const current = marked[0]?.getAttribute('data-section') ?? null
        for (const section of opening()) {
          openLevel(section)
          const rows = [...level()!.querySelectorAll('[aria-current]')]
          if (section !== current) expect(rows, `${at}, ${section}`).toEqual([])
          expect(rows.length, `${at}, ${section}`).toBeLessThanOrEqual(1)
          for (const row of rows) {
            expect([row.tagName, row.getAttribute('aria-current')], at).toEqual(['A', 'page'])
            expect(row.closest('li')!.className.split(/\s+/), at).toContain('bg-[#fbfaf6]')
          }
          back()
        }
        cleanup()
      }
    }
  })
})

// ── Every link's address ───────────────────────────────────────────────────

/** Every link the sheet draws, at its top and then in each second level: its words and where it goes. */
function drawnLinks(): Array<[string, string | null]> {
  const links = (root: Element) => [...root.querySelectorAll('a')].map((a): [string, string | null] => [words(a), a.getAttribute('href')])
  const out = links(sheet())
  for (const section of opening()) {
    openLevel(section)
    out.push(...links(level()!))
    back()
  }
  return out
}

/** The same, as src/lib/nav.ts gives them for the person on the page with the switches as they stand. */
function modelLinks(person: NavPersona, pathname: string, next: [string, string] | null): Array<[string, string | null]> {
  const signedIn = person.user !== null
  const status = person.answers?.me.member.membership_status
  const joinSlot = signedIn ? (status === 'expired' ? 'renew' : status === 'none' ? 'joinLca' : null) : undefined
  const model = navSheet({ pathname, signedIn, joinSlot, person: person.holds ? { ...person.holds, hasChildren: false } : null }, FEATURES)
  const entry = (id: NavId) => navEntry(id, FEATURES)
  const out: Array<[string, string | null]> = []
  const link = (id: NavId) => {
    const e = entry(id)
    if (e.href !== null) out.push([e.newTab ? `${plainLabel(id)} (opens in a new tab)` : e.label, e.href])
  }
  // In the order the top draws them: the band, the next event, the tiles, the role rows and the More card.
  if (signedIn) {
    model.join.forEach(link)
    model.utilities.forEach(link)
  } else {
    model.utilities.forEach(link)
  }
  if (next) out.push(next)
  for (const section of model.sections) if (section.rows.length === 0) out.push([`${section.title} ${section.note}`, entry(section.section).href])
  model.roles.forEach(link)
  model.more.forEach(link)
  for (const section of model.sections) for (const row of section.rows) out.push([sheetRowLabel(row), entry(row.entry).href])
  return out
}

describe('every link\'s address', () => {
  const MIXES = [
    ['the a11y-on build\'s switches', {}],
    ['newTournaments, newNews and newClubs on', { newTournaments: true, newNews: true, newClubs: true }],
    ['newAbout and newNews on', { newAbout: true, newNews: true }],
    ['newMembership on', { newMembership: true }],
    ['myLcaRail on', { myLcaRail: true }],
  ] as const

  it.each(PERSONA_KEYS)('%s: is the address src/lib/nav.ts gives the link\'s words, with each mix of switches', (key) => {
    const person = navPersona(key)
    for (const [mix, switches] of MIXES) {
      Object.assign(flags, A11Y_ON, switches)
      draw('/', authOf(person))
      const nextCard = sheet().querySelector('[data-slot="menu-sheet-next"]')
      const next: [string, string] | null = nextCard ? [words(nextCard), nextCard.getAttribute('href')!] : null
      expect(drawnLinks(), `${person.title}, ${mix}`).toEqual(modelLinks(person, '/', next))
      cleanup()
    }
  })

  it('sends Log in to /login, Join LCA and Renew to /membership, My LCA to /dashboard, My registrations to its part of it, and the one link out of the site to the Facebook page', () => {
    draw('/')
    const links = new Map(drawnLinks())
    expect(links.get('Log in')).toBe('/login')
    expect(links.get('Join LCA')).toBe('/membership')
    expect(links.get('LCA on Facebook (opens in a new tab)')).toBe(FACEBOOK_URL)
    expect([...links.values()].filter((href) => !href!.startsWith('/'))).toEqual([FACEBOOK_URL])
    cleanup()
    draw('/', authOf(navPersona('expired-member')))
    const theirs = new Map(drawnLinks())
    expect(theirs.get('My LCA')).toBe('/dashboard')
    expect(theirs.get('My registrations')).toBe('/dashboard#registrations')
    expect(theirs.get('Renew')).toBe('/membership')
    expect(theirs.has('Log in')).toBe(false)
    expect(theirs.has('Join LCA')).toBe(false)
  })
})

// ── Opening again ──────────────────────────────────────────────────────────

describe('the sheet opening again', () => {
  it('is at its top after the page changed while it was closed, the new page\'s tile marked, never the level left open before', async () => {
    draw('/tournaments')
    openLevel('about')
    fireEvent.keyDown(sheet(), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Go to the clubs page' }))
    expect(where()).toBe('/clubs')
    fireEvent.click(opener())
    await screen.findByRole('dialog', { name: 'Menu' })
    expect(level()).toBeNull()
    expect(markedIn(sheet())).toEqual(['Clubs true'])
    openLevel('clubs')
    expect(markedIn(level()!)).toEqual(['All of Clubs page'])
  })
})

// ── While the sign-in context is still read ────────────────────────────────

describe('while the sign-in context is still read', () => {
  /** The account card's words for the membership, and its Join slot. */
  const membership = () => [
    words(sheet().querySelector('[data-slot="menu-sheet-membership"]')) || null,
    words(sheet().querySelector('[data-slot="menu-sheet-join"]')) || null,
  ]
  const quick = () => [...sheet().querySelectorAll('[data-slot="menu-sheet-account"] .grid > a')].map(words)

  it.each(['expired-member', 'parent', 'active-member'] as const)('gives %s My LCA and My registrations, and no membership words or Join slot while the member is read, then those their status gives', (key) => {
    const person = navPersona(key)
    const status = person.answers!.me.member.membership_status
    draw('/', authOf(person, { memberLoading: true }))
    expect(quick()).toEqual(['My LCA', 'My registrations'])
    expect(membership()).toEqual([null, null])
    cleanup()
    draw('/', authOf(person))
    expect(quick()).toEqual(['My LCA', 'My registrations'])
    const [line, join] = membership()
    expect(line).toMatch(status === 'expired' ? /^Membership ended$/ : /^Membership active through /)
    expect(join).toBe(status === 'expired' ? 'Renew' : null)
  })

  it('gives Join LCA and Log in, and no account card, role rows or Log out, while the sign-in itself is read', () => {
    draw('/', authOf(navPersona('admin'), { loading: true }))
    expect([...sheet().querySelectorAll('[data-slot="menu-sheet-buttons"] > *')].map(words)).toEqual(['Join LCA', 'Log in'])
    expect(sheet().querySelector('[data-slot="menu-sheet-account"]')).toBeNull()
    expect(sheet().querySelector('[data-slot="menu-sheet-roles"]')).toBeNull()
    expect(inSheet().queryByRole('button', { name: 'Log out' })).toBeNull()
  })
})

// ── The browser bar's colour ───────────────────────────────────────────────

describe('the theme switch in the sheet', () => {
  /** The browser bar's colour the choice sets: the one theme-color meta it owns, or none. */
  const barColour = () => document.head.querySelector(`meta[name="theme-color"][${THEME_COLOR_ATTRIBUTE}]`)?.getAttribute('content') ?? null

  it('sets the browser bar\'s colour as the footer\'s control does: the dark ground for Dark, the navy for Light, and the device\'s own for System', () => {
    draw('/')
    const group = inSheet().getByRole('group', { name: 'Appearance' })
    fireEvent.click(within(group).getByRole('button', { name: 'Dark' }))
    expect(barColour()).toBe(THEME_COLOR_DARK)
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    fireEvent.click(within(group).getByRole('button', { name: 'Light' }))
    expect(barColour()).toBe(THEME_COLOR_LIGHT)
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    // The choice is kept for the next page, as the footer's is, and System by keeping nothing.
    expect(window.localStorage.getItem('lca-appearance')).toBe('light')
    fireEvent.click(within(group).getByRole('button', { name: 'System' }))
    expect(barColour()).toBeNull()
    expect(window.localStorage.getItem('lca-appearance')).toBeNull()
  })
})
