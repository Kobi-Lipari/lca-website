// @vitest-environment jsdom
//
// The navy header and footer family (navyFamily, option 1B of the header and
// footer options). Off, as it ships, the header and the footer are the ones
// every page draws today. On, with newNav and newLook: one navy header on
// every page with the same sections in the same order (Tournaments, Clubs,
// Scholastic, News, Champions, Membership, About), then Log in and Join,
// taller on the home page; one footer on every page, the cream colophon with
// the full-colour logo over the navy columns, with one Appearance control;
// and the Menu sheet in the same outfit, the sections as rows with Champions
// after News, Donate and Contact under them and the affiliate line.
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({ navyFamily: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      newNav: true,
      newLook: true,
      get navyFamily() {
        return flags.navyFamily
      },
    },
  }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const { Navbar } = await import('@/components/layout/Navbar')
const { Footer } = await import('@/components/layout/Footer')
const { MobileMenu } = await import('@/components/layout/MobileMenu')
const { DECLARED_SWITCHES } = await import('@/lib/features')
const { ruledLinks } = await import('@/components/layout/mastheadParts')

const visitor = {
  user: null, session: null, member: null, role: 'member', seats: [], managedClubs: [], isBoardMember: false,
  assuranceLevel: null, mfaRequired: false, directedTournaments: [], directedTournamentIds: [], loading: false,
  memberLoading: false, registrations: [], signOut: async () => {},
} as unknown as AuthContextValue

const SECTIONS = ['Tournaments', 'Clubs', 'Scholastic', 'News', 'State champions', 'Membership', 'About']
/** The condensed bar words the champions link Champions, so the row fits; its name for a screen reader is still the page's (W01). */
const BAR_SECTIONS = SECTIONS.map((words) => (words === 'State champions' ? 'Champions' : words))

function draw(node: React.ReactNode, path = '/tournaments') {
  return render(
    <AuthContext.Provider value={visitor}>
      <MemoryRouter initialEntries={[path]}>{node}</MemoryRouter>
    </AuthContext.Provider>,
  )
}

/** A window of the given width, as the browser's media queries answer it. */
function windowOf(width: number) {
  vi.stubGlobal('matchMedia', (query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query)
    return {
      matches: min ? width >= Number(min[1]) : false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      onchange: null,
      dispatchEvent: () => false,
    }
  })
}

/** The words of the main row's links and buttons, in order. */
function rowWords(header: HTMLElement): string[] {
  const nav = within(header).getByRole('navigation', { name: 'Main' })
  return [...nav.querySelectorAll('a, button')].map((el) => el.textContent?.trim() ?? '')
}

beforeEach(() => {
  flags.navyFamily = false
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the navyFamily switch', () => {
  it('ships on', () => {
    expect(DECLARED_SWITCHES.navyFamily).toBe(true)
  })

  it('off, leaves the header and the footer as they are', () => {
    windowOf(1280)
    const { container } = draw(
      <>
        <Navbar />
        <Footer />
      </>,
    )
    expect(container.querySelector('[data-slot="family-header"]')).toBeNull()
    expect(container.querySelector('[data-slot="site-header"]')).not.toBeNull()
    expect(container.querySelector('[data-slot="footer-colophon"]')).toBeNull()
    expect(container.querySelector('[data-slot="site-footer"]')?.getAttribute('data-variant')).toBeNull()
  })
})

