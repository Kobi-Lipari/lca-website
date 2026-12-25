// @vitest-environment jsdom
// test/unit/members-seat-chip-remove-asks.test.tsx
// The small x on a board seat's chip in Admin's Members table asks before it ends the term, in the words Board seats
// uses (test/unit/board-seat-remove-asks.test.tsx): no changes nothing, yes removes the holder. Drawn on Admin's own
// page at /admin/members, with the calls stood in for. Every name and address is made up.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { removeHolderQuestion } from '@/areas/admin/seatWords'

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'sample-token' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }) } },
}))
const MEMBER = { id: 'player-one', email: 'player-one@example.org', full_name: 'Player One', uscf_id: null, membership_status: 'active', membership_expiry: null, role: 'member', club_id: null, club_name: null }
const SEAT = { id: 'seat-sample', slug: 'seat-sample', role: 'Sample seat', category: 'officer', is_active: 1, is_shared: 0, is_listed: 1, sort_order: 10, fallback_name: '', ticket_count: 0 }
const HOLDER = { assignment_id: 'a-1', seat_id: SEAT.id, member_id: MEMBER.id, member_name: MEMBER.full_name, member_email: MEMBER.email, started_at: '2026-01-01' }
const api = vi.hoisted(() => ({ adminRemoveBoardSeatHolder: vi.fn() }))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  adminGetMembers: async () => [MEMBER],
  adminFindMembers: async (find: { filter?: string; q?: string; limit?: number; offset?: number }) => (await import('./helpers/membersPage')).findMembersIn([MEMBER])(find),
  getClubs: async () => [],
  adminGetBoardSeats: async () => ({ seats: [SEAT], holders: [HOLDER] }),
  adminRemoveBoardSeatHolder: api.adminRemoveBoardSeatHolder,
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
  api.adminRemoveBoardSeatHolder.mockReset()
  api.adminRemoveBoardSeatHolder.mockResolvedValue(undefined)
  window.localStorage.clear()
  underneath = globalThis.fetch
  globalThis.fetch = (async () => new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })) as typeof fetch
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); globalThis.fetch = underneath })

async function drawMembers() {
  await act(async () => {
    render(
      <AuthContext.Provider value={admin}>
        <MemoryRouter initialEntries={['/admin/members']}><Routes><Route path="/admin/:section" element={<AdminPage />} /></Routes></MemoryRouter>
      </AuthContext.Provider>,
    )
  })
  return screen.findByRole('button', { name: 'Remove Player One from Sample seat' }, { timeout: 5000 })
}

describe('the x on a seat chip in the Members table', () => {
  it('asks first, and removes nobody when the answer is no', async () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    fireEvent.click(await drawMembers())
    expect(ask).toHaveBeenCalledWith(removeHolderQuestion('Player One', 'Sample seat'))
    expect(api.adminRemoveBoardSeatHolder).not.toHaveBeenCalled()
  })

  it('removes the holder when the answer is yes', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    fireEvent.click(await drawMembers())
    await waitFor(() => expect(api.adminRemoveBoardSeatHolder).toHaveBeenCalledWith(SEAT.id, MEMBER.id))
  })
})
