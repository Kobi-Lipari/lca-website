// @vitest-environment jsdom
//
// My LCA with dashboardRail (decision 126, step 3), drawn whole by the real
// page with fetch stubbed: off, the page is the tabs page it was; on, from
// 768 pixels, the rail; on, below 768, a bar of tabs and a More sheet (steps 5 and 6). ?view=classic draws
// the tabs page of the same person. Failed loads show one alert and Try again
// asks again. No request leaves the test.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { BottomDock, DockProvider } from '@/components/layout/BottomDock'
import { MobileAppBar } from '@/components/layout/MobileAppBar'

const flags = vi.hoisted(() => ({ dashboardTabs: true, dashboardRail: false, mailOnePage: false }))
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
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok-rail' } } }) } },
}))

const { DashboardPage } = await import('@/pages/DashboardPage')

const ME = {
  id: 'm-rail-1', email: 'm-rail-1@example.org', full_name: 'Sample Person', first_name: 'Sample', last_name: 'Person', uscf_id: null, uscf_rating: null,
  uscf_rating_updated_at: null, membership_status: 'active', membership_expiry: '2027-12-31', membership_type: 'adult', guardian_id: null,
  uscf_expiration: null, club_id: null, created_at: '2025-01-04 18:00:00', role: 'member',
}
const ENTRY = {
  id: 'r-1', tournament_id: 't-1', section: 'Open', payment_status: 'pending', withdrawn_at: null, waitlisted_at: null, registered_at: '2026-11-01 15:00:00',
  tournament_name: 'Sample Winter Open', tournament_date: '2099-01-09', tournament_location: 'Example City, LA', member_id: 'm-rail-1',
  payment_amount: 25, tournament_end_date: null, tournament_is_rated: 1, first_round_at: '2099-01-09 09:30', registration_closes_at: null, is_child_entry: 0, player_name: 'Sample Person',
}

let wide = true
/** The window under 480 pixels tall, where the dock draws nothing. */
let short = false
let meFails = 0
let tickets: unknown[] = []

beforeEach(() => {
  flags.dashboardTabs = true
  flags.dashboardRail = true
  wide = true
  short = false
  meFails = 0
  tickets = []
  Element.prototype.scrollIntoView = vi.fn()
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('min-width: 768px') ? wide : query.includes('max-height: 479.98px') ? short : false,
    media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false, onchange: null,
  }))
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const path = url.split('?')[0]
    const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
    if (path === '/api/me') {
      if (meFails > 0) { meFails -= 1; return reply(500, { error: 'The server is down' }) }
      return reply(200, { member: ME, registrations: [ENTRY], directedTournaments: [], children: [{ id: 'c-1', full_name: 'Robin Sample' }] })
    }
    if (path === '/api/support') return reply(200, { tickets })
    if (path === '/api/me/children') return reply(200, { children: [{ id: 'c-1', full_name: 'Robin Sample', uscf_id: null, uscf_rating: null, membership_status: 'none', membership_expiry: null, membership_type: null, created_at: '2026-01-01' }] })
    if (path === '/api/me/media-manager') return reply(200, { mediaManager: false, secondFactor: false })
    return reply(404, { error: 'Not found' })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** The phone's frame with the site's chrome on: its dock's provider, the app bar, the page and the dock. */
function inChrome(page: React.ReactNode) {
  return (
    <DockProvider>
      <MobileAppBar />
      {page}
      <BottomDock />
    </DockProvider>
  )
}

function draw(entry = '/dashboard', as: Record<string, unknown> = {}, chrome = false) {
  const auth = {
    user: { id: ME.id, email: ME.email }, member: ME, session: null, role: 'member', loading: false, memberLoading: false, seats: [], managedClubs: [],
    isBoardMember: false, assuranceLevel: 'aal1', mfaRequired: false, impersonating: null, directedTournaments: [], directedTournamentIds: [], ...as,
  } as unknown as AuthContextValue
  const routes = <Routes><Route path="/dashboard" element={<DashboardPage />} /><Route path="*" element={<h1>Another page</h1>} /></Routes>
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[entry]}>
        {chrome ? inChrome(routes) : routes}
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

