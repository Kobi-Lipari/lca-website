// @vitest-environment jsdom
//
// The dashboard with familyView (decision 104). With the switch on, any adult
// account sees the family card and its "Add a child", family membership or
// not, as the server already allows, and a parent with children sees "Switch
// to" at the top of the page, with Me marked; a child added on the card joins
// the control at once. With the switch off the dashboard is as before: no
// card for a member with no family membership and no children, and no
// control. The real Dashboard runs with fetch stubbed; every name here is
// made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({ dashboardRail: false, familyView: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'familyView' ? flags.familyView : key === 'dashboardRail' ? flags.dashboardRail : Reflect.get(target, key)),
    }),
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'sample-token' } } }) } },
}))

const { DashboardPage } = await import('@/pages/DashboardPage')

const PERSON = {
  id: 'm-family', email: 'player-one@example.org', full_name: 'Player One', uscf_id: null, uscf_rating: null,
  uscf_rating_updated_at: null, membership_status: 'active', membership_expiry: '2027-06-30', membership_type: 'adult',
  guardian_id: null, uscf_expiration: null, club_id: null, created_at: '2025-01-04 18:00:00', role: 'member',
}
const kid = (id: string, name: string) => ({
  id, full_name: name, uscf_id: null, uscf_rating: null, membership_status: 'none', membership_expiry: null, membership_type: null,
  created_at: '2026-01-01 12:00:00', uscf_expiration: null,
})

let children: Array<ReturnType<typeof kid>> = []
let posted: unknown[] = []
beforeEach(() => {
  flags.familyView = true
  children = []
  posted = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.split('?')[0]
    if (path === '/api/me/children' && init?.method === 'POST') {
      posted.push(JSON.parse(String(init.body)))
      children = [...children, kid('c-new', 'Child Three')]
      return new Response(JSON.stringify({ children }), { status: 201 })
    }
    const body = path === '/api/me' ? { member: PERSON, registrations: [], directedTournaments: [], children }
      : path === '/api/support' ? { tickets: [] }
        : path === '/api/me/children' ? { children }
          : null
    return body ? new Response(JSON.stringify(body), { status: 200 }) : new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// With dashboardTabs on, the family card is on Profile for everyone it shows for, a parent too (decision 112).
function draw(entry = '/dashboard?tab=profile') {
  const auth = {
    user: { id: PERSON.id, email: PERSON.email }, member: PERSON, session: null, role: 'member', loading: false, memberLoading: false,
    seats: [], managedClubs: [], isBoardMember: false, assuranceLevel: 'aal1', mfaRequired: false, impersonating: null,
    directedTournaments: [], directedTournamentIds: [],
  } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes><Route path="/dashboard" element={<DashboardPage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}
const settled = () => screen.findByRole('tabpanel', {}, { timeout: 5000 })

describe('the dashboard with the switch on', () => {
  it('shows any adult account the family card and Add a child, with no family membership and no children, and no Switch to', async () => {
    draw()
    await settled()
    const heading = await screen.findByRole('heading', { level: 2, name: 'My family' })
    const card = heading.closest('#family') as HTMLElement
    await waitFor(() => expect(within(card).getByRole('button', { name: /Add a child/ })).toBeTruthy())
    expect(card.textContent).toContain('Add your children to enter them in tournaments from your account.')
    // At least 44 pixels tall, now that every adult meets it.
    expect(within(card).getByRole('button', { name: /Add a child/ }).className).toContain('min-h-11')
    expect(card.textContent).not.toContain('Renew')
    expect(screen.queryByRole('navigation', { name: 'Switch to' })).toBeNull()
  })

  it('puts Switch to at the top for a parent with children, Me marked, and a child added on the card joins it', async () => {
    children = [kid('c1', 'Child One')]
    draw('/dashboard?tab=profile#family')
    await settled()
    const nav = await screen.findByRole('navigation', { name: 'Switch to' })
    expect(within(nav).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href'), a.getAttribute('aria-current')])).toEqual([
      ['Me', '/dashboard', 'page'],
      ['Child One', '/family/c1', null],
    ])
    // The control comes before every card on the page, and before the row of tabs.
    const card = (await screen.findByRole('heading', { level: 2, name: 'My family' })).closest('#family') as HTMLElement
    expect(nav.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(nav.compareDocumentPosition(screen.getByRole('tablist', { name: 'My LCA' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    fireEvent.click(await within(card).findByRole('button', { name: /Add a child/ }))
    // With nameParts on, the card asks for the child's name in two parts.
    const childName = within(card).getByRole('group', { name: "Child's name" })
    fireEvent.change(within(childName).getByLabelText('First name'), { target: { value: 'Child' } })
    fireEvent.change(within(childName).getByLabelText('Last name'), { target: { value: 'Three' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual(['Me', 'Child One', 'Child Three']))
    expect(posted).toEqual([{ firstName: 'Child', lastName: 'Three', uscfId: null }])
  })
})

describe('the dashboard with the switch off', () => {
  it('draws no family card for a member with no family membership and no children, and no Switch to', async () => {
    flags.familyView = false
    draw()
    await settled()
    await waitFor(() => expect((fetch as unknown as { mock: { calls: unknown[][] } }).mock.calls.some((c) => String(c[0]).startsWith('/api/me/children'))).toBe(true))
    expect(screen.queryByRole('heading', { name: 'My family' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Add a child/ })).toBeNull()
    expect(screen.queryByRole('navigation', { name: 'Switch to' })).toBeNull()
  })

  it('keeps the card as before for a member who added children, with no Switch to', async () => {
    flags.familyView = false
    children = [kid('c1', 'Child One')]
    draw('/dashboard?tab=profile#family')
    await settled()
    const card = (await screen.findByRole('heading', { level: 2, name: 'My family' })).closest('#family') as HTMLElement
    await waitFor(() => expect(card.textContent).toContain('Child One'))
    expect(card.textContent).toContain('Your family membership isn\'t active')
    expect(screen.queryByRole('navigation', { name: 'Switch to' })).toBeNull()
  })
})
