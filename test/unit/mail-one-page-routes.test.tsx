// @vitest-environment jsdom
//
// The ways to the one Email page while mailOnePage is on: Admin's list names it "Email", Admin's own mail section
// (/admin/email) sends an LCA admin and the Media manager seat's holder to /admin/mail, and the newsletter page's old
// address keeps its query on the way to its new one (KeepQuery). Every name and address here is made up.
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MemberRole } from '@/areas/admin/roles'
import type { AuthContextValue } from '@/contexts/AuthContext'

vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, mailLists: true, mailOnePage: true } }
})
vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'sample-token' } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}))

const { AuthContext } = await import('@/contexts/auth-context')
const { AdminPage } = await import('@/pages/AdminPage')
const { MediaManagerAnswerContext } = await import('@/areas/admin/mediaManagerAnswer')
const { KeepQuery } = await import('@/areas/admin/mail/KeepQuery')

function person(role: MemberRole): AuthContextValue {
  const id = 'member-sample'
  return {
    user: { id, email: 'player-one@example.org', user_metadata: { role } },
    session: { access_token: 'sample-token' },
    member: { id, email: 'player-one@example.org', full_name: 'Player One', role, club_id: null, membership_status: 'active' },
    role, seats: [], managedClubs: [], isBoardMember: false,
    assuranceLevel: 'aal2', mfaRequired: false, refreshAssurance: async () => {}, directedTournaments: [], directedTournamentIds: [],
    loading: false, memberLoading: false, signOut: async () => {}, impersonating: null, exitImpersonation: async () => {},
  } as unknown as AuthContextValue
}

function Where() {
  const { pathname, search } = useLocation()
  return <output data-testid="where">{pathname + search}</output>
}

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 30)))

async function admin(path: string, role: MemberRole, mediaManager = false) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ entries: [] }), { status: 200 })))
  const page = (
    <MediaManagerAnswerContext.Provider value={{ asking: false, mediaManager, secondFactor: true }}>
      <AdminPage />
    </MediaManagerAnswerContext.Provider>
  )
  await act(async () => {
    render(
      <AuthContext.Provider value={person(role)}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/admin" element={page} />
            <Route path="/admin/:section" element={page} />
            <Route path="/admin/mail" element={<p>The Email page</p>} />
          </Routes>
          <Where />
        </MemoryRouter>
      </AuthContext.Provider>,
    )
  })
  for (let i = 0; i < 3; i++) await settle()
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the ways to the Email page', () => {
  it('names the mail section "Email" in Admin\'s list', async () => {
    await admin('/admin/activity', 'lca_admin')
    expect(screen.getAllByRole('link', { name: 'Email' }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('link', { name: 'Group email' })).toBeNull()
  })

  it('sends /admin/email to the Email page for an LCA admin', async () => {
    await admin('/admin/email', 'lca_admin')
    expect(screen.getByTestId('where').textContent).toBe('/admin/mail')
    expect(screen.getByText('The Email page')).toBeTruthy()
  })

  it('sends the Media manager seat\'s holder from Admin to the Email page', async () => {
    await admin('/admin', 'member', true)
    expect(screen.getByTestId('where').textContent).toBe('/admin/mail')
  })

  it('keeps the query when the newsletter page\'s old address sends on', async () => {
    render(
      <MemoryRouter initialEntries={['/admin/newsletter?kind=tournament']}>
        <Routes>
          <Route path="/admin/newsletter" element={<KeepQuery to="/admin/mail/newsletter" />} />
          <Route path="/admin/mail/newsletter" element={<p>The newsletter page</p>} />
        </Routes>
        <Where />
      </MemoryRouter>,
    )
    await settle()
    expect(screen.getByTestId('where').textContent).toBe('/admin/mail/newsletter?kind=tournament')
  })
})
