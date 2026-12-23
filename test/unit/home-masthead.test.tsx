// @vitest-environment jsdom
//
// The home page's tucked masthead (build spec 5.1), the Menu sheet's two buttons and the colophon footer (5.10), drawn
// under a router and a sign-in context, with the switches they read set through a mocked FEATURES:
//
// - the plain parts: the ruled line's links in the spec's order, each address from the navigation model, the join
//   link by the join slot (Join, Renew, none), and the footer's row in the spec's order with Donate a button while it
//   has no page of its own and a link to /give once newMembership gives it one
// - the width's layout: phone up to 600 pixels, tablet 601 to 900 and desktop 901 and up, from the browser's media queries
// - the masthead in each layout: desktop with Search, the logo, the name, Log in and Donate and the ruled line;
//   tablet with no Donate; phone with the magnifier, the two-line name and Join; no strip in any of them
// - signed in, Log in becomes My LCA with its menu, and Join follows the status (Renew, none for an active member)
// - the page's header: the masthead on the home page with the switch on, the condensed bar on any other page and
//   with the switch off, and, once the masthead has left the screen, the condensed bar fixed in its place with the
//   masthead inert; not folded in the reflow fallback
// - the Menu sheet: Donate in gold and Contact outlined under the sections, the small line under them, and the More
//   card without the two rows they replace; none of it with the switch off
// - the colophon footer: the logo and name, the italic line, the row of links, Appearance as Light, Dark and
//   Automatic with the chosen one pressed; the footer above with the switch off; nothing about a card
import './holdChampionsPageOff'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { User } from '@supabase/supabase-js'
import { MemoryRouter } from 'react-router-dom'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiMember } from '@/areas/membership/api'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

