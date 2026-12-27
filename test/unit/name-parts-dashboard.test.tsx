// @vitest-environment jsdom
//
// My Profile with nameParts. With the switch on, Edit shows First name and
// Last name, filled from the member's own parts or, for a name not split
// yet, from the rules' guess, and Save sends the two parts; Cancel puts them
// back. With the switch off the form keeps its one Full Name box and sends
// one line. The real Dashboard runs with fetch stubbed; every name here is
// made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({ nameParts: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'nameParts' ? flags.nameParts : Reflect.get(target, key)),
    }),
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'sample-token' } } }) } },
}))

const { DashboardPage } = await import('@/pages/DashboardPage')

const BASE = {
  id: 'm-ava', email: 'ava@example.org', full_name: 'Ava de la Sample', uscf_id: null, uscf_rating: null,
  uscf_rating_updated_at: null, membership_status: 'active', membership_expiry: '2027-06-30', membership_type: 'adult',
  guardian_id: null, uscf_expiration: null, club_id: null, created_at: '2025-01-04 18:00:00', role: 'member',
  first_name: 'Ava' as string | null, last_name: 'de la Sample' as string | null, name_check: 'confirmed' as string | null,
}
let person = { ...BASE }
let patched: Array<Record<string, unknown>> = []

beforeEach(() => {
  // An edit left open in one case is kept for the tab, so each case starts with none.
  sessionStorage.clear()
  flags.nameParts = true
  person = { ...BASE }
  patched = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.split('?')[0]
    if (path === '/api/me' && init?.method === 'PATCH') {
      const body = JSON.parse(String(init.body)) as Record<string, unknown>
      patched.push(body)
      const first = typeof body.firstName === 'string' ? body.firstName : null
      const last = typeof body.lastName === 'string' ? body.lastName : null
      person = first !== null || last !== null
        ? { ...person, first_name: first, last_name: last, full_name: [first, last].filter(Boolean).join(' '), name_check: 'confirmed' }
        : { ...person, full_name: String(body.fullName) }
      return new Response(JSON.stringify({ member: person }), { status: 200 })
    }
    const answer = path === '/api/me' ? { member: person, registrations: [], directedTournaments: [], children: [] }
      : path === '/api/support' ? { tickets: [] }
        : path === '/api/me/children' ? { children: [] }
          : null
    return answer ? new Response(JSON.stringify(answer), { status: 200 }) : new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// With dashboardTabs on, the name is on the Profile tab.
function draw() {
  const auth = {
    user: { id: person.id, email: person.email }, member: person, session: null, role: 'member', loading: false, memberLoading: false,
    seats: [], managedClubs: [], isBoardMember: false, assuranceLevel: 'aal1', mfaRequired: false, impersonating: null,
    directedTournaments: [], directedTournamentIds: [],
  } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/dashboard?tab=profile']}>
        <Routes><Route path="/dashboard" element={<DashboardPage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

async function openForm() {
  draw()
  await screen.findByRole('heading', { level: 2, name: 'Profile' }, { timeout: 5000 })
  fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
}

/** A box of the form: the name's two inside the "Your name" group, since the US Chess search beside them has its own. */
const box = (label: string) =>
  (label === 'Full Name' ? screen.getByLabelText(label) : within(screen.getByRole('group', { name: 'Your name' })).getByLabelText(label)) as HTMLInputElement

describe('My Profile with the switch on', () => {
  it("fills First name and Last name from the member's own parts, and has no Full Name box", async () => {
    await openForm()
    expect(box('First name').value).toBe('Ava')
    expect(box('Last name').value).toBe('de la Sample')
    expect(box('First name').autocomplete).toBe('given-name')
    expect(box('Last name').autocomplete).toBe('family-name')
    expect(screen.queryByLabelText('Full Name')).toBeNull()
  })

  it("fills the two boxes from the rules' guess for a name not split yet", async () => {
    person = { ...BASE, full_name: 'Sample, Ava', first_name: null, last_name: null, name_check: null }
    await openForm()
    expect(box('First name').value).toBe('Ava')
    expect(box('Last name').value).toBe('Sample')
  })

  it('sends the two parts on Save', async () => {
    await openForm()
    fireEvent.change(box('First name'), { target: { value: 'Ava Marie' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(patched).toHaveLength(1))
    expect(patched[0]).toMatchObject({ firstName: 'Ava Marie', lastName: 'de la Sample' })
    expect(patched[0]).not.toHaveProperty('fullName')
  })

  it('puts the two boxes back on Cancel', async () => {
    await openForm()
    fireEvent.change(box('Last name'), { target: { value: 'Other' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    expect(box('Last name').value).toBe('de la Sample')
  })
})

describe('My Profile with the switch off', () => {
  it('keeps one Full Name box and sends one line', async () => {
    flags.nameParts = false
    await openForm()
    expect(screen.queryByRole('group', { name: 'Your name' })).toBeNull()
    expect(box('Full Name').value).toBe('Ava de la Sample')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(patched).toHaveLength(1))
    expect(patched[0]).toMatchObject({ fullName: 'Ava de la Sample' })
    expect(patched[0]).not.toHaveProperty('firstName')
  })
})
