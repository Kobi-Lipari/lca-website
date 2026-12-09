// @vitest-environment jsdom
//
// The new footer (WS02 step 8), src/components/layout/SiteFooter.tsx, drawn
// as the page frame draws it with the chrome on, under a router and a
// sign-in context, with the switches it reads set through a mocked FEATURES
// and the window's width given through a stand-in for matchMedia, which
// jsdom lacks:
//
// - the four columns, Play, Community, Governance and Contact, each a nav
//   named by its heading, in the model's order, and every link and button
//   of the footer an entry of src/lib/nav.ts by id, its words and its
//   address the entry's, in four mixes of the switches: every switch off;
//   newAbout on; newNews on; and newTournaments, newNews and newClubs on.
//   Calendar, Results and Suggest a club are drawn only with their
//   switches; Board & Regions, Bylaws & Rules and Minutes open the About
//   page's tabs with newAbout, each once, in the About LCA column; and
//   State Champions moves with newNews. Donate is a link to /give with
//   newMembership on;
// - no label twice in the footer: since the chrome design review that
//   followed decision 118 the trust line repeats no link of the columns and
//   the Contact column no longer holds Donate, so no link or button of the
//   footer shares its words with another, and Donate is drawn once, as the
//   brand block's button, in no column;
// - one label per destination: Board & Regions, Bylaws & Rules, Minutes,
//   State Champions, Scholastic and Contact read the same in the footer as
//   in the new header and its About menu, and in the Menu sheet;
// - the brand block, never folded: the rook mark (LcaMark), as the header
//   draws it, at 44 pixels, hidden from screen readers and in the footer's
//   white on the navy with no colour of its own and no plate, and no
//   official logo or image anywhere in the footer, since the chrome design
//   review that followed decision 118; the name in words, the decided
//   board's sentence, and the join slot by the header's rule: Join LCA signed out,
//   Join LCA for a member with no membership, Renew once one has expired,
//   and nothing for an active member or while the member loads;
// - the trust line, a list named About this site: its facts, no link since
//   the chrome design review that followed decision 118 (Bylaws & Rules and
//   Minutes are the About LCA column's), and "Site last updated" with the
//   build's date read from the page's
//   build-date meta, put into the head here and taken out after: a made-up
//   instant gives its Louisiana day with its weekday and year, in a time
//   element whose dateTime is the instant, the evening before in Louisiana
//   for a small hour of the morning in UTC; a meta that holds no instant,
//   or none at all, gives no item; the dots between the items drawn from
//   1024 pixels up, hidden from screen readers, and none below (WS02 step 9);
// - the fold: below 768 pixels, and where the width cannot be asked, each
//   heading holds a button with aria-expanded naming its list with
//   aria-controls, every list closed and hidden at first (Contact started
//   open until the chrome design review that followed decision 118), each
//   its own switch, the chevron with no transition; from 768 up plain headings
//   over every list, in the gold the guard allows on navy;
// - the layout around the fold, chosen from the same widths: the phone's
//   wherever the columns fold, one part under another; the tablet's from
//   768 pixels, the brand block across two columns over the four; and the
//   desktop's from 1024, the five parts in one row; and no class in the
//   footer's file that asks the stylesheet for a width, since the
//   stylesheet's breakpoints are rem and move with the browser's font size,
//   which would part the layout from the fold;
// - the theme switch: today's control with a label id of its own, never
//   appearance-label, and a pick in it shown in another control drawn
//   beside it;
// - Donate, the brand block's button alone: the donation dialog, its code
//   fetched through one lazy import, the focus back on Donate when it
//   closes; with newMembership on, the one link to /give;
// - the footer itself: one footer, data-slot site-footer, the navy ring
//   ground, the brand navy through its variable and no band class, the gold
//   line along its top and no padding class of its own, the room under it
//   being the dock's (src/index.css).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { User } from '@supabase/supabase-js'
import { MemoryRouter } from 'react-router-dom'
import ts from 'typescript'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiMember } from '@/areas/membership/api'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { NavId } from '@/lib/nav'

