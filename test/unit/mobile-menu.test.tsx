// @vitest-environment jsdom
//
// The Menu sheet, src/components/layout/MobileMenu.tsx, in its tiles design
// (decision 118), drawn open under a router and a sign-in context, with the
// switches it reads set through a mocked FEATURES:
//
// - what it holds, in order, for each of the twelve people of
//   test/unit/fixtures/navPersonas.ts, every label from src/lib/nav.ts, with
//   the a11y-on build's switches, with newTournaments, newNews and newClubs
//   on, and with myLcaRail on, equal to navSheet's each time: the band's two
//   buttons (Join LCA in gold and Log in, or the account card's My LCA and
//   My registrations), the six tiles with their titles and lines, the role
//   rows, the More card and, for someone signed in, Log out at its foot;
// - the tiles: six, two to a row, each an icon from the site's icon set, its
//   title and its line; Tournaments, Clubs and About buttons that open a
//   second level, the other three links to their pages; the tile of the
//   section the page is in marked current;
// - the second levels: Back, focused as a level opens, the section's title
//   and line, its rows with "All of" the section first, the row of the page
//   itself marked "You are here" and aria-current="page"; Back to the top
//   with the focus on the tile that opened the level; each opening of the
//   sheet at its top;
// - the account card for someone signed in: the round mark with the letters
//   of the member's name, never their name or email in words, "Your
//   account", the membership words for an active member (through the end
//   date with its weekday), an ended one (with Renew) and none yet (with
//   Join LCA), and no words while the member is read;
// - Your next event: the soonest entry still on, with its date and town, a
//   link to the event; none for an entry withdrawn, waitlisted or past, and
//   none for someone signed out;
// - a dialog named Menu with no description and no warning about one; its
//   one close control, the icon button "Close menu", first in it and focused
//   as it opens, the word Close nowhere in it; Esc, the close control and the
//   scrim each closing it, the bar told and the focus handed to the button
//   that opened it, from either level, both moves of the focus made without
//   scrolling the page; a row followed closing it;
// - Donate asking the bar for its donation dialog with newMembership off,
//   and a link to /give with it on; Log in handing /login the page;
// - LCA on Facebook in a new tab, with noopener noreferrer, the external
//   link icon in place of the arrow its label ends with, and "opens in a new
//   tab" for a screen reader; Contact and Website help on the site;
// - the theme switch: the footer's control in its compact segmented form,
//   with a label id of its own, the new footer's another again, and a pick
//   in one shown in the other;
// - every control inside the ScrollPanel region but the close control, the
//   rings drawn inside the region and inside a card's rows, the two shapes'
//   classes, and data-ring-ground="light" on the sheet, "navy" on its band.
//
// The focus trap and the scroll are the browser's to prove
// (test/a11y/nav.spec.ts); the bars that open the sheet are
// test/unit/mobile-app-bar.test.tsx and test/unit/tablet-header.test.tsx,
// and the plain functions the account card and the next event read are
// test/unit/menu-sheet-parts.test.ts.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { User } from '@supabase/supabase-js'
import { useRef, useState } from 'react'
import { MemoryRouter, Route, Routes, useLocation, type InitialEntry } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { ApiRegistration } from '@/lib/api'
import type { JoinSlot, NavSheet } from '@/lib/nav'
import { PERSONA_KEYS, navPersona, navPersonas, type NavPersona } from './fixtures/navPersonas'
import { parseRules, read } from './helpers/cssTokens'

/**
 * The switches the sheet reads; each test starts from the a11y-on build's (test/a11y/global-setup.ts), but for mailOnePage,
 * which ships on and is held off here, so the sheet's role rows are read as they are with it off; the cases that name
 * mailOnePage turn it on.
 */
const A11Y_ON = {
  mailOnePage: false,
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
  instagram: false,
}
const flags = vi.hoisted(() => ({
  mailOnePage: false,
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
  instagram: false,
}))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  const switched = Object.fromEntries(
    Object.keys(flags).map((name) => [name, { get: () => flags[name as keyof typeof flags], enumerable: true }]),
  )
  return { ...real, FEATURES: Object.defineProperties({ ...real.DECLARED_SWITCHES, homeV2: false, navyFamily: false }, switched) }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const { MobileMenu } = await import('@/components/layout/MobileMenu')
const { Footer } = await import('@/components/layout/Footer')
const { FEATURES } = await import('@/lib/features')
const { formatDate } = await import('@/lib/format')
const { FACEBOOK_URL, INSTAGRAM_URL, navLabel, navSheet, plainLabel, sheetRowLabel } = await import('@/lib/nav')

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

/** The Join slot a person's member status gives: Renew once expired, Join LCA with no membership, nothing otherwise. */
function slotOf(person: NavPersona): JoinSlot {
  const status = person.answers?.me.member.membership_status
  return status === 'expired' ? 'renew' : status === 'none' ? 'joinLca' : null
}

/** navSheet's sheet for a person on a page, with the switches as they stand. */
function modelFor(person: NavPersona, pathname: string): NavSheet {
  const signedIn = person.user !== null
  return navSheet(
    { pathname, signedIn, joinSlot: signedIn ? slotOf(person) : undefined, person: person.holds ? { ...person.holds, hasChildren: false } : null },
    FEATURES,
  )
}

/** The top level as navSheet gives it: the band, the tiles, the role rows and the More card, each label from src/lib/nav.ts. */
function modelTop(sheet: NavSheet): string[] {
  return [
    ...sheet.utilities.map(navLabel),
    ...sheet.join.map(navLabel),
    // The sections are rows, Champions after News, as the bar's row of sections has them.
    ...sheet.sections.flatMap((section) => (section.section === 'news' ? [section.title, 'State champions'] : [section.title])),
    ...sheet.roles.map(navLabel),
    ...sheet.more.map(plainLabel),
    ...sheet.controls.filter((id) => id === 'appearance').map(navLabel),
    ...sheet.logOut.map(navLabel),
  ]
}

/** Writes out where the page is and the page it was handed, as /login reads it. */
function Where() {
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from
  return <output data-testid="where">{`${location.pathname}${location.search}${location.hash} from ${from ?? 'nothing'}`}</output>
}

interface HarnessProps {
  shape: 'full' | 'drawer'
  onOpenChange: (open: boolean) => void
  onDonate: () => void
  withFooter: boolean
}

/** A bar's part: the button that opens the sheet, and the sheet, open to start with. */
function Harness({ shape, onOpenChange, onDonate, withFooter }: HarnessProps) {
  const [open, setOpen] = useState(true)
  const opener = useRef<HTMLButtonElement>(null)
  return (
    <>
      <button ref={opener} type="button" onClick={() => setOpen(true)}>
        Open the sheet
      </button>
      <MobileMenu
        open={open}
        onOpenChange={(next) => {
          onOpenChange(next)
          setOpen(next)
        }}
        shape={shape}
        id="fx-menu-sheet"
        returnFocus={() => opener.current}
        onDonate={onDonate}
      />
      {withFooter && <Footer />}
    </>
  )
}

interface Drawn {
  onOpenChange: ReturnType<typeof vi.fn<(open: boolean) => void>>
  onDonate: ReturnType<typeof vi.fn<() => void>>
}