const rail = () => screen.findByRole('navigation', { name: 'My LCA sections' }, { timeout: 5000 })
const tabs = () => screen.findByRole('tablist', { name: 'My LCA' }, { timeout: 5000 })

describe('dashboardRail', () => {
  it('off: the tabs page, and no rail', async () => {
    flags.dashboardRail = false
    draw()
    await tabs()
    expect(screen.queryByRole('navigation', { name: 'My LCA sections' })).toBeNull()
  })

  it('on, 768 pixels and wider: the rail with Home, the pay row and the next event', async () => {
    draw()
    const nav = await rail()
    expect(nav.textContent).toContain('Registrations')
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(await screen.findByText('Pay for your entry in Sample Winter Open')).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Pay now, Pay for your entry/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: /^Registrations, 1 with payment pending$/ })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('My LCA')
  })

  it('on, below 768 pixels: one column with a bar of four tabs and More, no side rail and no tablist', async () => {
    wide = false
    draw()
    const nav = await rail()
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.getAllByRole('navigation', { name: 'My LCA sections' })).toHaveLength(1)
    const names = Array.from(nav.querySelectorAll('a, button')).map((el) => el.textContent?.replace(/^\d+/, '').trim())
    expect(names).toEqual(['Home', 'Registrations', 'Membership', 'Family', 'More'])
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.queryByRole('link', { name: 'Skip to My LCA content' })).toBeNull()
    expect(screen.getByRole('link', { name: /^Home/ }).getAttribute('aria-current')).toBe('page')
  })

  it('on, below 768 pixels: More opens a sheet with Account and no way to the tabs page; choosing Profile opens it and focuses its heading', async () => {
    wide = false
    draw()
    await rail()
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText('Account')).toBeTruthy()
    expect(within(sheet).queryByRole('link', { name: 'More of My LCA' })).toBeNull()
    fireEvent.click(within(sheet).getByRole('link', { name: 'Profile' }))
    const h2 = await screen.findByRole('heading', { level: 2, name: 'Profile' })
    await waitFor(() => expect(document.activeElement).toBe(h2))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: 'More' }).getAttribute('aria-current')).toBe('page')
  })

  it('on, below 768 pixels: the More sheet lists the role groups before Account, counts spoken only when known, and a role item opens with the focus on its heading', async () => {
    wide = false
    const director = { role: 'tournament_director', directedTournaments: [{ id: 't-9', name: 'Sample Open', date: '2099-02-01' }] }
    draw('/dashboard', director)
    const nav = await rail()
    expect(within(nav).queryByRole('link', { name: /^Events you direct/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    const sheet = await screen.findByRole('dialog')
    const labels = Array.from(sheet.querySelectorAll('p[id^="rail-sheet-"]')).map((el) => el.textContent)
    expect(labels).toEqual(['Tournaments', 'Account'])
    expect(within(sheet).getByRole('link', { name: /^Events you direct, 1 waiting$/ })).toBeTruthy()
    for (const name of ['Profile', 'Security', 'Support']) expect(within(sheet).getByRole('link', { name: new RegExp(`^${name}`) })).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('link', { name: /^Events you direct/ }))
    const h2 = await screen.findByRole('heading', { level: 2, name: 'Events you direct' })
    await waitFor(() => expect(document.activeElement).toBe(h2))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: 'More' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Manage Sample Open' }).getAttribute('href')).toBe('/admin/tournaments/t-9')
  })

  it('on, below 768 pixels: a role count that is unknown is not spoken in the sheet, and a club rep reaches My club from it', async () => {
    wide = false
    draw('/dashboard', { role: 'lca_admin', member: { ...ME, role: 'lca_admin' } })
    await rail()
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByRole('link', { name: 'Waiting for an admin' })).toBeTruthy()
    cleanup()
    draw('/dashboard', { role: 'club_rep', member: { ...ME, role: 'club_rep', club_id: 'club-1' } })
    await rail()
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('link', { name: 'My club' }))
    expect(await screen.findByRole('link', { name: 'Edit club page' })).toBeTruthy()
  })

  it('on, below 768 pixels, old addresses still open their items', async () => {
    wide = false
    draw('/dashboard?tab=membership')
    expect(await screen.findByRole('heading', { level: 2, name: 'Membership' })).toBeTruthy()
    cleanup()
    draw('/dashboard#security')
    expect(await screen.findByRole('heading', { level: 2, name: 'Security' })).toBeTruthy()
    cleanup()
    draw('/dashboard?view=classic')
    await tabs()
  })

  it('opens an item by its address, and Registrations by #registrations too', async () => {
    draw('/dashboard?tab=registrations')
    await rail()
    expect(await screen.findByRole('heading', { level: 2, name: 'Registrations' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /^Registrations/ }).getAttribute('aria-current')).toBe('page')
    cleanup()
    draw('/dashboard#registrations')
    expect(await screen.findByRole('heading', { level: 2, name: 'Registrations' })).toBeTruthy()
    cleanup()
    draw('/dashboard?tab=membership')
    expect(await screen.findByRole('heading', { level: 2, name: 'Membership' })).toBeTruthy()
  })

  it('?family=setup opens Family with its add form', async () => {
    draw('/dashboard?tab=family&family=setup')
    expect(await screen.findByRole('heading', { level: 2, name: 'Family' })).toBeTruthy()
    // A member with an adult plan and no family plan: the card still shows with familyView; it holds the children list.
    expect(await screen.findByRole('button', { name: 'Robin Sample' })).toBeTruthy()
  })

  it('the old addresses of Profile, Security and Support open their rail items, and classic still draws the tabs', async () => {
    tickets = [{ id: 'tk-1', subject: 'Cannot see my entry', status: 'answered', last_message: 'Fixed', message_count: 2, updated_at: '2026-12-01 10:00:00' }]
    for (const [entry, name] of [['/dashboard?tab=profile', 'Profile'], ['/dashboard#security', 'Security'], ['/dashboard?tab=support', 'Support'], ['/dashboard?tab=security', 'Security']] as const) {
      draw(entry)
      await rail()
      expect(screen.queryByRole('tablist', { name: 'My LCA' })).toBeNull()
      expect(screen.getByRole('heading', { level: 2, name })).toBeTruthy()
      expect(screen.getByRole('link', { name: new RegExp(`^${name}`) }).getAttribute('aria-current')).toBe('page')
      cleanup()
    }
    draw('/dashboard?view=classic&tab=profile')
    await tabs()
  })

  it('Account: Profile edits in place, Security asks for the passwords and points to two-factor, Support lists tickets one level under its heading', async () => {
    tickets = [{ id: 'tk-1', subject: 'Cannot see my entry', status: 'answered', last_message: 'Fixed', message_count: 2, updated_at: '2026-12-01 10:00:00' }]
    draw('/dashboard?tab=profile')
    await rail()
    expect(screen.getByRole('heading', { level: 3, name: 'Profile' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect(await screen.findByRole('button', { name: /Save/ })).toBeTruthy()
    cleanup()

    draw('/dashboard?tab=security')
    await rail()
    expect(screen.getByRole('heading', { level: 3, name: 'Security' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Manage two-factor' }).getAttribute('href')).toBe('/account/security')
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect(screen.getByLabelText('Current Password')).toBeTruthy()
    expect(screen.getByLabelText('New Password')).toBeTruthy()
    cleanup()

    draw('/dashboard?tab=support')
    await rail()
    expect(screen.getByRole('heading', { level: 3, name: 'My Support Tickets' })).toBeTruthy()
    expect((await screen.findByRole('link', { name: /Cannot see my entry/ })).getAttribute('href')).toBe('/support?ticket=tk-1')
    expect(screen.getByRole('link', { name: /New ticket/ }).getAttribute('href')).toBe('/support?new=1')
    expect(await screen.findByRole('link', { name: 'Support, 1 waiting' })).toBeTruthy()
  })

  it('the rail has an Account group with Profile, Payments, Security and Support, and the tabs page keeps its own headings', async () => {
    draw()
    const nav = await rail()
    const account = nav.querySelector('ul[aria-labelledby="rail-group-account"]') as HTMLElement
    expect(account.querySelectorAll('li a')).toHaveLength(4)
    cleanup()
    draw('/dashboard?view=classic&tab=security')
    await tabs()
    expect(screen.getByRole('heading', { level: 2, name: 'Security' })).toBeTruthy()
  })

  it('the temporary "More of My LCA" item is gone, and ?view=classic still draws the tabs page of the same person', async () => {
    draw()
    await rail()
    expect(screen.queryByRole('link', { name: 'More of My LCA' })).toBeNull()
    cleanup()
    draw('/dashboard?view=classic')
    await tabs()
  })

  it('a failed load is one alert with Try again, which asks again', async () => {
    meFails = 1
    draw()
    const alert = await screen.findByRole('alert')
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(alert.textContent).toContain('The server is down')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await rail()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows the loading shape first, spoken as "Loading your page"', async () => {
    draw()
    expect(screen.getByRole('status').textContent).toContain('Loading your page')
    await rail()
  })

  it('a failed tickets read is left out, never drawn as 0', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const path = url.split('?')[0]
      if (path === '/api/me') return new Response(JSON.stringify({ member: ME, registrations: [], directedTournaments: [], children: [] }), { status: 200 })
      return new Response('{}', { status: 500 })
    }))
    draw()
    await rail()
    await waitFor(() => expect(screen.getByRole('link', { name: 'Home' })).toBeTruthy())
    expect(document.body.textContent).not.toMatch(/\b0 waiting\b/)
  })

  it('a club rep has the My club group, and the old roles addresses open its item', async () => {
    const rep = { role: 'club_rep', member: { ...ME, role: 'club_rep', club_id: 'club-1' } }
    draw('/dashboard?tab=roles', rep)
    const nav = await rail()
    expect(nav.textContent).toContain('My club')
    expect(await screen.findByRole('heading', { level: 2, name: 'My club' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Edit club page' }).getAttribute('href')).toBe('/my/club/club-1')
    expect(screen.getByRole('link', { name: 'My club' }).getAttribute('aria-current')).toBe('page')
    cleanup()
    draw('/dashboard#role-club', rep)
    await rail()
    expect(await screen.findByRole('heading', { level: 2, name: 'My club' })).toBeTruthy()
    cleanup()
    draw('/dashboard?tab=club', rep)
    await rail()
    expect(await screen.findByRole('link', { name: 'Edit club page' })).toBeTruthy()
  })

  it('a person with no role sees no role group, and a role address opens Home', async () => {
    draw('/dashboard?tab=roles')
    const nav = await rail()
    expect(nav.textContent).not.toContain('My club')
    expect(nav.textContent).not.toContain('Admin')
    expect(await screen.findByRole('heading', { level: 2, name: 'Home' })).toBeTruthy()
  })

  it('a tournament director has Events you direct, drawn from the same card as the roles tab', async () => {
    const director = { role: 'tournament_director', directedTournaments: [{ id: 't-9', name: 'Sample Open', date: '2099-02-01' }] }
    draw('/dashboard?tab=tournaments', director)
    const nav = await rail()
    expect(nav.textContent).toContain('Tournaments')
    expect(await screen.findByRole('heading', { level: 2, name: 'Events you direct' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Manage Sample Open' }).getAttribute('href')).toBe('/admin/tournaments/t-9')
    expect(screen.getByRole('link', { name: /^Events you direct, 1 waiting$/ })).toBeTruthy()
  })

  it('an unknown role queue is not drawn as 0: an admin whose region answer fails gets no count on Waiting for an admin', async () => {
    draw('/dashboard?tab=admin', { role: 'lca_admin', member: { ...ME, role: 'lca_admin' } })
    const nav = await rail()
    expect(await screen.findByRole('heading', { level: 2, name: 'Waiting for an admin' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Waiting for an admin' })).toBeTruthy()
    expect(nav.textContent).not.toMatch(/Waiting for an admin\s*0/)
  })
})

// With the site's chrome on there is one bar at a phone's foot: the section bar, in place of the site's tab bar.
describe('dashboardRail on a phone inside the chrome', () => {
  const director = { role: 'tournament_director', directedTournaments: [{ id: 't-9', name: 'Sample Open', date: '2099-02-01' }] }
  const menu = () => screen.findByRole('dialog', { name: 'Menu' }, { timeout: 5000 })
  const menuTab = () => within(screen.getByRole('navigation', { name: 'My LCA sections' })).getByRole('button', { name: 'Menu' })

  it('draws the section bar in the dock with Menu as its last tab and no tab bar of the site', async () => {
    wide = false
    draw('/dashboard', {}, true)
    const nav = await rail()
    const names = Array.from(nav.querySelectorAll('a, button')).map((el) => el.textContent?.replace(/^\d+/, '').trim())
    expect(names).toEqual(['Home', 'Registrations', 'Membership', 'Family', 'Menu'])
    expect(nav.closest('[data-slot="bottom-dock"]')).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'More' })).toBeNull()
  })

  it('Menu lists the role groups and Account first, then the site Menu with Home, Search, Tournaments and Clubs, and Escape gives the focus back', async () => {
    wide = false
    draw('/dashboard', director, true)
    await rail()
    const tab = menuTab()
    tab.focus()
    fireEvent.click(tab)
    const sheet = await menu()
    const headings = Array.from(sheet.querySelectorAll('h3')).map((el) => el.textContent)
    expect(headings.slice(0, 2)).toEqual(['Tournaments', 'Account'])
    expect(headings).toContain('Explore')
    const page = sheet.querySelector('[data-slot="menu-sheet-page"]') as HTMLElement
    const band = sheet.querySelector('[data-slot="menu-sheet-band"]') as HTMLElement
    expect(page.compareDocumentPosition(band) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(page).getByRole('link', { name: 'Events you direct, 1 waiting' })).toBeTruthy()
    const sections = sheet.querySelector('[data-slot="menu-sheet-sections"]') as HTMLElement
    expect(within(sections).getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/')
    expect(within(sections).getByRole('link', { name: 'Search' }).getAttribute('href')).toBe('/search')
    for (const name of ['Tournaments', 'Clubs']) expect(within(sections).getByRole('button', { name })).toBeTruthy()
    expect(tab.getAttribute('aria-expanded')).toBe('true')
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(tab))
  })

  it('choosing one of the page links opens it, moves the focus to its heading and marks Menu and the link', async () => {
    wide = false
    draw('/dashboard', {}, true)
    await rail()
    fireEvent.click(menuTab())
    fireEvent.click(within(await menu()).getByRole('link', { name: 'Profile' }))
    const h2 = await screen.findByRole('heading', { level: 2, name: 'Profile' })
    await waitFor(() => expect(document.activeElement).toBe(h2))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(menuTab().getAttribute('aria-current')).toBe('page')
    fireEvent.click(menuTab())
    expect(within(await menu()).getByRole('link', { name: 'Profile' }).getAttribute('aria-current')).toBe('page')
  })

  it('in a short window, where there is no dock, the bar is at the page\'s foot and its Menu and the app bar\'s open the same sheet', async () => {
    wide = false
    short = true
    draw('/dashboard', {}, true)
    const nav = await rail()
    expect(nav.closest('[data-slot="bottom-dock"]')).toBeNull()
    fireEvent.click(menuTab())
    expect((await menu()).querySelector('[data-slot="menu-sheet-page"]')).toBeTruthy()
    cleanup()
    draw('/dashboard', {}, true)
    await rail()
    fireEvent.click(document.querySelector('[data-slot="app-bar"] [data-slot="menu-button"]') as HTMLElement)
    expect((await menu()).querySelector('[data-slot="menu-sheet-page"]')).toBeTruthy()
  })

  it('leaving My LCA brings the site tab bar back, and its Menu holds no page links', async () => {
    wide = false
    draw('/dashboard', {}, true)
    await rail()
    fireEvent.click(menuTab())
    fireEvent.click(within(await menu()).getByRole('link', { name: 'Home' }))
    await screen.findByRole('heading', { name: 'Another page' })
    const main = screen.getByRole('navigation', { name: 'Main' })
    fireEvent.click(within(main).getByRole('button', { name: 'Menu' }))
    const sheet = await menu()
    expect(sheet.querySelector('[data-slot="menu-sheet-page"]')).toBeNull()
    expect(within(sheet).queryByRole('link', { name: 'Search' })).toBeNull()
  })
})