const OFF = { newLook: true, newNav: true, newMembership: false, newAbout: false, newNews: false, newTournaments: false, newClubs: false, myLcaRail: false }
const flags = vi.hoisted(() => ({ newLook: true, newNav: true, newMembership: false, newAbout: false, newNews: false, newTournaments: false, newClubs: false, myLcaRail: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  const switched = Object.fromEntries(
    Object.keys(flags).map((name) => [name, { get: () => flags[name as keyof typeof flags], enumerable: true }]),
  )
  return { ...real, FEATURES: Object.defineProperties({ ...real.FEATURES }, switched) }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
/** How many times the donation dialog is drawn, to show it is the one the header uses. */
const dialogs = vi.hoisted(() => ({ drawn: 0 }))
vi.mock('@/components/DonateButton', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/components/DonateButton')>()
  return {
    ...real,
    DonateDialog: (props: Parameters<typeof real.DonateDialog>[0]) => {
      dialogs.drawn += 1
      return <real.DonateDialog {...props} />
    },
  }
})

const { SiteFooter } = await import('@/components/layout/SiteFooter')
const { SiteHeader } = await import('@/components/layout/SiteHeader')
const { MobileMenu } = await import('@/components/layout/MobileMenu')
const { AppearanceControl } = await import('@/components/AppearanceControl')
const { lastUpdated } = await import('@/components/layout/footerParts')
const { FOOTER_BRAND_ACTIONS, TRUST_LINE_LINKS, footerColumns, navEntry, navLabel } = await import('@/lib/nav')

const ROOT = join(__dirname, '../..')
const DIALOG = 'Support the Louisiana Chess Association'
const SENTENCE = 'Tournaments, clubs and scholastic chess across the state, run by volunteers.'

/** A visitor as the footer reads one: signed out, or signed in with a member's status. */
function visitor(signed: { status?: ApiMember['membership_status']; memberLoading?: boolean } | null = null): AuthContextValue {
  return {
    user: signed ? ({ id: 'fx-m-footer' } as User) : null,
    session: null,
    member: signed?.status ? ({ id: 'fx-m-footer', membership_status: signed.status, membership_expiry: '2027-06-30' } as ApiMember) : null,
    role: 'member',
    seats: [],
    managedClubs: [],
    isBoardMember: false,
    assuranceLevel: signed ? 'aal1' : null,
    mfaRequired: false,
    directedTournaments: [],
    directedTournamentIds: [],
    loading: false,
    memberLoading: signed?.memberLoading ?? false,
    signOut: async () => {},
  } as unknown as AuthContextValue
}

/** A stand-in for matchMedia at a width, which answers min-width queries as a browser does, or no matchMedia at all. */
function stubWidth(width: number | null) {
  if (width === null) {
    vi.stubGlobal('matchMedia', undefined)
    return
  }
  vi.stubGlobal('matchMedia', (query: string) => {
    const m = /^\(min-width: ([\d.]+)px\)$/.exec(query.trim())
    return { matches: m ? width >= Number(m[1]) : false, media: query, addEventListener: () => {}, removeEventListener: () => {} }
  })
}

function draw(auth: AuthContextValue = visitor(), path = '/') {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <SiteFooter />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

const footer = () => screen.getByRole('contentinfo')
/** The footer's columns: each nav, by its heading's words. */
const columns = () => within(footer()).getAllByRole('navigation', { hidden: true })
/** Every link and button of the footer, as its words and its address, hidden ones included: a closed column's links are in the page. */
function controls(): Array<{ words: string; href: string | null; tag: string }> {
  return [...footer().querySelectorAll('a, button')]
    .filter((el) => !el.closest('[role="group"]'))
    .map((el) => ({ words: el.textContent ?? '', href: el.getAttribute('href'), tag: el.tagName }))
}
/** What the model says one entry is drawn as: its words, and its address or none. */
const asEntry = (id: NavId) => {
  const entry = navEntry(id)
  return { words: entry.label, href: entry.href, tag: entry.href === null ? 'BUTTON' : 'A' }
}

/** The build's date as the plugin writes it into the page, put into the head and taken out after. */
function plantBuildDate(content: string) {
  const meta = document.createElement('meta')
  meta.setAttribute('name', 'build-date')
  meta.setAttribute('content', content)
  document.head.append(meta)
  return meta
}

beforeEach(() => {
  Object.assign(flags, OFF)
  dialogs.drawn = 0
  stubWidth(1280)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  for (const meta of document.head.querySelectorAll('meta[name="build-date"]')) meta.remove()
  document.documentElement.className = ''
  window.localStorage.clear()
})

// ── The footer itself ──────────────────────────────────────────────────────

describe('the footer', () => {
  it('is one footer, the page\'s contentinfo, with its slot, the navy ring ground, the brand navy through its variable, the gold line along its top and no padding of its own', () => {
    const { container } = draw()
    expect(container.querySelectorAll('footer')).toHaveLength(1)
    expect(footer().getAttribute('data-slot')).toBe('site-footer')
    expect(footer().getAttribute('data-ring-ground')).toBe('navy')
    const classes = footer().className.split(/\s+/)
    expect(classes).toEqual(expect.arrayContaining(['border-t-[3px]', 'border-lca-gold', 'bg-(--color-brand-navy)', 'text-white', 'print:hidden']))
    // The room under its last line is the dock's, the footer's own bottom padding in src/index.css, so no class pads it.
    expect(classes.filter((c) => /^(?:[a-z-]+:)?p[btlrxy]?-/.test(c))).toEqual([])
    // No navy band class and no data-ground on it or inside it, whose ring rule outranks a light surface's own.
    for (const el of [footer(), ...footer().querySelectorAll('*')]) {
      const own = (el.getAttribute('class') ?? '').split(/\s+/)
      expect(own.filter((c) => /(^|:)bg-(brand|lca)-navy\b|lca-navy/.test(c)), el.outerHTML.slice(0, 80)).toEqual([])
      expect(el.hasAttribute('data-ground')).toBe(false)
    }
  })
})

// ── The columns and their links ────────────────────────────────────────────

describe('the four columns and every link an entry by id', () => {
  /** The four mixes of the switches the footer's links read. */
  const MIXES = [
    ['every switch off', {}],
    ['newAbout on', { newAbout: true }],
    ['newNews on', { newNews: true }],
    ['newTournaments, newNews and newClubs on', { newTournaments: true, newNews: true, newClubs: true }],
  ] as const

  it.each(MIXES)('with %s: the model\'s four columns in its order, each a nav named by its heading, holding its live entries\' words and addresses and nothing else', (_mix, on) => {
    Object.assign(flags, on)
    draw()
    const model = footerColumns()
    expect(model.map((c) => c.title)).toEqual(['Play', 'Community', 'Governance', 'Contact'])
    const navs = columns()
    expect(navs.map((nav) => nav.getAttribute('aria-labelledby') && document.getElementById(nav.getAttribute('aria-labelledby')!)!.textContent)).toEqual(model.map((c) => c.title))
    model.forEach((column, i) => {
      const drawn = [...navs[i].querySelectorAll('li > a, li > button')].map((el) => ({ words: el.textContent ?? '', href: el.getAttribute('href'), tag: el.tagName }))
      expect(drawn, column.title).toEqual(column.links.map(asEntry))
      // Donate is the brand block's alone (the chrome design review that followed decision 118): in no column, in the navigation model or as drawn.
      expect(column.links, column.title).not.toContain('donate')
      expect(drawn.map((d) => d.words), column.title).not.toContain(navLabel('donate'))
    })
  })

  it('with every switch off: the links today\'s routes open, and no Calendar, Results or Suggest a club', () => {
    draw()
    const byWords = new Map(controls().map((c) => [c.words, c.href]))
    expect(byWords.get('Tournaments')).toBe('/tournaments')
    expect(byWords.get('State Champions')).toBe('/champions')
    expect(byWords.get('Club map')).toBe('/clubs#map')
    expect(byWords.get('List or update your club')).toBe('/contact?subject=club')
    expect(byWords.get('Board & Regions')).toBe('/governance/board')
    expect(byWords.get('Bylaws & Rules')).toBe('/governance/bylaws')
    expect(byWords.get('Minutes')).toBe('/governance/minutes')
    // No Governance link under the column's own title (decision 121).
    expect(byWords.has('Governance')).toBe(false)
    expect(byWords.get('LouisianaChess@gmail.com')).toBe('mailto:LouisianaChess@gmail.com')
    expect(byWords.get('Membership Help')).toBe('/contact?subject=membership')
    expect(byWords.get('Website Help')).toBe('/support')
    for (const later of ['Calendar', 'Results', 'Suggest a club']) expect(byWords.has(later), later).toBe(false)
  })

  it('with newAbout on: Board & Regions, Bylaws & Rules and Minutes open the About page\'s tabs, each once, in the Governance column, and the trust line holds no link', () => {
    flags.newAbout = true
    draw()
    const about = columns()[2]
    const trust = within(footer()).getByRole('list', { name: 'About this site' })
    for (const [words, href] of [['Board & Regions', '/about/board'], ['Bylaws & Rules', '/about/bylaws'], ['Minutes', '/about/minutes']] as const) {
      expect(within(about).getByRole('link', { name: words }).getAttribute('href'), words).toBe(href)
      expect(within(footer()).getAllByRole('link', { name: words }), words).toHaveLength(1)
    }
    expect(within(trust).queryAllByRole('link')).toEqual([])
    expect(within(footer()).getByRole('link', { name: 'State Champions' }).getAttribute('href')).toBe('/champions')
  })

  it('with newNews on: State Champions opens /about/champions and Results joins Play; the governance links stay at today\'s addresses', () => {
    flags.newNews = true
    draw()
    const play = columns()[0]
    expect(within(play).getByRole('link', { name: 'State Champions' }).getAttribute('href')).toBe('/about/champions')
    expect(within(play).getByRole('link', { name: 'Results' }).getAttribute('href')).toBe('/results')
    expect(within(play).queryByRole('link', { name: 'Calendar' })).toBeNull()
    expect(within(footer()).getAllByRole('link', { name: 'Minutes' }).map((a) => a.getAttribute('href'))).toEqual(['/governance/minutes'])
  })

  it('with newTournaments, newNews and newClubs on: Calendar and Results join Play, and Suggest a club joins Community, each where the model puts it', () => {
    Object.assign(flags, { newTournaments: true, newNews: true, newClubs: true })
    draw()
    const [play, community] = columns()
    expect(within(play).getByRole('link', { name: 'Calendar' }).getAttribute('href')).toBe('/tournaments?view=calendar')
    expect(within(play).getByRole('link', { name: 'Results' }).getAttribute('href')).toBe('/results')
    expect(within(community).getByRole('link', { name: 'Suggest a club' }).getAttribute('href')).toBe('/clubs/suggest')
  })

  it('every link and button of the footer is an entry by id: the columns\', the brand block\'s and the trust line\'s, and nothing else', () => {
    draw()
    const expected = [
      ...FOOTER_BRAND_ACTIONS.map(asEntry),
      ...footerColumns().flatMap((column) => column.links.map(asEntry)),
      ...TRUST_LINE_LINKS.map(asEntry),
    ]
    // At 1280 pixels no heading holds a button, so every control of the footer but the theme switch's is one of these.
    expect(controls()).toEqual(expected)
    // No label twice in the footer (the chrome design review that followed decision 118): every link and button has words
    // of its own, at every width, the fold buttons, which name their columns, left aside; Donate among them, once.
    for (const width of [1280, 768, 390, null]) {
      cleanup()
      stubWidth(width)
      draw()
      const words = [...footer().querySelectorAll('a, button')]
        .filter((el) => !el.closest('[role="group"]') && !el.closest('h2'))
        .map((el) => (el.textContent ?? '').trim())
      expect(words.filter((w, i) => words.indexOf(w) !== i), `${width}`).toEqual([])
      expect(words.filter((w) => w === navLabel('donate')), `${width}`).toHaveLength(1)
    }
  })

  it('draws LCA on Facebook in a new tab with noopener noreferrer, and the email address as a mail link in this tab, each the entry\'s words', () => {
    draw()
    const facebook = within(footer()).getByRole('link', { name: navLabel('facebook') })
    expect(facebook.getAttribute('href')).toBe(navEntry('facebook').href)
    expect(facebook.getAttribute('target')).toBe('_blank')
    expect(facebook.getAttribute('rel')).toBe('noopener noreferrer')
    const email = within(footer()).getByRole('link', { name: navLabel('email') })
    expect(email.getAttribute('href')).toBe('mailto:LouisianaChess@gmail.com')
    expect(email.hasAttribute('target')).toBe(false)
    // The Contact column opens with it.
    expect(columns()[3].querySelector('li a')).toBe(email)
  })

  it('names no label, address or column of its own in its source: every one comes from src/lib/nav.ts', () => {
    const source = readFileSync(join(ROOT, 'src/components/layout/SiteFooter.tsx'), 'utf8')
    for (const words of ['Board & Regions', 'Bylaws & Rules', 'State Champions', 'Membership Help', 'Website Help', 'LouisianaChess@gmail.com', 'facebook.com', "'/contact", "'/clubs", "'/governance", "'/give", "'Play'", "'Community'", "'About LCA'", "'Contact'", "'Join LCA'", "'Donate'"]) {
      expect(source, words).not.toContain(words)
    }
  })
})

// ── One label per destination ──────────────────────────────────────────────

describe('one label per destination', () => {
  it('Scholastic and Contact read the same in the footer as in the new header, its More menu and the Menu sheet, State Champions is in the footer alone, and the governance pages read as their entries say: Governance in the menus, the pages themselves in the footer', async () => {
    const auth = visitor()
    const words = (root: Element) => [...root.querySelectorAll('a, button')].map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim())
    // A control's own words, then at most what follows them in a span of its own: the "You are here" a current row carries, or a section's note.
    const holds = (all: string[], label: string) => all.some((w) => w === label || (w.startsWith(label) && /^[ A-Z]/.test(w.slice(label.length))))
    const IDS = ['scholastic', 'contact'] as const
    // The header, its About menu open, and the footer, on a page the About menu holds.
    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={['/governance/minutes']}>
          <SiteHeader />
          <SiteFooter />
        </MemoryRouter>
      </AuthContext.Provider>,
    )
    fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: 'More' }))
    const inHeader = words(screen.getByRole('banner'))
    const inFooter = words(footer())
    cleanup()
    // The Menu sheet, open on the same page: its tiles and its More card, then the second level the About tile opens (decision 118).
    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={['/governance/minutes']}>
          <MobileMenu open onOpenChange={() => {}} shape="full" id="fx-footer-sheet" returnFocus={() => null} onDonate={() => {}} />
        </MemoryRouter>
      </AuthContext.Provider>,
    )
    const sheet = await screen.findByRole('dialog', { name: navLabel('menu') })
    const inSheet = words(sheet)
    // Since decision 125 the About tile is a link straight to Governance, so the sheet has no second level to open.
    const aboutTile = sheet.querySelector('[data-slot="menu-sheet-tile"][data-section="about"]') as HTMLAnchorElement
    expect(aboutTile.getAttribute('href'), 'sheet: About tile').toBe('/governance/board')
    for (const id of IDS) {
      const label = navLabel(id)
      expect(inFooter, `footer: ${label}`).toContain(label)
      expect(holds(inHeader, label), `header: ${label}`).toBe(true)
      expect(holds(inSheet, label), `sheet: ${label}`).toBe(true)
    }
    // State Champions is in the footer and on the governance pages' tabs, not in the More menu or the sheet's About level (decision 123).
    expect(inFooter, 'footer: State Champions').toContain(navLabel('stateChampions'))
    expect(holds(inHeader, navLabel('stateChampions')), 'header: State Champions').toBe(false)
    expect(holds(inSheet, navLabel('stateChampions')), 'sheet: State Champions').toBe(false)
    // Governance is the menus' one row; the footer's column lists the pages it opens (decisions 121 and 123).
    expect(holds(inHeader, navLabel('governance')), 'header: Governance').toBe(true)
    // The sheet's About tile opens Governance itself (decision 125), so the word Governance is not drawn there.
    expect(holds(inSheet, navLabel('governance')), 'sheet: Governance').toBe(false)
    for (const id of ['boardRegions', 'bylawsRules', 'minutes'] as const) expect(inFooter, `footer: ${navLabel(id)}`).toContain(navLabel(id))
  })
})