describe('the navy header, with navyFamily on', () => {
  beforeEach(() => {
    flags.navyFamily = true
  })

  it.each(['/tournaments', '/clubs', '/membership', '/contact'])('is the one bar on %s, with the sections in their order, Log in and Join', (path) => {
    windowOf(1280)
    const { container } = draw(<Navbar />, path)
    const headers = container.querySelectorAll('header')
    expect(headers).toHaveLength(1)
    const header = headers[0] as HTMLElement
    expect(header.getAttribute('data-slot')).toBe('family-header')
    expect(header.getAttribute('data-size')).toBe('bar')
    expect(rowWords(header)).toEqual(BAR_SECTIONS)
    // Same page, same name: the link still says State champions to a screen reader, and goes to the champions page.
    expect(within(header).getByRole('link', { name: 'State champions' }).textContent).toBe('Champions')
    expect(within(header).getByRole('link', { name: 'Log in' })).toBeTruthy()
    expect(within(header).getByRole('link', { name: /^Join/ })).toBeTruthy()
    expect(within(header).getByRole('link', { name: 'Louisiana Chess Association, home' })).toBeTruthy()
  })

  it('is taller on the home page, with the same sections and the same controls', () => {
    windowOf(1280)
    const { container } = draw(<Navbar />, '/')
    const header = container.querySelector<HTMLElement>('[data-slot="family-header"]')!
    expect(header.getAttribute('data-size')).toBe('tall')
    expect(rowWords(header)).toEqual(SECTIONS)
    expect(within(header).getByRole('link', { name: 'Log in' })).toBeTruthy()
    expect(within(header).getByRole('link', { name: /^Join/ })).toBeTruthy()
    // Not the tucked masthead's cream header.
    expect(container.querySelector('[data-slot="masthead"]')).toBeNull()
  })

  it('marks the section the page is in, and Champions on the champions page', () => {
    windowOf(1280)
    draw(<Navbar />, '/tournaments')
    expect(screen.getByRole('link', { name: 'Tournaments' }).getAttribute('aria-current')).toBe('page')
    cleanup()
    const champions = ruledLinks().find((link) => link.id === 'stateChampions')!
    draw(<Navbar />, champions.href)
    expect(screen.getByRole('link', { name: 'State champions' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('button', { name: 'About' }).getAttribute('aria-current')).toBeNull()
  })

  it('keeps the first two sections and adds Menu in the tablet form', () => {
    windowOf(900)
    const { container } = draw(<Navbar />)
    const header = container.querySelector<HTMLElement>('[data-slot="family-header"]')!
    expect(header.getAttribute('data-form')).toBe('tablet')
    expect(rowWords(header)).toEqual(['Tournaments', 'Clubs'])
    expect(within(header).getByRole('button', { name: 'Menu' })).toBeTruthy()
  })

  it.each([1280, 900])('puts the rook beside the name on one line in the tall home header at %i pixels, never over it', (width) => {
    windowOf(width)
    const { container } = draw(<Navbar />, '/')
    const brand = container.querySelector<HTMLElement>('[data-slot="family-header"][data-size="tall"] [data-slot="family-brand"]')!
    expect(brand.className).not.toContain('flex-col')
    expect(brand.querySelector('[data-slot="lca-mark"]')).not.toBeNull()
    expect(brand.firstElementChild?.querySelector('[data-slot="lca-mark"]')).not.toBeNull()
    expect(brand.querySelector('[data-slot="family-name"]')?.textContent).toBe('The Louisiana Chess Association')
  })

  it('is the phone bar below 768 pixels: the lockup in two lines, Join, and Menu with no tab bar', () => {
    const { container } = draw(<Navbar />)
    const header = container.querySelector<HTMLElement>('[data-slot="family-header"]')!
    expect(header.getAttribute('data-form')).toBe('phone')
    expect(header.querySelector('[data-slot="family-name"]')?.textContent).toBe('The Louisiana Chess Association')
    expect(within(header).getByRole('link', { name: /^Join/ })).toBeTruthy()
    expect(within(header).getByRole('button', { name: 'Menu' })).toBeTruthy()
  })
})

describe('the one footer, with navyFamily on', () => {
  beforeEach(() => {
    flags.navyFamily = true
  })

  it.each(['/', '/tournaments', '/about'])('is the navy footer with the large logo above the buttons on %s', (path) => {
    windowOf(1280)
    const { container } = draw(<Footer />, path)
    const footers = container.querySelectorAll('footer')
    expect(footers).toHaveLength(1)
    const footer = footers[0] as HTMLElement
    expect(footer.getAttribute('data-variant')).toBe('family')
    // No cream strip above the columns: the name and line are said once, at the footer's bottom.
    expect(footer.querySelector('[data-slot="footer-colophon"]')).toBeNull()
    expect(footer.className).toContain('border-lca-gold')
    const logo = footer.querySelector<HTMLImageElement>('[data-slot="footer-brand"] [data-slot="footer-logo"] img[data-slot="lca-logo"]')!
    expect(logo.getAttribute('alt')).toBe('')
    // Reserved at 180 by 180 from 768 up, so nothing shifts as it loads.
    expect([logo.getAttribute('width'), logo.getAttribute('height')]).toEqual(['180', '180'])
    // Above the Join and Donate buttons.
    const brand = footer.querySelector('[data-slot="footer-brand"]')!
    const donateButton = within(brand as HTMLElement).getByRole('button', { name: 'Donate' })
    expect(logo.compareDocumentPosition(donateButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // The navy columns are all there, and one Appearance control.
    expect(within(footer).getAllByRole('navigation').map((nav) => nav.getAttribute('aria-labelledby'))).toHaveLength(4)
    expect(within(footer).getAllByRole('group')).toHaveLength(1)
    expect(within(footer).getByRole('button', { name: 'Automatic' })).toBeTruthy()
    // The brand block keeps its buttons and leaves the name to the footer's bottom line.
    expect(footer.querySelectorAll('[data-slot="lca-mark"]')).toHaveLength(0)
  })

  it('draws the logo at 128 pixels on a phone', () => {
    windowOf(390)
    const { container } = draw(<Footer />, '/')
    const logo = container.querySelector('[data-slot="footer-logo"] img')!
    expect([logo.getAttribute('width'), logo.getAttribute('height')]).toEqual(['128', '128'])
  })
})

describe('the Menu sheet, with navyFamily on', () => {
  it('lists the sections as rows with Champions after News, then Donate, Contact and the affiliate line', () => {
    flags.navyFamily = true
    draw(<MobileMenu open onOpenChange={() => {}} shape="full" id="menu-sheet" returnFocus={() => null} onDonate={() => {}} />)
    const sheet = screen.getByRole('dialog', { name: 'Menu' })
    const rows = [...sheet.querySelectorAll('[data-slot="menu-sheet-row"]')].map((row) => row.getAttribute('data-section'))
    expect(rows.indexOf('champions')).toBe(rows.indexOf('news') + 1)
    expect(sheet.querySelectorAll('[data-slot="menu-sheet-tile"]')).toHaveLength(0)
    const actions = sheet.querySelector<HTMLElement>('[data-slot="menu-sheet-actions"]')!
    expect(within(actions).getByText('Donate')).toBeTruthy()
    expect(within(actions).getByText('Contact')).toBeTruthy()
    expect(actions.textContent).toContain('US Chess state affiliate')
    expect(sheet.querySelector('[data-slot="menu-sheet-bar"]')?.textContent).toContain('Chess Association')
  })

  it('lists the same rows with the switch off, Champions after News, and the bar\'s own lockup in place of the family\'s', () => {
    draw(<MobileMenu open onOpenChange={() => {}} shape="full" id="menu-sheet" returnFocus={() => null} onDonate={() => {}} />)
    const sheet = screen.getByRole('dialog', { name: 'Menu' })
    const rows = [...sheet.querySelectorAll('[data-slot="menu-sheet-row"]')].map((row) => row.getAttribute('data-section'))
    expect(rows.indexOf('champions')).toBe(rows.indexOf('news') + 1)
    // With the family off the bar and the footer say State champions, so the sheet does too: one label for one page.
    expect(sheet.querySelector('[data-slot="menu-sheet-row"][data-section="champions"]')!.textContent).toBe('State champions')
    expect(sheet.querySelectorAll('[data-slot="menu-sheet-tile"]')).toHaveLength(0)
    const bar = sheet.querySelector('[data-slot="menu-sheet-bar"]')!
    expect(bar.querySelectorAll('[data-slot="lca-mark"]')).toHaveLength(1)
    expect(bar.querySelector('img[data-slot="lca-logo"]')).toBeNull()
    expect(bar.textContent).toContain('Louisiana Chess')
    expect(bar.textContent).not.toContain('The Louisiana')
  })
})
