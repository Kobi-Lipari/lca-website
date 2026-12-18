// @vitest-environment jsdom
//
// The Page not found page and /signup, asked for by the chrome design review
// that followed decision 118, both behind the chrome (newNav and newLook,
// chromeOn in src/lib/nav.ts):
//
// - src/pages/NotFoundPage.tsx on its own: the site's hero reading "Page not
//   found", one plain line under it, then Home (to /, the navy primary) and
//   Tournaments (to /tournaments, outlined), each at least 44 pixels tall,
//   and the page's title. A link to /search shows only with site search on
//   (searchOn, siteSearch inside the chrome); with it off nothing about
//   search shows.
// - src/App.tsx drawn whole, as a visitor gets it: with the chrome on, an
//   unknown address draws that page in the main area, and /signup arrives at
//   /register with its query kept, replacing the history entry. With the
//   chrome off, and with newNav or newLook on alone, an unknown address draws
//   nothing in the main area and /signup stays where it is, drawing nothing,
//   as before.
//
// Every call is answered here, so nothing leaves the test.
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { useEffect } from 'react'
import { MemoryRouter, useLocation, useNavigationType } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'

vi.setConfig({ testTimeout: 15000 })

const flags = vi.hoisted(() => ({ newNav: false, newLook: false, siteSearch: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (typeof key === 'string' && key in flags ? flags[key as keyof typeof flags] : Reflect.get(target, key)),
    }),
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getAnnouncements: async () => ({ announcements: [] }),
}))
vi.mock('@/pages/RegisterPage', () => ({ RegisterPage: () => <h1>The register page</h1> }))

const { default: App } = await import('@/App')
const { AuthContext } = await import('@/contexts/auth-context')
const { NotFoundPage } = await import('@/pages/NotFoundPage')

const LINE = 'The page you asked for is not here. It may have moved, or the address may have a typo.'
const TITLE = 'Page not found | Louisiana Chess Association'

const visitor = {
  user: null, session: null, member: null, role: 'member', seats: [], managedClubs: [], isBoardMember: false,
  assuranceLevel: null, mfaRequired: false, loading: false, memberLoading: false, directedTournamentIds: [], signOut: async () => {},
  impersonating: null, exitImpersonation: async () => {},
} as unknown as AuthContextValue

/** Where the router is, and how it got there, after each draw. */
const here = { path: '', type: '' }
function Where() {
  const location = useLocation()
  const type = useNavigationType()
  useEffect(() => {
    here.path = `${location.pathname}${location.search}`
    here.type = type
  }, [location, type])
  return null
}

/** Sets the switches a case reads. */
function set(on: Partial<typeof flags>) {
  Object.assign(flags, { newNav: false, newLook: false, siteSearch: false }, on)
}