// ── The brand block ────────────────────────────────────────────────────────

describe('the brand block', () => {
  it('draws the rook mark, hidden from screen readers, in the footer\'s white on the navy with no plate, and no official logo or image anywhere in the footer; the name in words and the decided board\'s sentence, with no home link', () => {
    draw()
    const brand = footer().querySelector('[data-slot="footer-brand"]')!
    // The rook mark the header draws (LcaMark), in place of the official logo since the chrome design review that followed decision 118.
    const marks = brand.querySelectorAll('svg[data-slot="lca-mark"]')
    expect(marks).toHaveLength(1)
    const mark = marks[0]
    expect(footer().querySelectorAll('[data-slot="lca-mark"]')).toHaveLength(1)
    // Hidden from screen readers: the name beside it says it, so the footer reads the name once.
    expect(mark.getAttribute('aria-hidden')).toBe('true')
    expect(mark.hasAttribute('role')).toBe(false)
    expect(mark.querySelector('title')).toBeNull()
    expect(within(footer()).queryAllByRole('img')).toEqual([])
    expect(within(footer()).getAllByText('Louisiana Chess Association')).toHaveLength(1)
    expect(mark.nextElementSibling?.textContent).toBe('Louisiana Chess Association')
    // 44 pixels, as the class gives it, with no size of its own beside it.
    expect(mark.getAttribute('class')!.split(/\s+/)).toEqual(['flex-none', 'size-11'])
    // White on the navy: filled with the colour it inherits, the footer's text-white, with nothing between the two that
    // colours it, paints a ground behind it or fades it, and no colour or style of its own, so a contrast theme recolours it with the words.
    expect(mark.getAttribute('fill')).toBe('currentColor')
    expect(mark.hasAttribute('style')).toBe(false)
    expect(footer().className.split(/\s+/)).toEqual(expect.arrayContaining(['text-white', 'bg-(--color-brand-navy)']))
    const COLOURS = /^(?:[\w-]+:)*(?:bg-|fill-|stroke-|opacity-|text-(?!(?:xs|sm|base|lg|xl|\dxl)$|\[\d))/
    for (const cls of ['bg-white', 'text-white/80', 'fill-white', 'opacity-90', 'hover:text-lca-gold', 'text-ink']) expect(COLOURS.test(cls), cls).toBe(true)
    for (const cls of ['text-sm', 'text-[17px]', 'size-11', 'flex-none', 'items-center', 'gap-3']) expect(COLOURS.test(cls), cls).toBe(false)
    for (let el: Element | null = mark; el && el !== footer(); el = el.parentElement) {
      const own = (el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean)
      expect(own.filter((c) => COLOURS.test(c)), el.tagName).toEqual([])
    }
    // No official logo, no image and no picture anywhere in the new footer.
    expect(footer().querySelector('[data-slot="lca-logo"], img, picture, [data-slot="lca-logo-mat"]')).toBeNull()
    expect(brand.textContent).toContain('Louisiana Chess Association')
    expect(brand.textContent).toContain(SENTENCE)
    expect(brand.querySelector('a[href="/"]')).toBeNull()
    // None of today's words or buttons.
    for (const words of ['Serving Louisiana players since 1915', 'Follow us on Facebook', 'Find a tournament', 'All rights reserved']) expect(footer().textContent, words).not.toContain(words)
  })

  it.each([
    ['a visitor signed out', visitor(), ['Join LCA', 'Donate']],
    ['a member with no membership', visitor({ status: 'none' }), ['Join LCA', 'Donate']],
    ['a member whose membership has expired', visitor({ status: 'expired' }), ['Renew', 'Donate']],
    ['an active member', visitor({ status: 'active' }), ['Donate']],
    ['a member still loading', visitor({ status: 'expired', memberLoading: true }), ['Donate']],
  ] as const)('for %s, the join slot follows the header\'s rule beside Donate', (_who, auth, expected) => {
    draw(auth)
    const brand = footer().querySelector('[data-slot="footer-brand"]')!
    expect([...brand.querySelectorAll('a, button')].map((el) => el.textContent)).toEqual(expected)
    const join = within(brand as HTMLElement).queryByRole('link', { name: /^(Join LCA|Renew)$/ })
    if (join) {
      expect(join.getAttribute('href')).toBe('/membership')
      expect(join.getAttribute('data-variant')).toBe('gold')
    }
  })
})

// ── The trust line and the build's date ────────────────────────────────────

describe('lastUpdated, the build\'s date read from the page', () => {
  it('gives the instant the meta holds and its Louisiana day with its weekday and year', () => {
    plantBuildDate('2026-10-31T14:42:00.000Z')
    expect(lastUpdated()).toEqual({ instant: '2026-10-31T14:42:00.000Z', text: 'Sat, Oct 31, 2026' })
  })

  it('gives the evening before in Louisiana for a small hour of the morning in UTC', () => {
    plantBuildDate('2026-10-31T03:00:00.000Z')
    expect(lastUpdated()).toEqual({ instant: '2026-10-31T03:00:00.000Z', text: 'Fri, Oct 30, 2026' })
  })

  it.each(['', '2026-10-31', '2026-10-31T14:42', '2026-10-31T14:42:00Z', '2026-10-31T14:42:00.000+00:00', 'Sat, Oct 31, 2026', '2026-13-45T25:61:00.000Z'])('gives nothing for a meta that holds %j, which is no instant in the plugin\'s form', (content) => {
    plantBuildDate(content)
    expect(lastUpdated()).toBeNull()
  })

  it('gives nothing for a page with no meta, as with the chrome off', () => {
    expect(document.querySelector('meta[name="build-date"]')).toBeNull()
    expect(lastUpdated()).toBeNull()
  })
})

describe('the trust line', () => {
  const trust = () => within(footer()).getByRole('list', { name: 'About this site' })
  /** Each item's words, the dots left out. */
  const items = () => [...trust().children].map((li) => [...li.childNodes].filter((n) => !(n instanceof HTMLElement && n.getAttribute('aria-hidden') === 'true')).map((n) => n.textContent).join(''))

  it('is a list named About this site: its two facts and Site last updated with the build\'s date in a time element, and no link, at every width', () => {
    plantBuildDate('2026-10-31T14:42:00.000Z')
    // No link since the chrome design review that followed decision 118: Bylaws & Rules and Minutes are the About LCA column's.
    expect(TRUST_LINE_LINKS).toEqual([])
    for (const width of [1280, 768, 390, null]) {
      stubWidth(width)
      draw()
      expect(trust().tagName).toBe('UL')
      expect(items(), `${width}`).toEqual(['US Chess state affiliate', "Louisiana's chess community since 1915", 'Site last updated Sat, Oct 31, 2026'])
      const time = trust().querySelector('time')!
      expect(time.getAttribute('datetime')).toBe('2026-10-31T14:42:00.000Z')
      expect(time.textContent).toBe('Sat, Oct 31, 2026')
      expect(trust().querySelectorAll('a, button'), `${width}`).toHaveLength(0)
      cleanup()
    }
  })

  it('shows the instant\'s Louisiana day: a small hour of the morning in UTC is the evening before', () => {
    plantBuildDate('2026-10-31T03:00:00.000Z')
    draw()
    expect(trust().querySelector('time')!.textContent).toBe('Fri, Oct 30, 2026')
    expect(trust().querySelector('time')!.getAttribute('datetime')).toBe('2026-10-31T03:00:00.000Z')
  })

  it.each([
    ['no meta at all', null],
    ['a meta with no content', ''],
    ['a date with no time and no zone', '2026-10-31'],
    ['words that are no date', 'Sat, Oct 31, 2026'],
    ['an instant in another form', '2026-10-31T14:42:00Z'],
    ['an instant that is no day', '2026-13-45T25:61:00.000Z'],
  ] as const)('leaves the date out for %s, never showing an empty or a wrong one', (_case, content) => {
    if (content !== null) plantBuildDate(content)
    draw()
    expect(items()).toEqual(['US Chess state affiliate', "Louisiana's chess community since 1915"])
    expect(trust().querySelector('time')).toBeNull()
    expect(footer().textContent).not.toContain('Site last updated')
  })

  // From 1024 pixels since WS02 step 9, which measured the row wrapping at 800 pixels with its last fact first on the
  // second line, a dot before it; from 768 to 1023 a gap parts the items instead.
  it('puts a middle dot between its items from 1024 pixels up, hidden from screen readers, and none below, where the row may wrap or each item is a line of its own', () => {
    plantBuildDate('2026-10-31T14:42:00.000Z')
    for (const width of [1280, 1024]) {
      stubWidth(width)
      draw()
      // One between each two of its three items: its two facts and the build's date.
      const dots = [...trust().querySelectorAll('[aria-hidden="true"]')]
      expect(dots, `${width}`).toHaveLength(2)
      for (const dot of dots) {
        expect(dot.textContent).toBe('·')
        expect(dot.parentElement!.tagName).toBe('LI')
      }
      // Nothing but items is a child of the list.
      expect([...trust().children].every((child) => child.tagName === 'LI')).toBe(true)
      cleanup()
    }
    for (const width of [1023, 800, 768, 390, null]) {
      stubWidth(width)
      draw()
      expect(trust().querySelectorAll('[aria-hidden="true"]'), `${width}`).toHaveLength(0)
      expect(trust().textContent).not.toContain('·')
      cleanup()
    }
  })
})

// ── The fold ───────────────────────────────────────────────────────────────

describe('the fold below 768 pixels', () => {
  /** Each column's heading button, in order. */
  const folds = () => columns().map((nav) => nav.querySelector('h2 > button') as HTMLButtonElement | null)

  it.each([
    ['at 390 pixels', 390],
    ['at 767 pixels', 767],
    ['where the window\'s width cannot be asked', null],
  ] as const)('%s: each heading is an h2 holding a button, its list named by aria-controls, every list closed and hidden at first', (_where, width) => {
    stubWidth(width)
    draw()
    const buttons = folds()
    expect(buttons.every((b) => b !== null)).toBe(true)
    expect(buttons.map((b) => b!.textContent)).toEqual(['Play', 'Community', 'Governance', 'Contact'])
    // Every fold closed at first, Contact's too, since the chrome design review that followed decision 118, so the phone's footer starts short.
    expect(buttons.map((b) => b!.getAttribute('aria-expanded'))).toEqual(['false', 'false', 'false', 'false'])
    for (const button of buttons) {
      expect(button!.parentElement!.tagName).toBe('H2')
      expect(button!.getAttribute('type')).toBe('button')
      const list = document.getElementById(button!.getAttribute('aria-controls')!)!
      expect(list.tagName).toBe('UL')
      expect(list.hidden).toBe(button!.getAttribute('aria-expanded') === 'false')
      // The closed list stays in the page, so the button always names a list.
      expect(list.querySelectorAll('li').length).toBeGreaterThan(0)
    }
    // A closed column's links are out of reach of the keyboard and of screen readers, Contact's among them.
    expect(within(columns()[0]).queryByRole('link', { name: 'Tournaments' })).toBeNull()
    expect(within(columns()[3]).queryByRole('link', { name: 'Contact' })).toBeNull()
    expect(within(columns()[3]).queryByRole('link', { name: navLabel('email') })).toBeNull()
  })

  it('opens and closes each column on its own: opening Play leaves the rest closed, opening Contact leaves Play open, and closing Play leaves Contact open', () => {
    stubWidth(390)
    draw()
    const [play, , , contact] = folds()
    fireEvent.click(play!)
    expect(folds().map((b) => b!.getAttribute('aria-expanded'))).toEqual(['true', 'false', 'false', 'false'])
    expect(within(columns()[0]).getByRole('link', { name: 'Tournaments' })).toBeTruthy()
    fireEvent.click(contact!)
    expect(folds().map((b) => b!.getAttribute('aria-expanded'))).toEqual(['true', 'false', 'false', 'true'])
    expect(within(columns()[3]).getByRole('link', { name: 'Contact' })).toBeTruthy()
    fireEvent.click(play!)
    expect(folds().map((b) => b!.getAttribute('aria-expanded'))).toEqual(['false', 'false', 'false', 'true'])
    expect(document.getElementById(play!.getAttribute('aria-controls')!)!.hidden).toBe(true)
    fireEvent.click(contact!)
    expect(folds().map((b) => b!.getAttribute('aria-expanded'))).toEqual(['false', 'false', 'false', 'false'])
  })

  it('turns the chevron with no transition and slides nothing, at any motion setting: no transition or animation class anywhere in the four columns', () => {
    stubWidth(390)
    draw()
    const [play] = folds()
    const chevron = play!.querySelector('svg')!
    expect(chevron.getAttribute('aria-hidden')).toBe('true')
    expect(chevron.getAttribute('class')).not.toMatch(/rotate-180/)
    fireEvent.click(play!)
    expect(chevron.getAttribute('class')).toMatch(/rotate-180/)
    for (const nav of columns()) {
      for (const el of [nav, ...nav.querySelectorAll('*')]) {
        expect(el.getAttribute('class') ?? '', el.tagName).not.toMatch(/\b(?:transition|animate|duration-|slide-)/)
      }
    }
  })

  it.each([768, 1023, 1280])('at %s pixels: plain headings in the gold the guard allows on navy, over every list shown, and no button in a heading', (width) => {
    stubWidth(width)
    draw()
    expect(folds()).toEqual([null, null, null, null])
    for (const nav of columns()) {
      const heading = document.getElementById(nav.getAttribute('aria-labelledby')!)!
      expect(heading.tagName).toBe('H2')
      expect(heading.className.split(/\s+/)).toEqual(expect.arrayContaining(['uppercase', 'text-lca-gold']))
      expect(nav.querySelector('ul')!.hidden).toBe(false)
    }
    expect(within(columns()[0]).getByRole('link', { name: 'Tournaments' })).toBeTruthy()
  })

  it('keeps each column\'s state as the window crosses 768 pixels: a column opened below 768 is open again below it once the window narrows', () => {
    const now = { width: 390 }
    const listeners = new Set<() => void>()
    vi.stubGlobal('matchMedia', (query: string) => ({
      get matches() {
        const m = /^\(min-width: ([\d.]+)px\)$/.exec(query.trim())
        return m ? now.width >= Number(m[1]) : false
      },
      media: query,
      addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    }))
    draw()
    fireEvent.click(folds()[1]!)
    expect(folds().map((b) => b!.getAttribute('aria-expanded'))).toEqual(['false', 'true', 'false', 'false'])
    now.width = 900
    act(() => listeners.forEach((listener) => listener()))
    expect(folds()).toEqual([null, null, null, null])
    now.width = 390
    act(() => listeners.forEach((listener) => listener()))
    expect(folds().map((b) => b!.getAttribute('aria-expanded'))).toEqual(['false', 'true', 'false', 'false'])
  })

  describe('the focus as the window crosses 768 pixels (WS02 step 9)', () => {
    /** A window whose width the test moves, its media queries told as a browser tells them; gives the mover. */
    function liveWidth(start: number) {
      const now = { width: start }
      const listeners = new Set<() => void>()
      vi.stubGlobal('matchMedia', (query: string) => ({
        get matches() {
          const m = /^\(min-width: ([\d.]+)px\)$/.exec(query.trim())
          return m ? now.width >= Number(m[1]) : false
        },
        media: query,
        addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
        removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
      }))
      return (width: number) => {
        now.width = width
        act(() => listeners.forEach((listener) => listener()))
      }
    }
    /** A column's first link, as the footer draws it at any width. */
    const firstLink = (column: number) => columns()[column].querySelector('ul a, ul button') as HTMLElement
    let moves: ReturnType<typeof vi.spyOn>
    beforeEach(() => {
      moves = vi.spyOn(HTMLElement.prototype, 'focus')
    })
    afterEach(() => {
      moves.mockRestore()
    })
    /** The element the focus was last moved to by a call, and what the call was given. */
    const lastMove = () => ({ to: moves.mock.contexts.at(-1), options: moves.mock.calls.at(-1)?.[0] })

    it('narrowing below 768, hands the focus of a link whose column closes to that column\'s fold button, leaving the column closed, without scrolling', () => {
      const resize = liveWidth(1280)
      draw()
      const tournaments = within(columns()[0]).getByRole('link', { name: 'Tournaments' })
      act(() => tournaments.focus())
      resize(390)
      const [play] = folds()
      expect(document.activeElement).toBe(play)
      expect(play!.getAttribute('aria-expanded')).toBe('false')
      expect(lastMove()).toEqual({ to: play, options: { preventScroll: true } })
    })

    it('narrowing below 768, leaves the focus on a link of a column opened below 768 before, which stays open', () => {
      // No column starts open since the chrome design review that followed decision 118, so Contact is opened first, on a phone.
      const resize = liveWidth(390)
      draw()
      fireEvent.click(folds()[3]!)
      resize(1280)
      const email = firstLink(3)
      act(() => email.focus())
      const before = moves.mock.calls.length
      resize(390)
      expect(folds()[3]!.getAttribute('aria-expanded')).toBe('true')
      expect(document.activeElement).toBe(email)
      expect(moves.mock.calls.length).toBe(before)
    })

    it('widening past 768, hands the focus of a fold button, which goes, to its column\'s first link, without scrolling, from one fold button to another too', () => {
      const resize = liveWidth(390)
      draw()
      const [play, community] = folds()
      act(() => play!.focus())
      act(() => community!.focus())
      resize(1280)
      expect(folds()).toEqual([null, null, null, null])
      expect(document.activeElement).toBe(within(columns()[1]).getByRole('link', { name: 'Clubs' }))
      expect(lastMove()).toEqual({ to: document.activeElement, options: { preventScroll: true } })
    })

    it('widening past 768 after the fold button let the focus go with no control taking it, moves nothing', () => {
      const resize = liveWidth(390)
      draw()
      const [play] = folds()
      act(() => play!.focus())
      act(() => play!.blur())
      expect(document.activeElement).toBe(document.body)
      const before = moves.mock.calls.length
      resize(1280)
      expect(document.activeElement).toBe(document.body)
      expect(moves.mock.calls.length).toBe(before)
    })

    it('widening past 768 after the focus moved from the fold button to another control, moves nothing', () => {
      const resize = liveWidth(390)
      draw()
      const [play] = folds()
      act(() => play!.focus())
      const donate = within(footer().querySelector('[data-slot="footer-brand"]') as HTMLElement).getByRole('button', { name: 'Donate' })
      act(() => donate.focus())
      const before = moves.mock.calls.length
      resize(1280)
      expect(document.activeElement).toBe(donate)
      expect(moves.mock.calls.length).toBe(before)
    })

    it('moves nothing on the first draw, nor as the window crosses 768 pixels with no footer control holding the focus', () => {
      const resize = liveWidth(390)
      draw()
      const before = moves.mock.calls.length
      resize(500)
      resize(1280)
      resize(1100)
      expect(moves.mock.calls.length).toBe(before)
    })
  })

  it('never folds the brand block or the base line', () => {
    stubWidth(390)
    draw()
    const brand = footer().querySelector('[data-slot="footer-brand"]')!
    const base = footer().querySelector('[data-slot="footer-base"]')!
    for (const part of [brand, base]) {
      expect(part.closest('[hidden]')).toBeNull()
      expect(part.querySelector('[hidden], [aria-expanded]')).toBeNull()
    }
    expect(within(base as HTMLElement).getByRole('group', { name: 'Appearance' })).toBeTruthy()
  })
})

// ── The layout around the fold ─────────────────────────────────────────────

describe('the layout around the fold', () => {
  /** The classes an element carries, in their order. */
  const own = (el: Element | null | undefined) => (el?.getAttribute('class') ?? '').split(/\s+/).filter(Boolean)
  /** The parts whose classes the layout chooses, as drawn, with the fold buttons and the dots between the trust line's items. */
  function layout() {
    const brand = footer().querySelector('[data-slot="footer-brand"]')!
    const parts = brand.parentElement!
    return {
      folds: footer().querySelectorAll('h2 > button').length,
      inner: own(parts.parentElement),
      parts: own(parts),
      brand: own(brand),
      sentence: own(brand.querySelector('p')),
      buttons: own(brand.querySelector('p')!.nextElementSibling),
      donate: own(within(brand as HTMLElement).getByRole('button', { name: 'Donate' })),
      columns: columns().map((nav) => own(nav)),
      lists: columns().map((nav) => own(nav.querySelector('ul'))),
      link: own(columns()[3].querySelector('li > a')),
      base: own(footer().querySelector('[data-slot="footer-base"]')),
      trust: own(footer().querySelector('[data-slot="trust-line"]')),
      dots: footer().querySelectorAll('[data-slot="trust-line"] [aria-hidden="true"]').length,
    }
  }
  /** The desktop's one row: the brand block a little wider than the three columns after it, and Contact as wide as its words. */
  const FIVE_PARTS = 'grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]'
  /**
   * A Tailwind variant that asks the stylesheet for a width: sm to 2xl and
   * their max- forms, written in rem, a width of its own in brackets, or a
   * container's width.
   */
  const WIDTH_VARIANT = /(?:^|:)(?:(?:max-)?(?:sm|md|lg|xl|2xl)|(?:min|max)-\[[^\]]*\]|@[^:]*):/

  it.each([
    ['at 390 pixels', 390],
    ['at 767 pixels', 767],
    ['where the window\'s width cannot be asked', null],
  ] as const)('%s, where the columns fold: the phone\'s layout, each part under the one before, the links 44 pixels high and the trust line one fact a line with no dot', (_where, width) => {
    stubWidth(width)
    plantBuildDate('2026-10-31T14:42:00.000Z')
    draw()
    const drawn = layout()
    expect(drawn.folds).toBe(4)
    expect(drawn.inner).toEqual(['mx-auto', 'max-w-6xl'])
    expect(drawn.parts).toEqual([])
    expect(drawn.brand).toEqual(['px-4', 'pt-6', 'pb-5'])
    expect(drawn.sentence).not.toContain('max-w-[270px]')
    expect(drawn.buttons).toEqual(['grid', 'grid-cols-2', 'gap-2.5'])
    expect(drawn.donate).toEqual(expect.arrayContaining(['h-12', 'text-[15px]']))
    for (const nav of drawn.columns) expect(nav).toEqual(['border-t', 'border-white/15'])
    for (const list of drawn.lists) expect(list).toEqual(['px-4', 'pb-2.5'])
    expect(drawn.link).toEqual(expect.arrayContaining(['min-h-11', 'text-[15px]']))
    expect(drawn.base).toEqual(['border-t', 'border-white/15', 'pt-4', 'px-4', 'pb-[22px]'])
    // Its size kept before its line height, so the line height outlives the joining of the two.
    expect(drawn.trust).toEqual(['text-sm', 'leading-[1.45]', 'text-white/80'])
    expect(drawn.dots).toBe(0)
  })

  it('at 390 pixels, draws Donate alone across the brand block\'s row while a member loads, and Join LCA beside it once the member has none (WS02 step 9)', () => {
    stubWidth(390)
    const tree = (auth: AuthContextValue) => (
      <AuthContext.Provider value={auth}>
        <MemoryRouter>
          <SiteFooter />
        </MemoryRouter>
      </AuthContext.Provider>
    )
    const { rerender } = render(tree(visitor({ memberLoading: true })))
    // The join slot follows the header's rule, which offers nothing while the member loads, so Donate takes the row.
    expect(layout().buttons).toEqual(['grid', 'grid-cols-1', 'gap-2.5'])
    const row = () => footer().querySelector('[data-slot="footer-brand"] p')!.nextElementSibling!
    expect([...row().children].map((el) => el.textContent)).toEqual(['Donate'])
    rerender(tree(visitor({ status: 'none' })))
    // Once the member has loaded with no membership, Join LCA comes first and Donate moves to the right half.
    expect(layout().buttons).toEqual(['grid', 'grid-cols-2', 'gap-2.5'])
    expect([...row().children].map((el) => el.textContent)).toEqual(['Join LCA', 'Donate'])
  })

  it.each([768, 1023])('at %s pixels, where the headings are plain: the tablet\'s layout, the brand block across two columns over the four, and the trust line a row with a gap and no dot', (width) => {
    stubWidth(width)
    plantBuildDate('2026-10-31T14:42:00.000Z')
    draw()
    const drawn = layout()
    expect(drawn.folds).toBe(0)
    expect(drawn.inner).toEqual(['mx-auto', 'max-w-6xl', 'px-6', 'pt-[42px]'])
    expect(drawn.parts).toEqual(['grid', 'gap-x-8', 'gap-y-9', 'grid-cols-2'])
    expect(drawn.brand).toEqual(['col-span-2'])
    expect(drawn.sentence).toContain('max-w-[270px]')
    expect(drawn.buttons).toEqual(['flex', 'flex-wrap', 'gap-2.5'])
    expect(drawn.donate).toEqual(expect.arrayContaining(['h-10', 'text-sm']))
    for (const nav of drawn.columns) expect(nav).toEqual([])
    for (const list of drawn.lists) expect(list).toEqual([])
    expect(drawn.link).toEqual(expect.arrayContaining(['min-h-[34px]', 'text-[14.5px]']))
    expect(drawn.base).toEqual(['border-t', 'border-white/15', 'pt-4', 'mt-[34px]', 'flex', 'flex-wrap', 'items-center', 'justify-between', 'gap-x-6', 'gap-y-3', 'pb-5'])
    // From 768 to 1023 pixels a gap parts the trust line's facts and no dot is drawn, since WS02 step 9.
    expect(drawn.trust).toEqual(['flex', 'flex-wrap', 'items-center', 'text-[13.5px]', 'gap-x-6', 'leading-[1.45]', 'text-white/80'])
    expect(drawn.dots).toBe(0)
  })

  it.each([1024, 1280])('at %s pixels: the desktop\'s layout, the brand block and the four columns in one row of five over the base line', (width) => {
    stubWidth(width)
    plantBuildDate('2026-10-31T14:42:00.000Z')
    draw()
    const drawn = layout()
    expect(drawn.folds).toBe(0)
    expect(drawn.inner).toEqual(['mx-auto', 'max-w-6xl', 'px-8', 'pt-[42px]'])
    expect(drawn.parts).toEqual(['grid', 'gap-x-8', 'gap-y-9', FIVE_PARTS])
    expect(drawn.brand).toEqual([])
    expect(drawn.buttons).toEqual(['flex', 'flex-wrap', 'gap-2.5'])
    for (const list of drawn.lists) expect(list).toEqual([])
    expect(drawn.link).toEqual(expect.arrayContaining(['min-h-[34px]', 'text-[14.5px]']))
    expect(drawn.trust).toEqual(['flex', 'flex-wrap', 'items-center', 'text-[13.5px]', 'leading-[1.45]', 'text-white/80'])
    expect(drawn.dots).toBe(2)
  })

  it('takes every layout from the widths it asks and none from the stylesheet: no class in its file carries a width variant, whose rem the browser\'s font size moves, so the layout and the fold change together at 768 and 1024 pixels whatever the font', () => {
    const source = readFileSync(join(ROOT, 'src/components/layout/SiteFooter.tsx'), 'utf8')
    const file = ts.createSourceFile('SiteFooter.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
    const strings: string[] = []
    const visit = (node: ts.Node) => {
      if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) strings.push(node.text)
      else if (ts.isTemplateExpression(node)) strings.push(node.head.text, ...node.templateSpans.map((span) => span.literal.text))
      ts.forEachChild(node, visit)
    }
    visit(file)
    const classes = strings.flatMap((s) => s.split(/\s+/)).filter(Boolean)
    // The layout's own classes are among those read, so the reading is not blind.
    expect(classes).toEqual(expect.arrayContaining(['grid-cols-2', 'col-span-2', 'pt-[42px]', FIVE_PARTS, 'print:hidden']))
    expect(classes.filter((c) => WIDTH_VARIANT.test(c))).toEqual([])
    // A width variant is found wherever it is written, and the footer's other variants are not taken for one.
    for (const planted of ['md:grid', 'lg:px-8', 'max-md:max-w-none', 'sm:flex', '2xl:px-8', 'min-[768px]:flex', 'max-[767px]:block', '@md:flex', 'hover:md:underline']) expect(WIDTH_VARIANT.test(planted), planted).toBe(true)
    for (const kept of ['print:hidden', 'hover:underline', 'focus-visible:underline', 'hover:border-white', 'grid-cols-2', 'max-w-6xl', 'min-h-11', 'text-[14.5px]', '[overflow-wrap:anywhere]']) expect(WIDTH_VARIANT.test(kept), kept).toBe(false)
  })
})

