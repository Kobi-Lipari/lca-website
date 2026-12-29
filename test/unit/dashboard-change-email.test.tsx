// @vitest-environment jsdom
//
// A member changing their own sign-in email on My LCA: Profile's "Change
// email" opens the form at the email box; Save checks the password against
// the sign-in's address and asks the sign-in service for the change, naming
// where its link comes back to; and a record still on the old address after
// the change is confirmed is synced before it is left drawn as old. The real
// Dashboard runs with fetch and the sign-in library stubbed; every name and
// address here is made up.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const check = vi.hoisted(() => ({ passwordIsRight: vi.fn(async () => true) }))
vi.mock('@/lib/checkPassword', () => check)
const auth = vi.hoisted(() => ({
  updateUser: vi.fn(async () => ({ error: null as { message: string } | null })),
}))
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'sample-token' } } }), ...auth } },
}))

const { DashboardPage } = await import('@/pages/DashboardPage')

const BASE = {
  id: 'm-ava', email: 'ava@example.org', full_name: 'Ava Sample', uscf_id: null, uscf_rating: null,
  uscf_rating_updated_at: null, membership_status: 'active', membership_expiry: '2027-06-30', membership_type: 'adult',
  guardian_id: null, uscf_expiration: null, club_id: null, created_at: '2025-01-04 18:00:00', role: 'member',
  first_name: 'Ava', last_name: 'Sample', name_check: 'confirmed',
}
let person = { ...BASE }
let synced = 0

beforeEach(() => {
  person = { ...BASE }
  synced = 0
  check.passwordIsRight.mockClear()
  auth.updateUser.mockClear()
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.split('?')[0]
    if (path === '/api/me' && init?.method === 'POST') {
      synced += 1
      person = { ...person, email: 'ava.new@example.org' }
      return new Response(JSON.stringify({ member: person }), { status: 201 })
    }
    if (path === '/api/me' && init?.method === 'PATCH') return new Response(JSON.stringify({ member: person }), { status: 200 })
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
  window.location.hash = ''
})

function draw(signInEmail = BASE.email) {
  const value = {
    user: { id: person.id, email: signInEmail }, member: person, session: null, role: 'member', loading: false, memberLoading: false,
    seats: [], managedClubs: [], isBoardMember: false, assuranceLevel: 'aal1', mfaRequired: false, impersonating: null,
    directedTournaments: [], directedTournamentIds: [],
  } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={['/dashboard?tab=profile']}>
        <Routes><Route path="/dashboard" element={<DashboardPage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('changing your own email on My LCA', () => {
  it('opens at the email box, checks the password and asks for the change with where the link returns', async () => {
    draw()
    fireEvent.click(await screen.findByRole('button', { name: 'Change email' }, { timeout: 5000 }))
    const box = screen.getByLabelText('New email', { selector: 'input' })
    await waitFor(() => expect(document.activeElement).toBe(box))
    fireEvent.change(box, { target: { value: 'ava.new@example.org' } })
    fireEvent.change(screen.getByLabelText('Confirm your password to change your email'), { target: { value: 'made-up-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText(/Check ava\.new@example\.org for a link/)
    expect(check.passwordIsRight).toHaveBeenCalledWith('ava@example.org', 'made-up-password')
    expect(auth.updateUser).toHaveBeenCalledWith(
      { email: 'ava.new@example.org' },
      { emailRedirectTo: `${window.location.origin}/dashboard?tab=profile` },
    )
    expect(synced).toBe(0)
  })

  it('syncs a record still on the old address once the sign-in holds the new one', async () => {
    draw('ava.new@example.org')
    expect(await screen.findByText('ava.new@example.org', {}, { timeout: 5000 })).toBeTruthy()
    expect(synced).toBe(1)
  })

  it('says what an expired link said', async () => {
    window.location.hash = '#error=access_denied&error_code=otp_expired'
    draw()
    expect(await screen.findByText(/That link has expired/, {}, { timeout: 5000 })).toBeTruthy()
  })
})