// navyFamily, the navy header and footer family, is on for the site; held off here, where today's header and footer are
// read. The family's own header and footer are read in test/unit/navy-family.test.tsx.
const flags = vi.hoisted(() => ({ navyFamily: false, newLook: true, newNav: true, siteSearch: true, mastheadTucked: true, footerColophon: true, newMembership: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  const switched = Object.fromEntries(Object.keys(flags).map((name) => [name, { get: () => flags[name as keyof typeof flags], enumerable: true }]))
  return { ...real, FEATURES: Object.defineProperties({ ...real.FEATURES }, switched) }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const { Masthead } = await import('@/components/layout/Masthead')
const { Navbar } = await import('@/components/layout/Navbar')
const { Footer } = await import('@/components/layout/Footer')
const { MobileMenu } = await import('@/components/layout/MobileMenu')
const { colophonLinks, joinLink, ruledLinks, SHEET_AFFILIATE_LINE } = await import('@/components/layout/mastheadParts')
const { mastheadFormFor } = await import('@/hooks/useMastheadForm')

function visitor(status?: ApiMember['membership_status']): AuthContextValue {
  const signed = status !== undefined
  return {
    user: signed ? ({ id: 'fx-m-masthead' } as User) : null,
    session: null,
    member: signed ? ({ id: 'fx-m-masthead', membership_status: status, membership_expiry: '2027-06-30' } as ApiMember) : null,
    role: 'member',
    seats: [],
    managedClubs: [],
    isBoardMember: false,
    assuranceLevel: signed ? 'aal1' : null,
    mfaRequired: false,
    directedTournaments: [],
    directedTournamentIds: [],
    registrations: [],
    loading: false,
    memberLoading: false,
    signOut: async () => {},
  } as unknown as AuthContextValue
}

function draw(node: React.ReactNode, path = '/', auth: AuthContextValue = visitor()) {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>{node}</MemoryRouter>
    </AuthContext.Provider>,
  )
}

beforeEach(() => {
  flags.newLook = true
  flags.newNav = true
  flags.siteSearch = true
  flags.mastheadTucked = true
  flags.footerColophon = true
  flags.newMembership = false
  document.documentElement.removeAttribute('style')
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the plain parts', () => {
  it('lists the ruled line in the spec\'s order, each address from the navigation model', () => {
    expect(ruledLinks().map((l) => [l.label, l.href])).toEqual([
      ['Tournaments', '/tournaments'],
      ['Clubs', '/clubs'],
      ['Scholastic', '/scholastic'],
      ['News', '/news'],
      ['State champions', '/about/champions'],
      ['Membership', '/membership'],
      ['About', '/about'],
    ])
  })

  it('gives Join, Renew or nothing by the join slot', () => {
    expect(joinLink('joinLca')).toEqual({ id: 'joinLca', label: 'Join', href: '/membership' })
    expect(joinLink('renew')).toEqual({ id: 'renew', label: 'Renew', href: '/renew' }) // the join path's renew, since it is on
    expect(joinLink(null)).toBeNull()
    expect(joinLink(undefined)).toBeNull()
    expect(joinLink('donate')).toBeNull()
  })

  it('lists the footer\'s row in the spec\'s order, with Donate a button until the Give page exists', () => {
    expect(colophonLinks().map((l) => [l.label, l.href])).toEqual([
      ['Tournaments', '/tournaments'],
      ['Clubs', '/clubs'],
      ['Scholastic', '/scholastic'],
      ['News', '/news'],
      ['State champions', '/about/champions'],
      ['Membership', '/membership'],
      ['Board and regions', '/about/board'],
      ['Bylaws and rules', '/about/bylaws'],
      ['Contact', '/contact'],
      ['Donate', null],
    ])
    flags.newMembership = true
    expect(colophonLinks().at(-1)).toMatchObject({ label: 'Donate', href: '/give' })
  })

  it('picks the layout from the spec\'s widths', () => {
    expect([390, 600, 601, 820, 900, 901, 1200, 1440].map(mastheadFormFor)).toEqual(['phone', 'phone', 'tablet', 'tablet', 'tablet', 'desktop', 'desktop', 'desktop'])
  })

  it('words the sheet\'s small line as the spec writes it', () => {
    expect(SHEET_AFFILIATE_LINE).toBe('US Chess state affiliate · since 1915')
  })
})

describe('the masthead', () => {
  it('draws the desktop layout: Search, the logo and name, Log in, Donate and the ruled line with a gold Join', () => {
    draw(<Masthead form="desktop" />)
    const header = screen.getByRole('banner')
    expect(header.getAttribute('data-form')).toBe('desktop')
    expect(header.hasAttribute('data-home-heritage')).toBe(true)
    expect(within(header).getByRole('link', { name: 'The Louisiana Chess Association, home' }).getAttribute('href')).toBe('/')
    expect(within(header).getByText('The Louisiana Chess Association')).toBeTruthy()
    expect(within(header).getByRole('link', { name: 'Search' })).toBeTruthy()
    expect(within(header).getByRole('link', { name: 'Log in' }).getAttribute('href')).toBe('/login')
    expect(within(header).getByRole('button', { name: 'Donate' })).toBeTruthy()
    const nav = within(header).getByRole('navigation', { name: 'Main' })
    expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual(['Tournaments', 'Clubs', 'Scholastic', 'News', 'State champions', 'Membership', 'About', 'Join'])
    expect(within(nav).getByRole('link', { name: 'Join' }).className).toContain('font-bold')
    expect(within(nav).getByRole('link', { name: 'Join' }).className).toContain('text-(--hh-acct)')
  })

  it('has no strip: no date, no since-1915 note and no affiliate line, and no heading', () => {
    draw(<Masthead form="desktop" />)
    const header = screen.getByRole('banner')
    expect(header.textContent).not.toMatch(/1915|affiliate|December|Friday/)
    expect(within(header).queryAllByRole('heading')).toHaveLength(0)
  })

  it('leaves Donate out of the tablet layout and draws the smaller ruled line', () => {
    draw(<Masthead form="tablet" />)
    const header = screen.getByRole('banner')
    expect(header.getAttribute('data-form')).toBe('tablet')
    expect(within(header).queryByText('Donate')).toBeNull()
    expect(within(header).getByRole('link', { name: 'Log in' })).toBeTruthy()
    expect(within(header).getByRole('navigation', { name: 'Main' }).className).toContain('text-[13px]')
  })

  it('draws the phone layout: a magnifier, the two-line name and Join, then a double rule, and no Log in or Donate', () => {
    draw(<Masthead form="phone" />)
    const header = screen.getByRole('banner')
    expect(header.getAttribute('data-form')).toBe('phone')
    expect(within(header).queryByRole('navigation')).toBeNull()
    expect(within(header).queryByText('Donate')).toBeNull()
    expect(within(header).queryByRole('link', { name: 'Log in' })).toBeNull()
    expect(within(header).getByText('The Louisiana')).toBeTruthy()
    expect(within(header).getByText('Chess Association')).toBeTruthy()
    expect(within(header).getByRole('link', { name: 'Join' }).getAttribute('href')).toBe('/membership')
    expect(within(header).getByRole('link', { name: 'Search' })).toBeTruthy()
    expect(header.querySelector('[data-slot="masthead-rule"]')).not.toBeNull()
  })

  it('leaves Search out while siteSearch is off', () => {
    flags.siteSearch = false
    draw(<Masthead form="desktop" />)
    expect(screen.queryByRole('link', { name: 'Search' })).toBeNull()
  })

  it('shows My LCA with its menu in the place of Log in, and Join by the member\'s status', () => {
    draw(<Masthead form="desktop" />, '/', visitor('none'))
    expect(screen.queryByRole('link', { name: 'Log in' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'My LCA' }))
    expect(screen.getByRole('link', { name: 'My LCA' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Join' })).toBeTruthy()
    cleanup()
    draw(<Masthead form="desktop" />, '/', visitor('expired'))
    expect(screen.getByRole('link', { name: 'Renew' }).getAttribute('href')).toBe('/renew')
    cleanup()
    draw(<Masthead form="desktop" />, '/', visitor('active'))
    expect(screen.getByRole('button', { name: 'My LCA' })).toBeTruthy()
    expect(within(screen.getByRole('navigation', { name: 'Main' })).queryByRole('link', { name: /Join|Renew/ })).toBeNull()
  })

  it('is inert while folded, and leaves the keys to the bar that took its place', () => {
    draw(<Masthead form="desktop" folded />)
    expect(screen.getByRole('banner', { hidden: true }).hasAttribute('inert')).toBe(true)
  })
})

describe('the page\'s header', () => {
  it('draws the masthead on the home page with the switch on, and nothing of it on an inner page', () => {
    draw(<Navbar />, '/')
    expect(document.querySelector('[data-slot="masthead"]')).not.toBeNull()
    cleanup()
    draw(<Navbar />, '/about')
    expect(document.querySelector('[data-slot="masthead"]')).toBeNull()
    expect(screen.getByRole('banner')).toBeTruthy()
  })

  it('keeps the condensed bar on the home page with the switch off', () => {
    flags.mastheadTucked = false
    draw(<Navbar />, '/')
    expect(document.querySelector('[data-slot="masthead"]')).toBeNull()
  })

  it('keeps today\'s header with the chrome off, whatever the switch says', () => {
    flags.newNav = false
    draw(<Navbar />, '/')
    expect(document.querySelector('[data-slot="masthead"]')).toBeNull()
  })

  it('folds into the condensed bar once the masthead has left the top of the window, and unfolds when it is back', () => {
    let callback: IntersectionObserverCallback = () => {}
    class Watch {
      constructor(fn: IntersectionObserverCallback) {
        callback = fn
      }
      observe() {}
      disconnect() {}
      unobserve() {}
      takeRecords() {
        return []
      }
    }
    vi.stubGlobal('IntersectionObserver', Watch)
    draw(<Navbar />, '/')
    expect(document.querySelector('[data-slot="folded-bar"]')).toBeNull()
    const entry = (isIntersecting: boolean, bottom: number) => [{ isIntersecting, boundingClientRect: { bottom } }] as unknown as IntersectionObserverEntry[]
    act(() => callback(entry(false, -20), {} as IntersectionObserver))
    expect(document.querySelector('[data-slot="folded-bar"]')).not.toBeNull()
    expect(document.querySelector('[data-slot="masthead"]').hasAttribute('inert')).toBe(true)
    // Below the window is not gone: only a masthead scrolled up past the top folds.
    act(() => callback(entry(false, 900), {} as IntersectionObserver))
    expect(document.querySelector('[data-slot="folded-bar"]')).toBeNull()
    act(() => callback(entry(true, 80), {} as IntersectionObserver))
    expect(document.querySelector('[data-slot="folded-bar"]')).toBeNull()
    expect(document.querySelector('[data-slot="masthead"]').hasAttribute('inert')).toBe(false)
  })

  it('never folds in the reflow fallback, where the condensed bar scrolls away with the page', () => {
    let callback: IntersectionObserverCallback = () => {}
    class Watch {
      constructor(fn: IntersectionObserverCallback) {
        callback = fn
      }
      observe() {}
      disconnect() {}
    }
    vi.stubGlobal('IntersectionObserver', Watch)
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-height'), addEventListener() {}, removeEventListener() {} }))
    draw(<Navbar />, '/')
    act(() => callback([{ isIntersecting: false, boundingClientRect: { bottom: -20 } }] as unknown as IntersectionObserverEntry[], {} as IntersectionObserver))
    expect(document.querySelector('[data-slot="folded-bar"]')).toBeNull()
  })

  it('draws the layout of the window\'s width from its media queries', () => {
    const at = (width: number) =>
      vi.stubGlobal('matchMedia', (query: string) => {
        const min = /min-width: (\d+)px/.exec(query)
        return { matches: min ? width >= Number(min[1]) : false, addEventListener() {}, removeEventListener() {} }
      })
    for (const [width, form] of [[390, 'phone'], [820, 'tablet'], [1200, 'desktop']] as const) {
      at(width)
      draw(<Masthead />)
      expect(screen.getByRole('banner').getAttribute('data-form')).toBe(form)
      cleanup()
    }
  })
})

describe('the Menu sheet', () => {
  function openSheet() {
    return draw(<MobileMenu open onOpenChange={() => {}} shape="full" id="fx-sheet" returnFocus={() => null} onDonate={() => {}} />)
  }

  it('has Donate in gold and Contact outlined under the sections, and the small line under them', () => {
    openSheet()
    const actions = document.querySelector('[data-slot="menu-sheet-actions"]') as HTMLElement
    expect(actions).not.toBeNull()
    const donate = within(actions).getByRole('button', { name: 'Donate' })
    const contact = within(actions).getByRole('link', { name: 'Contact' })
    expect(contact.getAttribute('href')).toBe('/contact')
    expect(donate.className).toContain('bg-lca-gold')
    expect(contact.className).toContain('border-ink')
    expect(within(actions).getByText('US Chess state affiliate · since 1915')).toBeTruthy()
    const explore = document.querySelector('[data-slot="menu-sheet-sections"]') as HTMLElement
    expect(explore.compareDocumentPosition(actions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('does not repeat the two rows in the More card', () => {
    openSheet()
    const more = document.querySelector('[data-slot="menu-sheet-more"]') as HTMLElement
    expect(within(more).queryByText('Donate')).toBeNull()
    expect(within(more).queryByText('Contact')).toBeNull()
    expect(within(more).getByText('Website help')).toBeTruthy()
  })

  it('makes Donate a link to /give once the Give page exists', () => {
    flags.newMembership = true
    openSheet()
    const actions = document.querySelector('[data-slot="menu-sheet-actions"]') as HTMLElement
    expect(within(actions).getByRole('link', { name: 'Donate' }).getAttribute('href')).toBe('/give')
  })

  it('is the sheet it was with the switch off: no buttons, no line, and both rows in the More card', () => {
    flags.mastheadTucked = false
    openSheet()
    expect(document.querySelector('[data-slot="menu-sheet-actions"]')).toBeNull()
    expect(screen.queryByText('US Chess state affiliate · since 1915')).toBeNull()
    const more = document.querySelector('[data-slot="menu-sheet-more"]') as HTMLElement
    expect(within(more).getByText('Donate')).toBeTruthy()
    expect(within(more).getByText('Contact')).toBeTruthy()
  })
})

describe('the colophon footer', () => {
  it('draws the logo and name, the italic line, the row of links and Appearance as Light, Dark and Automatic', () => {
    draw(<Footer />)
    const footer = screen.getByRole('contentinfo')
    expect(footer.getAttribute('data-variant')).toBe('colophon')
    expect(footer.hasAttribute('data-home-heritage')).toBe(true)
    expect(within(footer).getByText('The Louisiana Chess Association')).toBeTruthy()
    expect(within(footer).getByText("Louisiana's chess community since 1915 · US Chess state affiliate")).toBeTruthy()
    const nav = within(footer).getByRole('navigation', { name: 'Footer' })
    expect(Array.from(nav.querySelectorAll('a, button')).map((a) => a.textContent)).toEqual([
      'Tournaments',
      'Clubs',
      'Scholastic',
      'News',
      'State champions',
      'Membership',
      'Board and regions',
      'Bylaws and rules',
      'Contact',
      'Donate',
    ])
    expect(within(nav).getByRole('button', { name: 'Donate' })).toBeTruthy()
    const group = within(footer).getByRole('group', { name: 'Appearance:' })
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['Light', 'Dark', 'Automatic'])
    expect(within(group).getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true')).toHaveLength(1)
  })

  it('says nothing about a card, and nothing printed or mailed', () => {
    draw(<Footer />)
    expect(screen.getByRole('contentinfo').textContent?.toLowerCase()).not.toMatch(/\bcard\b|printed|mailed/)
  })

  it('is the footer it was with the switch off', () => {
    flags.footerColophon = false
    draw(<Footer />)
    expect(screen.getByRole('contentinfo').hasAttribute('data-variant')).toBe(false)
    expect(document.querySelector('[data-slot="trust-line"]')).not.toBeNull()
  })

  it('chooses an appearance and says which is chosen', () => {
    draw(<Footer />)
    const group = screen.getByRole('group', { name: 'Appearance:' })
    fireEvent.click(within(group).getByRole('button', { name: 'Dark' }))
    expect(within(group).getByRole('button', { name: 'Dark' }).getAttribute('aria-pressed')).toBe('true')
    expect(within(group).getByRole('button', { name: 'Light' }).getAttribute('aria-pressed')).toBe('false')
  })
})