// ── The theme switch ───────────────────────────────────────────────────────

describe('the theme switch', () => {
  it('is today\'s control, the group named Appearance with System, Light and Dark, on a label id of its own, never appearance-label', () => {
    draw()
    const group = within(footer()).getByRole('group', { name: 'Appearance' })
    const label = group.getAttribute('aria-labelledby')!
    expect(label).not.toBe('appearance-label')
    expect(document.getElementById(label)!.textContent).toBe('Appearance')
    expect(document.getElementById('appearance-label')).toBeNull()
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['System', 'Light', 'Dark'])
  })

  it('shares its pick with another control on the page, both ways, since both write through the one module that keeps it', () => {
    render(
      <AuthContext.Provider value={visitor()}>
        <MemoryRouter>
          <SiteFooter />
          <AppearanceControl labelId="fx-other-appearance" on="light" />
        </MemoryRouter>
      </AuthContext.Provider>,
    )
    const [inFooter, other] = screen.getAllByRole('group', { name: 'Appearance' })
    expect(footer().contains(inFooter)).toBe(true)
    fireEvent.click(within(inFooter).getByRole('button', { name: 'Dark' }))
    expect(within(other).getByRole('button', { name: 'Dark' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(within(other).getByRole('button', { name: 'System' }))
    expect(within(inFooter).getByRole('button', { name: 'System' }).getAttribute('aria-pressed')).toBe('true')
    expect(within(inFooter).getByRole('button', { name: 'Dark' }).getAttribute('aria-pressed')).toBe('false')
  })
})

// ── Donate ─────────────────────────────────────────────────────────────────

describe('Donate', () => {
  it('in the brand block alone, and in no column, opens the one donation dialog, and the focus goes back to Donate when it closes', async () => {
    stubWidth(1280)
    draw()
    // One Donate in the footer, the brand block's, since the chrome design review that followed decision 118 took it out of the Contact column.
    const donates = within(footer()).getAllByRole('button', { name: 'Donate' })
    expect(donates).toHaveLength(1)
    const [inBrand] = donates
    expect(footer().querySelector('[data-slot="footer-brand"]')!.contains(inBrand)).toBe(true)
    for (const nav of columns()) expect(within(nav).queryByRole('button', { name: 'Donate', hidden: true }), nav.id).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    for (const pressed of [inBrand, inBrand]) {
      pressed.focus()
      fireEvent.click(pressed)
      expect(await screen.findByRole('dialog', { name: DIALOG })).toBeTruthy()
      expect(screen.getAllByRole('dialog')).toHaveLength(1)
      fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      await waitFor(() => expect(document.activeElement).toBe(pressed))
    }
    expect(dialogs.drawn).toBeGreaterThan(0)
  })

  it('fetches the dialog\'s code only when it is first asked for: the footer imports src/components/DonateButton.tsx through one import() alone, as the header does', () => {
    const source = readFileSync(join(ROOT, 'src/components/layout/SiteFooter.tsx'), 'utf8')
    expect(source).not.toMatch(/^import\b[^;]*from '@\/components\/DonateButton'/m)
    expect(source.match(/\bimport\('@\/components\/DonateButton'\)/g)).toHaveLength(1)
    expect(source).toContain('lazy(')
    // Drawn closed, the footer asks for nothing.
    draw()
    expect(dialogs.drawn).toBe(0)
  })

  it('with newMembership on, it is the one link to /give, in the brand block, and no dialog is drawn', () => {
    flags.newMembership = true
    draw()
    expect(within(footer()).queryByRole('button', { name: 'Donate' })).toBeNull()
    expect(within(footer()).getAllByRole('link', { name: 'Donate' }).map((a) => a.getAttribute('href'))).toEqual(['/give'])
    expect(footer().querySelector('[data-slot="footer-brand"]')!.contains(within(footer()).getByRole('link', { name: 'Donate' }))).toBe(true)
    fireEvent.click(within(footer()).getAllByRole('link', { name: 'Donate' })[0])
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(dialogs.drawn).toBe(0)
  })
})
