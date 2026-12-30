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
import './holdLookOff'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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
const { DockContext, createDockBars } = await import('@/components/layout/dockParts')
const { navLabel } = await import('@/lib/nav')

const visitor = {
  user: null, session: null, member: null, role: 'member', seats: [], managedClubs: [], isBoardMember: false,
  assuranceLevel: null, mfaRequired: false, directedTournaments: [], directedTournamentIds: [], loading: false,
  memberLoading: false, registrations: [], signOut: async () => {},
} as unknown as AuthContextValue

/** The bar's links with headerNoChampions on: the State champions link is left out of the bar (the footer, the Menu sheet and the About pages keep theirs). */
const SECTIONS = ['Tournaments', 'Clubs', 'Scholastic', 'News', 'Membership', 'About']
const BAR_SECTIONS = SECTIONS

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
    // headerNoChampions: the bar has no State champions link.
    expect(within(header).queryByRole('link', { name: /champions/i })).toBeNull()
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

  it('marks the section the page is in, and About on the champions page, which has no link of its own in the bar', () => {
    windowOf(1280)
    draw(<Navbar />, '/tournaments')
    expect(screen.getByRole('link', { name: 'Tournaments' }).getAttribute('aria-current')).toBe('page')
    cleanup()
    const champions = ruledLinks().find((link) => link.id === 'stateChampions')!
    draw(<Navbar />, champions.href)
    expect(screen.queryByRole('link', { name: 'State champions' })).toBeNull()
    expect(screen.getByRole('button', { name: 'About' }).getAttribute('aria-current')).toBe('page')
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

describe('the phone bar\'s right side for someone signed in, with no Menu button there', () => {
  const dock = { sheet: { open: false }, isSheetOpen: () => false, sheetId: 'menu-sheet', openSheet: () => {}, returnFocus: () => null, tabBar: true, bars: createDockBars() } as unknown as NonNullable<React.ContextType<typeof DockContext>>
  const SIZES = ['h-11', 'px-2.5', 'text-[13px]', 'min-[375px]:px-3', 'min-[375px]:text-sm', 'font-semibold']
  const signedIn = (more: Record<string, unknown>) => ({ ...visitor, user: { id: 'fx-m-phone' }, refreshMember: async () => {}, ...more }) as unknown as AuthContextValue
  const member = (status: string) => signedIn({ member: { id: 'fx-m-phone', full_name: 'Sample Member', uscf_id: '00000000', membership_status: status, membership_expiry: '2030-01-31' } })

  function phone(auth: AuthContextValue) {
    flags.navyFamily = true
    return render(
      <AuthContext.Provider value={auth}>
        <DockContext.Provider value={dock}>
          <MemoryRouter initialEntries={['/tournaments']}><Navbar /></MemoryRouter>
        </DockContext.Provider>
      </AuthContext.Provider>,
    ).container.querySelector<HTMLElement>('[data-slot="family-header"]')!
  }

  it('is Join alone signed out', () => {
    const header = phone(visitor)
    const join = within(header).getByRole('link', { name: /^Join/ })
    for (const size of SIZES) expect(join.className).toContain(size)
    expect(header.querySelector('[data-slot="join-space"], [data-slot="my-card-button"]')).toBeNull()
  })

  it('is My card for a member, at Join\'s size and width, with Join\'s words unseen and unread under its own', () => {
    const header = phone(member('active'))
    const button = within(header).getByRole('button', { name: 'My card' })
    for (const size of SIZES) expect(button.className).toContain(size)
    const room = button.querySelector('[aria-hidden="true"]')!
    expect(room.textContent).toBe(navLabel('joinLca'))
    expect(room.className).toContain('invisible')
    expect(button.getAttribute('aria-haspopup')).toBe('dialog')
    expect(within(header).queryByRole('link', { name: /^Join/ })).toBeNull()
    expect(within(header).queryByRole('button', { name: 'Menu' })).toBeNull()
  })

  it('opens the card with the way on to My LCA, and Close and Escape give the focus back to the button', async () => {
    const header = phone(member('active'))
    const button = within(header).getByRole('button', { name: 'My card' })
    for (const close of ['Close', 'Escape']) {
      fireEvent.click(button)
      const dialog = await screen.findByRole('dialog', { name: 'My card' })
      expect(dialog.querySelector('[data-slot="member-card"]')?.textContent).toContain('Sample Member')
      expect(within(dialog).getByRole('link', { name: 'Go to My LCA' }).getAttribute('href')).toBe('/dashboard')
      if (close === 'Close') fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
      else fireEvent.keyDown(dialog, { key: 'Escape' })
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      await waitFor(() => expect(document.activeElement).toBe(button))
    }
  })

  it('closes the card on Go to My LCA without pulling the focus back to the button', async () => {
    const header = phone(member('active'))
    const button = within(header).getByRole('button', { name: 'My card' })
    fireEvent.click(button)
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('link', { name: 'Go to My LCA' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await new Promise((done) => setTimeout(done, 20))
    expect(document.activeElement).not.toBe(button)
  })

  it('says so and offers to try again where the account could not be read', async () => {
    const again = vi.fn(async () => {})
    const header = phone(signedIn({ member: null, memberLoading: false, refreshMember: again }))
    fireEvent.click(within(header).getByRole('button', { name: 'My card' }))
    const dialog = await screen.findByRole('dialog', { name: 'My card' })
    expect(within(dialog).getByRole('alert').textContent).toContain('could not be loaded')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Try again' }))
    expect(again).toHaveBeenCalled()
    expect(within(dialog).getByRole('link', { name: 'Go to My LCA' })).toBeTruthy()
  })

  it('holds the room alone, unseen and unread, while the account is on its way', () => {
    const header = phone(signedIn({ member: null, memberLoading: true }))
    const space = header.querySelector<HTMLElement>('[data-slot="join-space"]')!
    for (const size of SIZES) expect(space.className).toContain(size)
    expect(space.className).toContain('invisible')
    expect(space.getAttribute('aria-hidden')).toBe('true')
    expect(space.querySelector('a, button, [tabindex]')).toBeNull()
    expect(header.querySelector('[data-slot="my-card-button"]')).toBeNull()
  })

  it.each([['expired', /^Renew/], ['none', /^Join/]])('keeps the link for a member whose membership is %s, and draws no card button', (status, words) => {
    const header = phone(member(status))
    expect(within(header).getByRole('link', { name: words })).toBeTruthy()
    expect(header.querySelector('[data-slot="join-space"], [data-slot="my-card-button"]')).toBeNull()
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
    // With newMembership on, Donate is a link to the Give page.
    const donateButton = within(brand as HTMLElement).getByRole('link', { name: 'Donate' })
    expect(logo.compareDocumentPosition(donateButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // The navy columns are all there, and one Appearance control.
    expect(within(footer).getAllByRole('navigation').map((nav) => nav.getAttribute('aria-labelledby'))).toHaveLength(4)
    expect(within(footer).getAllByRole('group')).toHaveLength(1)
    expect(within(footer).getByRole('button', { name: 'Automatic' })).toBeTruthy()
    // The brand block keeps its buttons and leaves the name to the footer's bottom line.
    expect(footer.querySelectorAll('[data-slot="lca-mark"]')).toHaveLength(0)
  })

  it('draws the logo at 64 pixels on a phone', () => {
    windowOf(390)
    const { container } = draw(<Footer />, '/')
    const logo = container.querySelector('[data-slot="footer-logo"] img')!
    expect([logo.getAttribute('width'), logo.getAttribute('height')]).toEqual(['64', '64'])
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