function draw(path: InitialEntry = '/', auth: AuthContextValue = authOf(navPersona('signed-out')), options: Partial<Pick<HarnessProps, 'shape' | 'withFooter'>> = {}): Drawn {
  const onOpenChange = vi.fn<(open: boolean) => void>()
  const onDonate = vi.fn<() => void>()
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <Harness shape={options.shape ?? 'full'} onOpenChange={onOpenChange} onDonate={onDonate} withFooter={options.withFooter ?? false} />
        <Routes>
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  return { onOpenChange, onDonate }
}

const sheet = () => screen.getByRole('dialog', { name: 'Menu' })
const inSheet = () => within(sheet())
const where = () => screen.getByTestId('where').textContent
const opener = () => screen.getByRole('button', { name: 'Open the sheet', hidden: true })
const words = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
/** The seven section rows, top to bottom: the six sections, and Champions after News. */
const tiles = () => [...sheet().querySelectorAll<HTMLElement>('[data-slot="menu-sheet-row"][data-section]')]
const tileOf = (section: string) => sheet().querySelector<HTMLElement>(`[data-slot="menu-sheet-row"][data-section][data-section="${section}"]`)!
/** A row's words. */
const tileWords = (tile: Element) => [words(tile)]
/** The second level drawn, if one is. */
const level = () => sheet().querySelector<HTMLElement>('[data-slot="menu-sheet-level"]')
/** The rows of the second level drawn, by their words. */
const levelRows = () => [...level()!.querySelectorAll('[data-slot="menu-sheet-rows"] a')].map(words)
/** Opens a tile's second level. */
function openLevel(section: string): HTMLElement {
  fireEvent.click(tileOf(section))
  return level()!
}
/** A card's rows by their words. */
const cardRows = (slot: string) => [...sheet().querySelectorAll(`[data-slot="${slot}"] > li`)].map(words)

/** The top level as drawn: the band, the tiles, the role rows and the More card. */
function drawnTop(): string[] {
  const out: string[] = []
  out.push(...[...sheet().querySelectorAll('[data-slot="menu-sheet-buttons"] > a, [data-slot="menu-sheet-account"] .grid > a')].map(words))
  out.push(...[...sheet().querySelectorAll('[data-slot="menu-sheet-join"]')].map(words))
  out.push(...[...sheet().querySelectorAll('[data-slot="menu-sheet-sections"] > li')].map(words))
  out.push(...cardRows('menu-sheet-roles'))
  out.push(...cardRows('menu-sheet-more').map((row) => row.replace(/ \(opens in a new tab\)$/, '').replace(/^Appearance.*/, 'Appearance')))
  return out
}

const html = document.documentElement

beforeEach(() => {
  Object.assign(flags, A11Y_ON)
  window.localStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  html.classList.remove('dark')
  window.localStorage.clear()
})

// ── What it holds ──────────────────────────────────────────────────────────

describe('what the sheet holds, for each of the twelve people', () => {
  const MIXES = [
    ['the a11y-on build\'s switches', {}],
    ['newTournaments, newNews and newClubs on', { newTournaments: true, newNews: true, newClubs: true }],
    ['myLcaRail on', { myLcaRail: true }],
  ] as const

  it.each(PERSONA_KEYS)('%s: the band, the tiles, the role rows and the More card navSheet gives, in its order, with each mix of switches', (key) => {
    const person = navPersona(key)
    for (const [mix, switches] of MIXES) {
      Object.assign(flags, A11Y_ON, switches)
      draw('/', authOf(person))
      expect(drawnTop(), `${person.title}, ${mix}`).toEqual(modelTop(modelFor(person, '/')))
      cleanup()
    }
  })

  it.each(MIXES)('opens each second level on the rows navSheet gives, "All of" the section first, with %s', (_, switches) => {
    Object.assign(flags, A11Y_ON, switches)
    draw('/')
    const model = modelFor(navPersona('signed-out'), '/')
    for (const section of model.sections.filter((s) => s.rows.length > 0)) {
      openLevel(section.section)
      expect(levelRows(), section.section).toEqual(section.rows.map(sheetRowLabel))
      // About has no level (decision 125); the others open on "All of" their section.
      expect(levelRows()[0]).toBe(`All of ${section.title}`)
      fireEvent.click(inSheet().getByRole('button', { name: 'Back' }))
    }
    // This weekend, Results and Suggest a club wait for their switches.
    const all = model.sections.flatMap((s) => s.rows.map(sheetRowLabel))
    const waiting = ['This weekend', 'Results', 'Suggest a club']
    expect(all.filter((row) => waiting.includes(row))).toEqual('newClubs' in switches ? waiting : [])
  })

  it('draws an icon in the Results row\'s chip, so it does not read as an empty space', () => {
    flags.newNews = true
    draw('/')
    expect(sheet().querySelector('[data-slot="menu-sheet-results"] svg.lucide-trophy')).not.toBeNull()
  })

  it('gives a signed-out visitor Join LCA in gold and Log in outlined with its icon in the band, and no account card, role rows or Log out', () => {
    draw('/')
    const buttons = [...sheet().querySelectorAll<HTMLElement>('[data-slot="menu-sheet-buttons"] > a')]
    expect(buttons.map((el) => [words(el), el.getAttribute('data-variant'), el.getAttribute('href')])).toEqual([
      ['Join LCA', 'gold', '/membership'],
      ['Log in', null, '/login'],
    ])
    expect(buttons[1].querySelector('svg')!.getAttribute('class')).toContain('lucide-log-in')
    expect(buttons.every((el) => el.className.split(/\s+/).includes('h-[46px]'))).toBe(true)
    expect(sheet().querySelector('[data-slot="menu-sheet-account"]')).toBeNull()
    expect(sheet().querySelector('[data-slot="menu-sheet-roles"]')).toBeNull()
    expect(inSheet().queryByRole('button', { name: 'Log out' })).toBeNull()
    expect(cardRows('menu-sheet-more').at(-1)).toMatch(/^Appearance/)
  })

  it.each([
    ['active-member', []],
    ['director', ['Workspace']],
    ['regional-rep', ['Board inbox', 'My region’s clubs']],
    ['officer', ['Board inbox', 'Admin (view only)']],
    ['admin', ['Board inbox', 'Admin']],
  ] as const)('gives %s the account card\'s My LCA and My registrations, the role rows %j under Your tools, and Log out last in More', (key, roles) => {
    draw('/', authOf(navPersona(key)))
    const quick = [...sheet().querySelectorAll<HTMLElement>('[data-slot="menu-sheet-account"] .grid > a')]
    expect(quick.map((el) => [words(el), el.getAttribute('href')])).toEqual([
      ['My LCA', '/dashboard'],
      ['My registrations', '/dashboard#registrations'],
    ])
    expect(quick.map((el) => el.querySelector('svg')!.getAttribute('class'))).toEqual([expect.stringContaining('lucide-layout-dashboard'), expect.stringContaining('lucide-calendar')])
    expect(sheet().querySelector('[data-slot="menu-sheet-buttons"]')).toBeNull()
    expect(cardRows('menu-sheet-roles')).toEqual([...roles])
    if (roles.length > 0) expect(inSheet().getByRole('heading', { name: 'Your tools' })).toBeTruthy()
    else expect(inSheet().queryByRole('heading', { name: 'Your tools' })).toBeNull()
    const more = cardRows('menu-sheet-more')
    expect(more.at(-1)).toBe('Log out')
    expect(more.at(-2)).toMatch(/^Appearance/)
  })

  it('with mailOnePage on, draws no role rows for anyone: each is a row of Your tools on My LCA, and My LCA and Log out stay', () => {
    flags.mailOnePage = true
    for (const key of ['active-member', 'director', 'regional-rep', 'officer', 'admin'] as const) {
      draw('/', authOf(navPersona(key)))
      expect(sheet().querySelector('[data-slot="menu-sheet-roles"]'), key).toBeNull()
      const quick = [...sheet().querySelectorAll<HTMLElement>('[data-slot="menu-sheet-account"] .grid > a')]
      expect(quick.map((el) => words(el)), key).toEqual(['My LCA', 'My registrations'])
      expect(cardRows('menu-sheet-more').at(-1), key).toBe('Log out')
      cleanup()
    }
  })

  it('with myLcaRail on, keeps the Admin row alone among the role rows', () => {
    flags.myLcaRail = true
    const rows = (key: (typeof PERSONA_KEYS)[number]) => {
      draw('/', authOf(navPersona(key)))
      const out = cardRows('menu-sheet-roles')
      cleanup()
      return out
    }
    expect(rows('admin')).toEqual(['Admin'])
    expect(rows('officer')).toEqual(['Admin (view only)'])
    expect(rows('regional-rep')).toEqual([])
    expect(rows('director')).toEqual([])
  })

  it.each([
    ['signed-out', ['Join LCA']],
    ['active-member', ['My registrations']],
  ] as const)('in the drawer the tablet header opens, gives %s the band\'s buttons %j, leaving out what that header\'s row already holds, the button spanning the band', (key, buttons) => {
    draw('/', authOf(navPersona(key)), { shape: 'drawer' })
    const drawn = [...sheet().querySelectorAll<HTMLElement>('[data-slot="menu-sheet-buttons"] > a, [data-slot="menu-sheet-account"] .grid > a')]
    expect(drawn.map(words)).toEqual([...buttons])
    const grid = drawn[0].parentElement!
    expect(grid.className.split(/\s+/)).not.toContain('grid-cols-2')
    // The tiles are all there, Tournaments and Clubs included.
    expect(tiles()).toHaveLength(7)
  })

  it('names every person of the list, and each person in the list once', () => {
    expect(navPersonas().map((p) => p.key)).toEqual([...PERSONA_KEYS])
  })
})