let asked: string[] = []
beforeEach(() => {
  set({})
  asked = []
  here.path = ''
  here.type = ''
  document.title = 'Before'
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    asked.push(String(url))
    return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** The page on its own, at an unknown address. */
function page() {
  return render(
    <MemoryRouter initialEntries={['/no-such-page']}>
      <NotFoundPage />
    </MemoryRouter>,
  )
}

/** The whole site at an address. */
async function site(path: string) {
  let view: ReturnType<typeof render> | undefined
  await act(async () => {
    view = render(
      <AuthContext.Provider value={visitor}>
        <MemoryRouter initialEntries={[path]}>
          <App />
          <Where />
        </MemoryRouter>
      </AuthContext.Provider>,
    )
  })
  await act(async () => {})
  return view!.container.querySelector('main')!
}

describe('the Page not found page', () => {
  beforeEach(() => set({ newNav: true, newLook: true }))

  it('reads "Page not found" in the site\'s navy hero, with one plain line under it and the page\'s title', () => {
    const { container } = page()
    const heading = screen.getByRole('heading', { level: 1 })
    expect(heading.textContent).toBe('Page not found')
    const hero = heading.closest('section')!
    expect(hero.className).toContain('bg-brand-navy')
    expect(hero.className).toContain('border-lca-gold')
    expect(screen.getAllByRole('heading')).toHaveLength(1)
    const line = screen.getByText(LINE)
    expect(line.tagName).toBe('P')
    expect(hero.contains(line)).toBe(false)
    expect(container.querySelectorAll('p')).toHaveLength(1)
    expect(document.title).toBe(TITLE)
  })

  it('has two buttons, Home to / in the navy primary first and Tournaments to /tournaments outlined, each at least 44 pixels tall', () => {
    page()
    const links = screen.getAllByRole('link')
    expect(links.map((a) => [a.textContent?.trim(), a.getAttribute('href')])).toEqual([['Home', '/'], ['Tournaments', '/tournaments']])
    const [home, tournaments] = links
    expect(home.getAttribute('data-slot')).toBe('button')
    // The navy primary, the Do role of docs/style/buttons.md: going home commits to nothing, so it is not gold.
    expect(home.getAttribute('data-variant')).toBe('do')
    expect(home.className.split(/\s+/)).toEqual(expect.arrayContaining(['bg-primary', 'text-primary-foreground']))
    expect(home.className).not.toContain('lca-gold')
    expect(tournaments.getAttribute('data-slot')).toBe('button')
    expect(tournaments.getAttribute('data-variant')).toBe('outline')
    for (const link of links) {
      expect(link.className.split(/\s+/)).toContain('min-h-11')
      // The focus ring the site's buttons draw.
      expect(link.className).toContain('focus-visible:ring-3')
      // Their icons are not read out.
      for (const icon of link.querySelectorAll('svg')) expect(icon.getAttribute('aria-hidden')).toBe('true')
    }
    // The two wrap onto lines of their own before the page would scroll sideways.
    expect(home.parentElement!.className.split(/\s+/)).toEqual(expect.arrayContaining(['flex', 'flex-wrap']))
  })

  it('shows nothing about search with site search off', () => {
    const { container } = page()
    expect(screen.queryByRole('link', { name: /search/i })).toBeNull()
    expect(container.querySelector('a[href="/search"]')).toBeNull()
    expect(container.textContent).not.toMatch(/search/i)
  })

  it('offers a link to /search, after the two buttons, with site search on', () => {
    set({ newNav: true, newLook: true, siteSearch: true })
    page()
    const search = screen.getByRole('link', { name: 'Search the site' })
    expect(search.getAttribute('href')).toBe('/search')
    expect(search.className.split(/\s+/)).toContain('min-h-11')
    expect(search.className).toContain('focus-visible:ring-3')
    expect(screen.getAllByRole('link').map((a) => a.textContent?.trim())).toEqual(['Home', 'Tournaments', 'Search the site'])
  })

  it('shows nothing about search with siteSearch set while the chrome is off, since search lives inside the chrome', () => {
    set({ siteSearch: true })
    const { container } = page()
    expect(container.textContent).not.toMatch(/search/i)
  })
})

describe('with the chrome on, in the whole site', () => {
  beforeEach(() => set({ newNav: true, newLook: true }))

  it('draws the Page not found page in the main area at an unknown address, and leaves the address as it is', async () => {
    const main = await site('/no-such-page?from=old-link')
    expect(await within(main).findByRole('heading', { level: 1, name: 'Page not found' }, { timeout: 10000 })).toBeTruthy()
    expect(within(main).getByText(LINE)).toBeTruthy()
    expect(within(main).getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/')
    expect(within(main).getByRole('link', { name: 'Tournaments' }).getAttribute('href')).toBe('/tournaments')
    expect(within(main).queryByRole('link', { name: 'Search the site' })).toBeNull()
    expect(here.path).toBe('/no-such-page?from=old-link')
    expect(document.title).toBe(TITLE)
    expect(asked.filter((url) => !url.startsWith('/'))).toEqual([])
  })

  it('draws it at an unknown address under a known section too', async () => {
    const main = await site('/tournaments/fx-t-open/no-such-part')
    expect(await within(main).findByRole('heading', { level: 1, name: 'Page not found' }, { timeout: 10000 })).toBeTruthy()
  })

  it('offers the link to /search there with site search on', async () => {
    set({ newNav: true, newLook: true, siteSearch: true })
    const main = await site('/no-such-page')
    await within(main).findByRole('heading', { level: 1, name: 'Page not found' }, { timeout: 10000 })
    expect(within(main).getByRole('link', { name: 'Search the site' }).getAttribute('href')).toBe('/search')
  })

  it('sends /signup on to /register, keeping the query and replacing the history entry', async () => {
    const main = await site('/signup?next=%2Fdashboard&club=example')
    expect(await within(main).findByRole('heading', { level: 1, name: 'The register page' }, { timeout: 10000 })).toBeTruthy()
    expect(here.path).toBe('/register?next=%2Fdashboard&club=example')
    expect(here.type).toBe('REPLACE')
    expect(within(main).queryByRole('heading', { name: 'Page not found' })).toBeNull()
  })

  it('sends a bare /signup on to a bare /register', async () => {
    const main = await site('/signup')
    await within(main).findByRole('heading', { level: 1, name: 'The register page' }, { timeout: 10000 })
    expect(here.path).toBe('/register')
  })
})

describe('with the chrome off, as before', () => {
  const OFF = [
    ['every switch off', {}],
    ['newNav on alone', { newNav: true }],
    ['newLook on alone', { newLook: true }],
    ['siteSearch on without the chrome', { siteSearch: true }],
  ] as const

  it.each(OFF)('with %s, an unknown address draws nothing in the main area', async (_name, on) => {
    set(on)
    const main = await site('/no-such-page')
    expect(main.textContent).toBe('')
    expect(screen.queryByRole('heading', { name: 'Page not found' })).toBeNull()
    expect(here.path).toBe('/no-such-page')
    expect(document.title).toBe('Before')
  })

  it.each(OFF)('with %s, /signup stays where it is and draws nothing in the main area', async (_name, on) => {
    set(on)
    const main = await site('/signup?next=%2Fdashboard')
    expect(main.textContent).toBe('')
    expect(here.path).toBe('/signup?next=%2Fdashboard')
    expect(here.type).toBe('POP')
    expect(screen.queryByRole('heading', { name: 'The register page' })).toBeNull()
  })
})
