// @vitest-environment jsdom
// test/unit/admin-error-note-alert.test.tsx
// The red note Admin's Members, Tournaments and Clubs sections show when a read or a save fails is an alert, so it is
// announced when it appears. It was plain words above the table, which someone working far down the list, or with a
// screen reader, never met. Drawn on Admin's own page at /admin/clubs with the clubs read failing.
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'sample-token' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }) } },
}))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getClubs: async () => { throw new Error('The clubs could not be read just now.') },
}))

const { AuthContext } = await import('@/contexts/auth-context')
const { AdminPage } = await import('@/pages/AdminPage')

const admin = {
  user: { id: 'member-sample-admin', email: 'member-sample-admin@example.org', user_metadata: { role: 'lca_admin' } },
  session: { access_token: 'sample-token' },
  member: { id: 'member-sample-admin', email: 'member-sample-admin@example.org', full_name: 'Player Two', role: 'lca_admin', club_id: null, membership_status: 'active' },
  role: 'lca_admin', seats: [], managedClubs: [], isBoardMember: true,
  assuranceLevel: 'aal2', mfaRequired: false, refreshAssurance: async () => {}, directedTournaments: [], directedTournamentIds: [],
  loading: false, memberLoading: false, signOut: async () => {}, impersonating: null, exitImpersonation: async () => {},
} as unknown as AuthContextValue

let underneath: typeof fetch
beforeEach(() => {
  window.localStorage.clear()
  underneath = globalThis.fetch
  globalThis.fetch = (async () => new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })) as typeof fetch
})
afterEach(() => { cleanup(); globalThis.fetch = underneath })

describe('a failure in an Admin section', () => {
  it('is said in an alert', async () => {
    await act(async () => {
      render(
        <AuthContext.Provider value={admin}>
          <MemoryRouter initialEntries={['/admin/clubs']}><Routes><Route path="/admin/:section" element={<AdminPage />} /></Routes></MemoryRouter>
        </AuthContext.Provider>,
      )
    })
    const note = await screen.findByRole('alert', {}, { timeout: 5000 })
    expect(note.textContent).toBe('The clubs could not be read just now.')
  })
})