// ── The section rows ───────────────────────────────────────────────────────

describe('the section rows', () => {
  it('are the six sections and State champions after News, rows of one card under Explore, each its title and a chevron, as the build spec describes', () => {
    draw('/')
    const explore = inSheet().getByRole('heading', { name: 'Explore' })
    const list = sheet().querySelector('[data-slot="menu-sheet-sections"]')!
    expect(list.closest('section')!.getAttribute('aria-labelledby')).toBe(explore.id)
    // One card of rows: no grid, no tiles, no icon chips.
    expect(list.className.split(/\s+/)).not.toContain('grid')
    expect(sheet().querySelectorAll('[data-slot="menu-sheet-tile"]')).toHaveLength(0)
    expect(tiles().map(tileWords)).toEqual([['Tournaments'], ['Clubs'], ['Scholastic'], ['News'], ['State champions'], ['Membership'], ['About LCA']])
    for (const row of tiles()) {
      expect(row.querySelector('svg.lucide-chevron-right'), words(row)).not.toBeNull()
      expect(row.querySelector('span[aria-hidden="true"]:not(:has(svg))'), words(row)).toBeNull()
      // 48 pixels tall at least, so well over the 44 a target needs.
      expect(row.className.split(/\s+/), words(row)).toContain('min-h-12')
      expect(row.getAttribute('data-ring'), words(row)).toBe('inset')
    }
  })

  it('opens a second level from Tournaments and Clubs, each a button, and goes straight to the page from the others, About\'s to Governance, and Champions to its page', () => {
    draw('/')
    expect(tiles().map((tile) => [tile.getAttribute('data-section'), tile.tagName, tile.getAttribute('href')])).toEqual([
      ['tournaments', 'BUTTON', null],
      ['clubs', 'BUTTON', null],
      ['scholastic', 'A', '/scholastic'],
      ['news', 'A', '/news'],
      ['champions', 'A', '/champions'],
      ['membership', 'A', '/membership'],
      ['about', 'A', '/governance/board'],
    ])
  })

  it.each([
    ['/tournaments', 'tournaments', 'true'],
    ['/tournaments/fx-t-open', 'tournaments', 'true'],
    ['/scanner', 'tournaments', 'true'],
    ['/clubs', 'clubs', 'true'],
    ['/scholastic', 'scholastic', 'page'],
    ['/SCHOLASTIC', 'scholastic', 'page'],
    ['/news/fx-post', 'news', 'page'],
    ['/champions', 'champions', 'page'],
    ['/membership', 'membership', 'page'],
    ['/donate', 'membership', 'true'],
    ['/governance/minutes', 'about', 'true'],
    ['/contact', 'about', 'true'],
    ['/', null, null],
    ['/dashboard', null, null],
  ] as const)('at %s marks the %s row, and it alone, as current (aria-current %s), on the card\'s second ground and in bold, never a ring', (path, section, mark) => {
    draw(path)
    const marked = tiles().filter((tile) => tile.hasAttribute('aria-current'))
    expect(marked.map((tile) => [tile.getAttribute('data-section'), tile.getAttribute('aria-current')])).toEqual(section ? [[section, mark]] : [])
    for (const row of tiles()) {
      const current = row === marked[0]
      const classes = row.className.split(/\s+/)
      expect(classes.includes('bg-surface-2') && classes.includes('font-semibold'), row.getAttribute('data-section')!).toBe(current)
      expect(row.className, row.getAttribute('data-section')!).not.toMatch(/(^|\s)ring-/)
    }
    // Its words are as before: the cue is the state and the ground, not more words.
    if (section) expect(tileWords(marked[0])[0]).toBe(section === 'about' ? 'About LCA' : section === 'champions' ? 'State champions' : navLabel(section))
  })

  it('closes the sheet when a tile that is a link is followed, and its page opens', async () => {
    const { onOpenChange } = draw('/')
    fireEvent.click(tileOf('news'))
    expect(where()).toBe('/news from nothing')
    expect(onOpenChange).toHaveBeenCalledWith(false)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})

// ── The second levels ──────────────────────────────────────────────────────

describe('the second levels', () => {
  it('opens on Back, focused without scrolling the page, the section\'s title as a heading over its line, and the rows in one card, the band\'s buttons and the tiles gone', async () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus')
    draw('/')
    expect(sheet().getAttribute('data-level')).toBe('top')
    const shown = openLevel('tournaments')
    expect(sheet().getAttribute('data-level')).toBe('tournaments')
    expect(shown.getAttribute('data-section')).toBe('tournaments')
    const back = within(shown).getByRole('button', { name: 'Back' })
    await waitFor(() => expect(document.activeElement).toBe(back))
    expect(focus.mock.contexts.flatMap((self, i) => (self === back ? [focus.mock.calls[i][0]] : []))).toEqual([{ preventScroll: true }])
    expect(back.querySelector('svg')!.getAttribute('class')).toContain('lucide-chevron-left')
    expect(back.className.split(/\s+/)).toContain('min-h-11')
    const heading = within(shown).getByRole('heading', { name: 'Tournaments' })
    expect(words(heading.nextElementSibling)).toBe('Calendar, map and results')
    const list = shown.querySelector('[data-slot="menu-sheet-rows"]')!
    expect(list.getAttribute('aria-labelledby')).toBe(heading.id)
    expect(levelRows()).toEqual(['All of Tournaments', 'Scoresheet scanner'])
    expect(tiles()).toEqual([])
    expect(sheet().querySelector('[data-slot="menu-sheet-band"]')).toBeNull()
    // A gold rule under the band's top row stands for the band's own while the level is shown.
    expect(sheet().querySelector('[data-slot="menu-sheet-bar"] > .bg-lca-gold')).not.toBeNull()
    // It swaps in with a short slide, which reduced motion turns off (src/index.css).
    expect(shown.className.split(/\s+/)).toEqual(expect.arrayContaining(['animate-in', 'slide-in-from-right-6']))
  })

  it.each(['tournaments', 'clubs'])('goes Back from %s to the top, with the focus on the tile that opened it', async (section) => {
    draw('/')
    openLevel(section)
    await waitFor(() => expect(document.activeElement).toBe(inSheet().getByRole('button', { name: 'Back' })))
    fireEvent.click(inSheet().getByRole('button', { name: 'Back' }))
    expect(level()).toBeNull()
    expect(sheet().getAttribute('data-level')).toBe('top')
    expect(tiles()).toHaveLength(7)
    await waitFor(() => expect(document.activeElement).toBe(tileOf(section)))
  })

  it.each([
    ['/tournaments', 'tournaments', 'All of Tournaments'],
    ['/scanner', 'tournaments', 'Scoresheet scanner'],
    ['/clubs', 'clubs', 'All of Clubs'],
  ] as const)('at %s marks the page\'s own row of the %s level, and it alone, "You are here" on its tint and aria-current="page"', (path, section, row) => {
    draw(path)
    openLevel(section)
    const marked = [...level()!.querySelectorAll('[aria-current]')]
    expect(marked.map((el) => [words(el.querySelector('span')), el.getAttribute('aria-current')])).toEqual([[row, 'page']])
    const item = marked[0].closest('li')!
    expect(item.className.split(/\s+/)).toEqual(expect.arrayContaining(['bg-[#fbfaf6]', 'dark:bg-raised']))
    const here = [...level()!.querySelectorAll('span')].filter((span) => span.textContent === 'You are here')
    expect(here).toHaveLength(1)
    expect(marked[0].contains(here[0])).toBe(true)
    // Beside the row's words, hidden from screen readers: the words alone are heard.
    expect(here[0].getAttribute('aria-hidden')).toBe('true')
    expect(here[0].className.split(/\s+/)).toEqual(expect.arrayContaining(['text-[13px]', 'font-semibold', 'text-[#866a1e]', 'dark:text-ink']))
    // Only the page's row has no chevron: the words stand in its place.
    expect(marked[0].querySelector('svg')).toBeNull()
    for (const other of [...level()!.querySelectorAll('[data-slot="menu-sheet-rows"] a')].filter((a) => a !== marked[0])) {
      expect(other.querySelector('svg.lucide-chevron-right')).not.toBeNull()
      expect(other.closest('li')!.className).not.toContain('bg-[#fbfaf6]')
    }
  })

  it.each(['/about', '/about/board', '/governance/board', '/governance/minutes', '/meeting', '/champions', '/contact'])('goes straight to Governance from the About tile, a link and not a button, current as before at %s', (path) => {
    const { onOpenChange } = draw(path)
    const tile = tileOf('about')
    expect(tile.tagName).toBe('A')
    expect(tile.getAttribute('href')).toBe('/governance/board')
    // On Champions' own page the Champions row is the marked one, and About's is not.
    expect(tile.getAttribute('aria-current')).toBe(path === '/champions' ? null : 'true')
    expect(tileWords(tile)).toEqual(['About LCA'])
    expect(sheet().getAttribute('data-level')).toBe('top')
    fireEvent.click(tile)
    expect(where()).toBe('/governance/board from nothing')
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it.each([
    ['/', 'tournaments'],
    ['/clubs', 'tournaments'],
    ['/governance/board', 'clubs'],
  ] as const)('at %s marks no row of the %s level, a section the page is not in', (path, section) => {
    draw(path)
    openLevel(section)
    expect(level()!.querySelectorAll('[aria-current]')).toHaveLength(0)
    expect(level()!.textContent).not.toContain('You are here')
  })

  it('closes when a row is followed, and the row\'s page opens', async () => {
    const { onOpenChange } = draw('/')
    openLevel('tournaments')
    fireEvent.click(inSheet().getByRole('link', { name: 'Scoresheet scanner' }))
    expect(where()).toBe('/scanner from nothing')
    expect(onOpenChange).toHaveBeenCalledWith(false)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('gives no focus back to the button that opened it when a row opens another page, which leaves it to that page\'s heading', async () => {
    draw('/')
    await waitFor(() => expect(document.activeElement).toBe(inSheet().getByRole('button', { name: 'Close menu' })))
    openLevel('tournaments')
    fireEvent.click(inSheet().getByRole('link', { name: 'Scoresheet scanner' }))
    expect(where()).toBe('/scanner from nothing')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    // No route focus is drawn here, so nothing takes it: the page's heading would (src/components/RouteFocus.tsx).
    expect(document.activeElement).toBe(document.body)
  })

  it('hands the focus back to the button that opened it when the row followed is the page already open', async () => {
    draw('/tournaments')
    await waitFor(() => expect(document.activeElement).toBe(inSheet().getByRole('button', { name: 'Close menu' })))
    openLevel('tournaments')
    fireEvent.click(inSheet().getByRole('link', { name: /^All of Tournaments/ }))
    expect(where()).toBe('/tournaments from nothing')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(opener()))
  })

  it('hands the focus back to the button that opened it when a row is pressed with a key held, which opens no page here', async () => {
    draw('/')
    await waitFor(() => expect(document.activeElement).toBe(inSheet().getByRole('button', { name: 'Close menu' })))
    openLevel('tournaments')
    fireEvent.click(inSheet().getByRole('link', { name: 'Scoresheet scanner' }), { ctrlKey: true })
    expect(where()).toBe('/ from nothing')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(opener()))
  })

  it('opens the sheet again at its top, whatever level was left open, and closes on Esc from a level with the focus on the button that opened it', async () => {
    const { onOpenChange } = draw('/tournaments')
    openLevel('clubs')
    await waitFor(() => expect(document.activeElement).toBe(inSheet().getByRole('button', { name: 'Back' })))
    fireEvent.keyDown(sheet(), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
    await waitFor(() => expect(document.activeElement).toBe(opener()))
    fireEvent.click(opener())
    await screen.findByRole('dialog', { name: 'Menu' })
    expect(level()).toBeNull()
    expect(sheet().getAttribute('data-level')).toBe('top')
    expect(tiles()).toHaveLength(7)
    await waitFor(() => expect(document.activeElement).toBe(inSheet().getByRole('button', { name: 'Close menu' })))
  })
})

// ── The account card ───────────────────────────────────────────────────────

describe('the account card', () => {
  const card = () => sheet().querySelector<HTMLElement>('[data-slot="menu-sheet-account"]')!
  const line = () => sheet().querySelector<HTMLElement>('[data-slot="menu-sheet-membership"]')

  it.each(['active-member', 'renews-soon', 'parent', 'admin'] as const)('for %s says "Your account" and the membership is active through its end date, with its weekday and year', (key) => {
    const person = navPersona(key)
    draw('/', authOf(person))
    const expiry = person.answers!.me.member.membership_expiry!
    expect(within(card()).getByText('Your account')).toBeTruthy()
    expect(words(line())).toBe(`Membership active through ${formatDate(expiry, { year: true })}`)
    expect(words(line())).toMatch(/through (Sun|Mon|Tue|Wed|Thu|Fri|Sat), [A-Z][a-z]{2} \d{1,2}, \d{4}$/)
    expect(line()!.getAttribute('data-state')).toBe('active')
    expect(sheet().querySelector('[data-slot="menu-sheet-join"]')).toBeNull()
  })

  it('for a member whose membership has ended says so, with Renew beside it, to the guided renewal (joinPath on)', () => {
    draw('/', authOf(navPersona('expired-member')))
    expect(words(line())).toBe('Membership ended')
    expect(line()!.getAttribute('data-state')).toBe('ended')
    const join = sheet().querySelector<HTMLElement>('[data-slot="menu-sheet-join"]')!
    expect([words(join), join.getAttribute('href')]).toEqual(['Renew', '/renew'])
    expect(join.className.split(/\s+/)).toEqual(expect.arrayContaining(['min-h-11', 'text-lca-gold', 'underline']))
  })

  it('for someone with no membership yet says so, with Join LCA beside it, to the membership page', () => {
    const person = navPersona('active-member')
    const member = { ...person.answers!.me.member, membership_status: 'none' as const, membership_expiry: null }
    draw('/', authOf(person, { member }))
    expect(words(line())).toBe('No membership yet')
    expect(line()!.getAttribute('data-state')).toBe('none')
    const join = sheet().querySelector<HTMLElement>('[data-slot="menu-sheet-join"]')!
    expect([words(join), join.getAttribute('href')]).toEqual(['Join LCA', '/membership'])
  })

  it('says nothing of the membership while the member is read, rather than a wrong line', () => {
    draw('/', authOf(navPersona('expired-member'), { memberLoading: true }))
    expect(within(card()).getByText('Your account')).toBeTruthy()
    expect(line()).toBeNull()
    expect(sheet().querySelector('[data-slot="menu-sheet-join"]')).toBeNull()
  })

  it('draws the letters of the member\'s name in its gold round mark, hidden from screen readers, and never the name or the email in words', () => {
    for (const key of ['active-member', 'everything', 'admin'] as const) {
      const person = navPersona(key)
      draw('/', authOf(person))
      const mark = sheet().querySelector<HTMLElement>('[data-slot="menu-sheet-avatar"]')!
      const [first, last] = person.user!.fullName.split(' ')
      expect(mark.textContent).toBe(`${first[0]}${last[0]}`)
      expect(mark.getAttribute('aria-hidden')).toBe('true')
      expect(mark.className.split(/\s+/)).toEqual(expect.arrayContaining(['rounded-full', 'bg-lca-gold', 'size-11']))
      expect(sheet().textContent).not.toContain(person.user!.email)
      expect(sheet().textContent).not.toContain(person.user!.fullName)
      expect(sheet().textContent).not.toContain(last)
      cleanup()
    }
  })

  it('draws a person icon in the mark when the member has no name to take letters from', () => {
    const person = navPersona('active-member')
    draw('/', authOf(person, { member: { ...person.answers!.me.member, full_name: '', first_name: null, last_name: null } }))
    const mark = sheet().querySelector<HTMLElement>('[data-slot="menu-sheet-avatar"]')!
    expect(mark.textContent).toBe('')
    expect(mark.querySelector('svg')!.getAttribute('class')).toContain('lucide-user')
  })

  it('is drawn in place of Join LCA and Log in for someone signed in, and not while the sign-in itself is read', () => {
    draw('/', authOf(navPersona('admin'), { loading: true }))
    expect(sheet().querySelector('[data-slot="menu-sheet-account"]')).toBeNull()
    expect([...sheet().querySelectorAll('[data-slot="menu-sheet-buttons"] > a')].map(words)).toEqual(['Join LCA', 'Log in'])
  })
})

// ── Your next event ────────────────────────────────────────────────────────

describe('your next event', () => {
  const card = () => sheet().querySelector<HTMLElement>('[data-slot="menu-sheet-next"]')
  const TODAY = new Date()
  /** An entry still on for an event the given number of days from today. */
  function entry(id: string, name: string, inDays: number, place: string | null, more: Partial<ApiRegistration> = {}): ApiRegistration {
    const day = new Date(TODAY.getTime() + inDays * 86_400_000)
    const date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
    return {
      id: `fx-r-${id}`,
      tournament_id: id,
      member_id: 'fx-m-p5',
      section: 'Open',
      payment_status: 'paid',
      registered_at: '2026-01-01 12:00:00',
      tournament_name: name,
      tournament_date: date,
      tournament_location: place ?? undefined,
      withdrawn_at: null,
      waitlisted_at: null,
      ...more,
    }
  }

  it('shows the parent\'s next event, a child\'s entry, under its heading: its name, its date with its weekday and its town, a link to the event', () => {
    const person = navPersona('parent')
    draw('/', authOf(person))
    const reg = person.answers!.me.registrations[0]
    const link = card()!
    expect(link.tagName).toBe('A')
    expect(link.getAttribute('href')).toBe(`/tournaments/${reg.tournament_id}`)
    expect(words(link)).toBe(`Fixture Fall Open ${formatDate(reg.tournament_date)} · Baton Rouge`)
    expect(formatDate(reg.tournament_date)).toMatch(/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat), /)
    const heading = inSheet().getByRole('heading', { name: 'Your next event' })
    expect(link.closest('section')!.getAttribute('aria-labelledby')).toBe(heading.id)
    // White, with a gold rule at its left.
    expect(link.className.split(/\s+/)).toEqual(expect.arrayContaining(['bg-surface', 'border-l-[3px]', 'border-l-lca-gold']))
    // Above the tiles.
    expect(link.compareDocumentPosition(tiles()[0]) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0)
  })

  it('takes the soonest entry still on, passing over one withdrawn, one waiting on the waitlist, one refunded and one past', () => {
    const registrations = [
      entry('fx-t-later', 'Later Open', 40, 'Lafayette, LA'),
      entry('fx-t-gone', 'Withdrawn Open', 2, 'Kenner, LA', { withdrawn_at: '2026-01-02 12:00:00' }),
      entry('fx-t-wait', 'Waitlist Open', 3, 'Kenner, LA', { waitlisted_at: '2026-01-02 12:00:00' }),
      entry('fx-t-back', 'Refunded Open', 4, 'Kenner, LA', { payment_status: 'refunded' }),
      entry('fx-t-past', 'Past Open', -3, 'Kenner, LA'),
      entry('fx-t-soon', 'Soon Open', 9, '1 Example Street, Houma, LA 70360', { payment_status: 'pending' }),
    ]
    draw('/', authOf(navPersona('active-member'), { registrations }))
    expect(card()!.getAttribute('href')).toBe('/tournaments/fx-t-soon')
    expect(words(card())).toBe(`Soon Open ${formatDate(registrations[5].tournament_date)} · Houma`)
  })

  it('shows the date alone where the event has no place on record', () => {
    const registrations = [entry('fx-t-soon', 'Soon Open', 9, null)]
    draw('/', authOf(navPersona('active-member'), { registrations }))
    expect(words(card())).toBe(`Soon Open ${formatDate(registrations[0].tournament_date)}`)
  })

  it.each([
    ['active-member, whose one entry is past', 'active-member', undefined],
    ['someone with no entries', 'admin', []],
    ['someone whose one entry is withdrawn', 'active-member', [entry('fx-t-gone', 'Withdrawn Open', 5, 'Kenner, LA', { withdrawn_at: '2026-01-02 12:00:00' })]],
  ] as const)('is not drawn for %s', (_, key, registrations) => {
    draw('/', authOf(navPersona(key), registrations ? { registrations: [...registrations] } : {}))
    expect(card()).toBeNull()
    expect(inSheet().queryByRole('heading', { name: 'Your next event' })).toBeNull()
  })

  it('is not drawn for someone signed out, nor while the sign-in is read', () => {
    draw('/', authOf(navPersona('signed-out'), { registrations: [entry('fx-t-soon', 'Soon Open', 9, 'Kenner, LA')] }))
    expect(card()).toBeNull()
    cleanup()
    draw('/', authOf(navPersona('parent'), { loading: true }))
    expect(card()).toBeNull()
  })

  it('closes the sheet when followed, and the event\'s page opens', async () => {
    const { onOpenChange } = draw('/', authOf(navPersona('parent')))
    fireEvent.click(card()!)
    expect(where()).toBe('/tournaments/fx-t-open from nothing')
    expect(onOpenChange).toHaveBeenCalledWith(false)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})

// ── Log out ────────────────────────────────────────────────────────────────

describe('Log out', () => {
  it('signs the person out as the My LCA menu does, closes the sheet and goes to the home page', async () => {
    const signOut = vi.fn(async () => {})
    const { onOpenChange } = draw('/clubs', authOf(navPersona('director'), { signOut }))
    const logOut = inSheet().getByRole('button', { name: 'Log out' })
    // The More card's last row.
    expect(logOut.closest('li')!.nextElementSibling).toBeNull()
    expect(logOut.closest('[data-slot="menu-sheet-more"]')).not.toBeNull()
    fireEvent.click(logOut)
    expect(onOpenChange).toHaveBeenCalledWith(false)
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(where()).toBe('/ from nothing'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})

// ── The dialog ─────────────────────────────────────────────────────────────

describe('the dialog', () => {
  it('is a modal dialog named Menu, with no description and no warning about one', () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const errored = vi.spyOn(console, 'error').mockImplementation(() => {})
    draw('/')
    // Modal: the page behind it is hidden from screen readers while it is open.
    expect(opener().closest('[aria-hidden="true"]')).not.toBeNull()
    expect(sheet().closest('[aria-hidden="true"]')).toBeNull()
    expect(sheet().hasAttribute('aria-describedby')).toBe(false)
    const said = [...warned.mock.calls, ...errored.mock.calls].map((call) => call.map(String).join(' '))
    expect(said.filter((line) => /Description|DialogTitle|aria-describedby/.test(line))).toEqual([])
    // The title is the word Menu, as the button that opens it says, for screen readers.
    expect(sheet().getAttribute('aria-labelledby')).toBeTruthy()
    const title = document.getElementById(sheet().getAttribute('aria-labelledby')!)!
    expect(title.textContent).toBe('Menu')
    expect(title.className.split(/\s+/)).toContain('sr-only')
  })

  it('has one close control, the icon button "Close menu", first in it, and puts the focus on it as it opens; the word Close is nowhere in the sheet', async () => {
    draw('/clubs', authOf(navPersona('everything')))
    const close = inSheet().getByRole('button', { name: 'Close menu' })
    expect(close.textContent).toBe('')
    expect(close.querySelector('svg')!.getAttribute('class')).toContain('lucide-x')
    expect(close.className.split(/\s+/)).toEqual(expect.arrayContaining(['size-11', 'rounded-[10px]']))
    const controls = [...sheet().querySelectorAll('a[href], button, [tabindex="0"]')]
    expect(controls[0]).toBe(close)
    expect(inSheet().getAllByRole('button', { name: /close/i })).toEqual([close])
    expect(sheet().textContent).not.toMatch(/\bClose\b/)
    await waitFor(() => expect(document.activeElement).toBe(close))
  })

  it('draws its band on the brand navy with a gold rule at its foot: the bar\'s own lockup: the rook mark, with empty words, beside the two-line name', () => {
    draw('/')
    const bar = sheet().querySelector<HTMLElement>('[data-slot="menu-sheet-bar"]')!
    const band = sheet().querySelector<HTMLElement>('[data-slot="menu-sheet-band"]')!
    for (const part of [bar, band]) {
      expect(part.className.split(/\s+/)).toContain('bg-(--color-brand-navy)')
      expect(part.getAttribute('data-ring-ground')).toBe('navy')
    }
    expect(band.className.split(/\s+/)).toEqual(expect.arrayContaining(['border-b-[3px]', 'border-lca-gold']))
    // The band reaches the window's top and keeps its words below a phone's status bar.
    expect(bar.className.split(/\s+/)).toContain('pt-[env(safe-area-inset-top)]')
    // The lockup of the app bar (src/components/layout/MobileAppBar.tsx), never the December 7 one: no full-colour logo, no gold capitals.
    expect(bar.querySelectorAll('[data-slot="lca-mark"]')).toHaveLength(1)
    expect(bar.querySelector('img[data-slot="lca-logo"]')).toBeNull()
    expect(bar.querySelector('.uppercase')).toBeNull()
    expect(words(bar)).toBe('Louisiana Chess Association')
  })

  it('moves the focus onto its close control as it opens, and back to the opener as it closes, each time without scrolling the page', async () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus')
    /** The options of every move of the focus onto an element. */
    const onto = (el: Element) => focus.mock.contexts.flatMap((self, i) => (self === el ? [focus.mock.calls[i][0]] : []))
    draw('/news')
    const close = inSheet().getByRole('button', { name: 'Close menu' })
    await waitFor(() => expect(document.activeElement).toBe(close))
    expect(onto(close).length).toBeGreaterThan(0)
    for (const options of onto(close)) expect(options).toEqual({ preventScroll: true })
    fireEvent.keyDown(sheet(), { key: 'Escape' })
    await waitFor(() => expect(document.activeElement).toBe(opener()))
    expect(onto(opener()).length).toBeGreaterThan(0)
    for (const options of onto(opener())) expect(options).toEqual({ preventScroll: true })
  })

  it.each([
    ['Esc', () => fireEvent.keyDown(sheet(), { key: 'Escape' })],
    ['the close control', () => fireEvent.click(inSheet().getByRole('button', { name: 'Close menu' }))],
  ])('closes on %s, tells the bar and hands the focus to the button that opened it', async (_, closeIt) => {
    const { onOpenChange } = draw('/news')
    await waitFor(() => expect(document.activeElement).toBe(inSheet().getByRole('button', { name: 'Close menu' })))
    closeIt()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(onOpenChange).toHaveBeenCalledWith(false)
    await waitFor(() => expect(document.activeElement).toBe(opener()))
  })

  it('closes on a press on the scrim, tells the bar and hands the focus to the button that opened it', async () => {
    const { onOpenChange } = draw('/news', undefined, { shape: 'drawer' })
    const scrim = document.querySelector('[data-slot="menu-sheet-scrim"]')!
    expect(scrim).not.toBeNull()
    expect(scrim.contains(sheet())).toBe(false)
    // The primitive listens for a press outside once the sheet has opened,
    // and closes on the click that ends a press on the scrim.
    await waitFor(() => expect(document.activeElement).toBe(inSheet().getByRole('button', { name: 'Close menu' })))
    await new Promise((settled) => setTimeout(settled, 0))
    fireEvent.pointerDown(scrim)
    fireEvent.click(scrim)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(onOpenChange).toHaveBeenCalledWith(false)
    await waitFor(() => expect(document.activeElement).toBe(opener()))
  })

  it('holds every control inside the ScrollPanel region but the close control above it, at either level', () => {
    draw('/', authOf(navPersona('admin')))
    const region = inSheet().getByRole('region', { name: 'Sections and links' })
    expect(region.getAttribute('data-slot')).toBe('scroll-panel')
    expect(region.getAttribute('tabindex')).toBe('0')
    const outside = () => [...sheet().querySelectorAll('a, button')].filter((el) => !region.contains(el))
    expect(outside()).toEqual([inSheet().getByRole('button', { name: 'Close menu' })])
    expect(sheet().querySelectorAll('a, button').length).toBeGreaterThan(15)
    openLevel('clubs')
    expect(outside()).toEqual([inSheet().getByRole('button', { name: 'Close menu' })])
  })

  it('draws its region\'s ring, and the ring of each row of a card, just inside it under the new look, by the two rules that set an offset of -3px', () => {
    // The region fills the sheet from edge to edge, and a row fills its rounded card, so a ring drawn outside either would be cut.
    const rules = parseRules(read('src/index.css')).filter((r) => r.decls.get('outline-offset') === '-3px')
    expect(rules.map((r) => r.selectors)).toEqual([
      [':root[data-look="new"] [data-slot="menu-sheet"] [data-slot="scroll-panel"]:focus-visible'],
      [':root[data-look="new"] [data-slot="menu-sheet"] [data-ring="inset"]:focus-visible'],
    ])
    draw('/', authOf(navPersona('admin')))
    const region = inSheet().getByRole('region', { name: 'Sections and links' })
    expect(region.matches('[data-slot="menu-sheet"] [data-slot="scroll-panel"]')).toBe(true)
    const rows = [...sheet().querySelectorAll('[data-slot="menu-sheet-more"] > li > a, [data-slot="menu-sheet-more"] > li > button, [data-slot="menu-sheet-roles"] > li > a')]
    expect(rows.length).toBeGreaterThan(5)
    for (const row of rows) expect(row.getAttribute('data-ring'), words(row)).toBe('inset')
    openLevel('clubs')
    for (const row of level()!.querySelectorAll('[data-slot="menu-sheet-rows"] a')) expect(row.getAttribute('data-ring')).toBe('inset')
  })

  it('makes every control at least 44 pixels high by its classes', () => {
    draw('/', authOf(navPersona('everything')))
    const tall = /(^|\s)(min-h-11|min-h-12|min-h-16|size-11|h-\[46px\]|min-h-\[104px\]|min-h-\[52px\])(\s|$)/
    const controls = [...sheet().querySelectorAll<HTMLElement>('a, button')]
    for (const el of controls) expect(el.className, `${el.tagName} ${words(el)}`).toMatch(tall)
  })

  it.each([
    ['full', ['inset-x-0', 'top-0', 'bottom-[var(--bottom-chrome-h,0px)]'], ['inset-0', 'w-[400px]', 'right-0', 'border-l']],
    ['drawer', ['inset-y-0', 'right-0', 'w-[400px]', 'max-w-full', 'border-l', 'border-hairline'], ['inset-0', 'bottom-[var(--bottom-chrome-h,0px)]']],
  ] as const)('takes the %s shape\'s classes, on the sheet\'s light ground with the look\'s own ring', (shape, has, hasNot) => {
    draw('/', undefined, { shape })
    const classes = sheet().className.split(/\s+/)
    expect(sheet().getAttribute('data-shape')).toBe(shape)
    expect(classes).toEqual(expect.arrayContaining(['fixed', 'z-50', 'flex', 'flex-col', 'bg-surface-2', 'text-ink', ...has]))
    for (const c of hasNot) expect(classes, c).not.toContain(c)
    expect(sheet().getAttribute('data-ring-ground')).toBe('light')
    expect(sheet().getAttribute('data-slot')).toBe('menu-sheet')
    expect(sheet().id).toBe('fx-menu-sheet')
  })

  it('keeps its words and controls inside a phone\'s safe area at the sides and the foot', () => {
    draw('/', authOf(navPersona('parent')))
    const gutter = ['pr-[max(1rem,env(safe-area-inset-right))]', 'pl-[max(1rem,env(safe-area-inset-left))]']
    const band = sheet().querySelector<HTMLElement>('[data-slot="menu-sheet-band"]')!
    expect(band.className.split(/\s+/)).toEqual(expect.arrayContaining(gutter))
    const body = band.nextElementSibling!
    expect(body.className.split(/\s+/)).toEqual(expect.arrayContaining([...gutter, 'pb-[max(1.5rem,env(safe-area-inset-bottom))]']))
    openLevel('tournaments')
    expect(level()!.className.split(/\s+/)).toEqual(expect.arrayContaining([...gutter, 'pb-[max(1.5rem,env(safe-area-inset-bottom))]']))
  })
})

// ── The More card ──────────────────────────────────────────────────────────

describe('Donate', () => {
  it('is the More card\'s first row, and with newMembership off closes the sheet and asks the bar for its donation dialog, leaving the focus where that dialog puts it', async () => {
    const { onOpenChange, onDonate } = draw('/news')
    // The bar's dialog, drawn once the sheet has closed, takes the focus, as
    // the donation dialog moves it to its first control when it opens.
    const dialogsFirst = document.body.appendChild(document.createElement('button'))
    dialogsFirst.textContent = 'The donation form'
    onDonate.mockImplementation(() => void setTimeout(() => dialogsFirst.focus(), 0))
    const donate = inSheet().getByRole('button', { name: 'Donate' })
    expect(donate.closest('li')).toBe(sheet().querySelector('[data-slot="menu-sheet-more"] > li'))
    expect(donate.querySelector('svg')!.getAttribute('class')).toContain('lucide-heart')
    fireEvent.click(donate)
    expect(onDonate).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenCalledWith(false)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await new Promise((settled) => setTimeout(settled, 10))
    expect(document.activeElement).toBe(dialogsFirst)
    expect(where()).toBe('/news from nothing')
    dialogsFirst.remove()
  })

  it('with newMembership off, gives the focus back to the button that opened the sheet while no dialog holds it, as before the dialog\'s code arrives or when it cannot be had', async () => {
    const { onDonate } = draw('/news')
    await waitFor(() => expect(document.activeElement).toBe(inSheet().getByRole('button', { name: 'Close menu' })))
    const donate = inSheet().getByRole('button', { name: 'Donate' })
    donate.focus()
    fireEvent.click(donate)
    expect(onDonate).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    // The Donate pressed went with the sheet; the focus is not left on the page's body.
    await waitFor(() => expect(document.activeElement).toBe(opener()))
  })

  it('with newMembership on, is a link to /give that closes the sheet and asks for no dialog', async () => {
    flags.newMembership = true
    const { onOpenChange, onDonate } = draw('/news')
    expect(inSheet().queryByRole('button', { name: 'Donate' })).toBeNull()
    const give = inSheet().getByRole('link', { name: 'Donate' })
    expect(give.getAttribute('href')).toBe('/give')
    fireEvent.click(give)
    expect(where()).toBe('/give from nothing')
    expect(onDonate).not.toHaveBeenCalled()
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})

describe('Log in', () => {
  it('hands /login the page the sheet was opened on, its query and its hash included', () => {
    draw('/tournaments?when=weekend#list')
    fireEvent.click(inSheet().getByRole('link', { name: 'Log in' }))
    expect(where()).toBe('/login from /tournaments?when=weekend#list')
  })

  it.each(['/login', '/forgot-password', '/reset-password'])('on %s hands on the page that page was handed, or nothing, never the page itself', (pathname) => {
    draw({ pathname, state: { from: '/clubs?region=north' } })
    fireEvent.click(inSheet().getByRole('link', { name: 'Log in' }))
    expect(where()).toBe('/login from /clubs?region=north')
    cleanup()
    draw(pathname)
    fireEvent.click(inSheet().getByRole('link', { name: 'Log in' }))
    expect(where()).toBe('/login from nothing')
  })
})

describe('the More card\'s links', () => {
  it('opens LCA on Facebook in a new tab, with noopener noreferrer, its mark at the start and the external link icon at the end, never the arrow as a glyph', () => {
    draw('/')
    const facebook = inSheet().getByRole('link', { name: 'LCA on Facebook (opens in a new tab)' })
    expect(facebook.getAttribute('href')).toBe(FACEBOOK_URL)
    expect(facebook.getAttribute('target')).toBe('_blank')
    expect(facebook.getAttribute('rel')).toBe('noopener noreferrer')
    const icons = [...facebook.querySelectorAll('svg')]
    expect(icons).toHaveLength(2)
    expect(icons[0].querySelector('path')).not.toBeNull()
    expect(icons[0].getAttribute('class')).toContain('text-facebook-link')
    expect(icons[1].getAttribute('class')).toContain('lucide-external-link')
    for (const icon of icons) expect(icon.closest('[aria-hidden="true"]') ?? icon.getAttribute('aria-hidden')).toBeTruthy()
    expect(sheet().textContent).not.toContain('↗')
  })

  it('opens Contact and Website help on the site, each with its icon and a chevron', () => {
    draw('/')
    const more = within(sheet().querySelector<HTMLElement>('[data-slot="menu-sheet-more"]')!)
    // CircleHelp is drawn by the icon set's question mark in a circle, whose class says so.
    for (const [name, href, icon] of [['Contact', '/contact', 'lucide-mail'], ['Website help', '/support', 'lucide-circle-question-mark']]) {
      const link = more.getByRole('link', { name })
      expect(link.getAttribute('href')).toBe(href)
      expect(link.hasAttribute('target')).toBe(false)
      const icons = [...link.querySelectorAll('svg')].map((svg) => svg.getAttribute('class'))
      expect(icons).toEqual([expect.stringContaining(icon), expect.stringContaining('lucide-chevron-right')])
    }
    expect(inSheet().getByRole('heading', { name: 'More' })).toBeTruthy()
  })

  it('adds LCA on Instagram under LCA on Facebook while the instagram switch is on, in a new tab', () => {
    flags.instagram = true
    draw('/')
    expect(cardRows('menu-sheet-more').slice(0, 6)).toEqual([
      'Donate',
      'Become a sponsor',
      'Contact',
      'Website help',
      'LCA on Facebook (opens in a new tab)',
      'LCA on Instagram (opens in a new tab)',
    ])
    const instagram = inSheet().getByRole('link', { name: 'LCA on Instagram (opens in a new tab)' })
    expect([instagram.getAttribute('href'), instagram.getAttribute('target')]).toEqual([INSTAGRAM_URL, '_blank'])
  })
})

// ── The theme switch ───────────────────────────────────────────────────────

describe('the theme switch in the sheet', () => {
  it('is the footer\'s control in its compact segmented form, each option 44 pixels high, the pressed one raised', () => {
    draw('/')
    const group = inSheet().getByRole('group', { name: 'Appearance' })
    expect(group.getAttribute('data-slot')).toBe('appearance-segments')
    expect(group.className.split(/\s+/)).toEqual(expect.arrayContaining(['rounded-xl', 'bg-surface-2', 'p-[3px]']))
    const options = within(group).getAllByRole('button')
    expect(options.map(words)).toEqual(['System', 'Light', 'Dark'])
    for (const option of options) expect(option.className.split(/\s+/)).toContain('min-h-11')
    const pressed = options.filter((o) => o.getAttribute('aria-pressed') === 'true')
    expect(pressed.map(words)).toEqual(['System'])
    expect(pressed[0].className.split(/\s+/)).toEqual(expect.arrayContaining(['bg-surface', 'font-semibold']))
    // The row's icon beside the word, hidden from screen readers.
    const label = document.getElementById(group.getAttribute('aria-labelledby')!)!
    expect(words(label)).toBe('Appearance')
    expect(label.querySelector('[aria-hidden="true"] svg')!.getAttribute('class')).toContain('lucide-sun-moon')
  })

  it('has a label id of its own, the new footer\'s another of its own, no id twice on the page, and a pick in one shown in the other', () => {
    draw('/', undefined, { withFooter: true })
    // While the sheet is open, the page behind it is hidden from screen readers: one group named Appearance is found.
    const own = inSheet().getByRole('group', { name: 'Appearance' })
    expect(screen.getAllByRole('group', { name: 'Appearance' })).toEqual([own])
    const both = screen.getAllByRole('group', { name: 'Appearance', hidden: true })
    expect(both).toHaveLength(2)
    const [footer] = both.filter((group) => group !== own)
    const footerLabel = footer.getAttribute('aria-labelledby')!
    expect(footerLabel).not.toBe('appearance-label')
    expect(document.getElementById('appearance-label')).toBeNull()
    const ownLabel = own.getAttribute('aria-labelledby')!
    expect(ownLabel).not.toBe('appearance-label')
    expect(ownLabel).not.toBe(footerLabel)
    expect(sheet().contains(document.getElementById(ownLabel))).toBe(true)
    const ids = [...document.querySelectorAll('[id]')].map((el) => el.id)
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
    // On the sheet's light card: no white words or lines of the footer's navy.
    for (const el of [document.getElementById(ownLabel)!, ...within(own).getAllByRole('button')]) {
      expect(el.className, el.textContent ?? '').not.toMatch(/white/)
    }
    // A pick in the sheet shows in the footer, and back.
    fireEvent.click(within(own).getByRole('button', { name: 'Dark' }))
    expect(within(footer).getByRole('button', { name: 'Dark', hidden: true }).getAttribute('aria-pressed')).toBe('true')
    expect(html.classList.contains('dark')).toBe(true)
    fireEvent.click(within(footer).getByRole('button', { name: 'System', hidden: true }))
    expect(within(own).getByRole('button', { name: 'System' }).getAttribute('aria-pressed')).toBe('true')
    expect(within(own).getByRole('button', { name: 'Dark' }).getAttribute('aria-pressed')).toBe('false')
  })
})
