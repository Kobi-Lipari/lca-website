// @vitest-environment jsdom
//
// The "Add past members" opener in Admin's Members section (decision 103,
// memberImport), drawn on Admin's own page at /admin/members: shown with the
// switch on to an LCA admin only, never to a view-only officer or a club
// rep, and to nobody with the switch off; 44 pixels tall (min-h-11); its
// aria-expanded follows the panel; it is turned off while a run goes; and
// Close gives the focus back to it. The calls are stood in for; every name
// and address here is made up.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MemberRole } from '@/areas/admin/roles'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { PastMemberCounts } from '@domain/members/pastMember'

const flags = vi.hoisted(() => ({ memberImport: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'memberImport' ? flags.memberImport : Reflect.get(target, key)),
    }),
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'sample-token' } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}))
const api = vi.hoisted(() => ({ importPastMembers: vi.fn() }))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  adminGetMembers: async () => [
    { id: 'player-one', email: 'player-one@example.org', full_name: 'Player One', uscf_id: null, membership_status: 'active', membership_expiry: null, role: 'member', club_id: null, club_name: null },
  ],
  // The Members tab reads a page of the same list (the paging plan's third part).
  adminFindMembers: async (find: { filter?: string; q?: string; limit?: number; offset?: number }) => (await import('./helpers/membersPage')).findMembersIn([
    { id: 'player-one', email: 'player-one@example.org', full_name: 'Player One', uscf_id: null, membership_status: 'active', membership_expiry: null, role: 'member', club_id: null, club_name: null },
  ])(find),
  getClubs: async () => [],
  adminGetBoardSeats: async () => ({ seats: [], holders: [] }),
  importPastMembers: api.importPastMembers,
}))

const { AuthContext } = await import('@/contexts/auth-context')
const { AdminPage } = await import('@/pages/AdminPage')

const NONE: PastMemberCounts = { added: 0, already: 0, signInOnly: 0, doNotSend: 0, notAddress: 0, failed: 0 }

/** A signed-in person with the role given and a second factor. */
function person(role: MemberRole): AuthContextValue {
  const id = `member-sample-${role}`
  return {
    user: { id, email: `${id}@example.org`, user_metadata: { role } },
    session: { access_token: 'sample-token' },
    member: { id, email: `${id}@example.org`, full_name: 'Player Two', role, club_id: null, membership_status: 'active' },
    role, seats: [], managedClubs: [], isBoardMember: role !== 'club_rep',
    assuranceLevel: 'aal2', mfaRequired: false, refreshAssurance: async () => {}, directedTournaments: [], directedTournamentIds: [],
    loading: false, memberLoading: false, signOut: async () => {}, impersonating: null, exitImpersonation: async () => {},
  } as unknown as AuthContextValue
}

let underneath: typeof fetch
beforeEach(() => {
  flags.memberImport = true
  api.importPastMembers.mockReset()
  window.localStorage.clear()
  // Any other call Admin makes is answered empty, never sent out.
  underneath = globalThis.fetch
  globalThis.fetch = (async () => new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })) as typeof fetch
})
afterEach(() => {
  cleanup()
  globalThis.fetch = underneath
})

async function drawMembers(role: MemberRole) {
  await act(async () => {
    render(
      <AuthContext.Provider value={person(role)}>
        <MemoryRouter initialEntries={['/admin/members']}>
          <Routes>
            <Route path="/admin/:section" element={<AdminPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )
  })
  await screen.findByRole('heading', { name: 'Members', level: 2 }, { timeout: 5000 })
}

const opener = () => screen.queryByRole('button', { name: 'Add past members' }) as HTMLButtonElement | null

describe('who sees the opener', () => {
  it('an LCA admin, with the switch on, 44 pixels tall, closed at first', async () => {
    await drawMembers('lca_admin')
    expect(opener()).not.toBeNull()
    expect(opener()!.className).toContain('min-h-11')
    expect(opener()!.getAttribute('aria-expanded')).toBe('false')
  })

  it('nobody with the switch off, an LCA admin included', async () => {
    flags.memberImport = false
    await drawMembers('lca_admin')
    expect(opener()).toBeNull()
  })

  it('not a view-only officer or observer', async () => {
    for (const role of ['lca_officer', 'lca_observer'] as const) {
      await drawMembers(role)
      expect(opener()).toBeNull()
      cleanup()
    }
  })

  it('not a club rep', async () => {
    await drawMembers('club_rep')
    expect(opener()).toBeNull()
  })
})

describe('the opener and its panel', () => {
  it('says open and closed in aria-expanded, and gets the focus back when the panel closes', async () => {
    await drawMembers('lca_admin')
    fireEvent.click(opener()!)
    expect(opener()!.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('heading', { name: 'Add past members', level: 3 })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('heading', { name: 'Add past members', level: 3 })).toBeNull()
    expect(opener()!.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(opener())
  })

  it('is turned off while a run goes, and on again when it ends', async () => {
    let answer!: (counts: PastMemberCounts) => void
    api.importPastMembers.mockReturnValueOnce(new Promise<PastMemberCounts>((resolve) => { answer = resolve }))
    await drawMembers('lca_admin')
    fireEvent.click(opener()!)
    fireEvent.change(screen.getByLabelText('Addresses, one on each line or separated by commas'), { target: { value: 'player-three@example.org' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add as accounts' }))
    await waitFor(() => expect(opener()!.disabled).toBe(true))
    await act(async () => answer({ ...NONE, already: 1 }))
    await waitFor(() => expect(opener()!.disabled).toBe(false))
  })
})
