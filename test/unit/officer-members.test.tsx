// @vitest-environment jsdom
//
// Admin's Members: changing a role asks first, naming the person and what the role opens, and says when it is saved;
// setting a membership Active with no end date asks about it and offers a year; the name column stays put when the
// table is scrolled sideways. Every name and address is made up.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'sample-token' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }) } },
}))
const MEMBER = { id: 'player-one', email: 'player-one@example.org', full_name: 'Player One', uscf_id: null, membership_status: 'none', membership_expiry: null as string | null, role: 'member', club_id: null, club_name: null }
const SELF = { ...MEMBER, id: 'self', email: 'self@example.org', full_name: 'Player Two', role: 'lca_admin' }
const api = vi.hoisted(() => ({ adminUpdateMemberRole: vi.fn(), adminUpdateMemberMembership: vi.fn() }))
let rows = [MEMBER, SELF]
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  adminGetMembers: async () => rows,
  adminFindMembers: async (find: { filter?: string; q?: string; limit?: number; offset?: number }) => (await import('./helpers/membersPage')).findMembersIn(rows as never)(find),
  getClubs: async () => [],
  adminGetBoardSeats: async () => ({ seats: [], holders: [] }),
  adminUpdateMemberRole: api.adminUpdateMemberRole,
  adminUpdateMemberMembership: api.adminUpdateMemberMembership,
}))

const { AuthContext } = await import('@/contexts/auth-context')
const { AdminPage } = await import('@/pages/AdminPage')

const admin = {
  user: { id: SELF.id, email: SELF.email, user_metadata: { role: 'lca_admin' } },
  session: { access_token: 'sample-token' },
  member: { id: SELF.id, email: SELF.email, full_name: SELF.full_name, role: 'lca_admin', club_id: null, membership_status: 'active' },
  role: 'lca_admin', seats: [], managedClubs: [], isBoardMember: true,
  assuranceLevel: 'aal2', mfaRequired: false, refreshAssurance: async () => {}, directedTournaments: [], directedTournamentIds: [],
  loading: false, memberLoading: false, signOut: async () => {}, impersonating: null, exitImpersonation: async () => {},
} as unknown as AuthContextValue

let underneath: typeof fetch
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-26T18:00:00Z'))
  rows = [MEMBER, SELF]
  api.adminUpdateMemberRole.mockReset().mockResolvedValue({})
  api.adminUpdateMemberMembership.mockReset().mockImplementation(async (_id: string, body: { membershipStatus?: string; membershipExpiry?: string }) => ({ membership_status: body.membershipStatus, membership_expiry: body.membershipExpiry ?? null }))
  window.localStorage.clear()
  underneath = globalThis.fetch
  globalThis.fetch = (async () => new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })) as typeof fetch
})
afterEach(() => { cleanup(); vi.useRealTimers(); globalThis.fetch = underneath })

async function draw() {
  await act(async () => {
    render(
      <AuthContext.Provider value={admin}>
        <MemoryRouter initialEntries={['/admin/members?filter=all']}><Routes><Route path="/admin/:section" element={<AdminPage />} /></Routes></MemoryRouter>
      </AuthContext.Provider>,
    )
  })
  await screen.findByLabelText('Role for Player One', {}, { timeout: 5000 })
}
const choose = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

describe('changing a member\'s role', () => {
  it('asks first, naming the person and what the role opens, and changes nothing on Cancel', async () => {
    await draw()
    choose('Role for Player One', 'lca_admin')
    expect(screen.getByText(/^Change Player One to LCA Admin\?/).textContent).toContain('whole Admin panel')
    expect(api.adminUpdateMemberRole).not.toHaveBeenCalled()
    press('Cancel')
    expect(api.adminUpdateMemberRole).not.toHaveBeenCalled()
    expect((screen.getByLabelText('Role for Player One') as HTMLSelectElement).value).toBe('member')
  })

  it('saves on yes and says so', async () => {
    await draw()
    choose('Role for Player One', 'lca_observer')
    press('Change role')
    await waitFor(() => expect(api.adminUpdateMemberRole).toHaveBeenCalledWith(MEMBER.id, 'lca_observer'))
    expect(await screen.findByText('Player One is now LCA Observer. Saved.')).toBeTruthy()
  })

  it('asks strongly before your own admin access is taken away', async () => {
    await draw()
    choose('Role for Player Two', 'member')
    const words = screen.getByText(/your own admin access/).textContent
    expect(words).toContain('cannot give it back yourself')
    expect(api.adminUpdateMemberRole).not.toHaveBeenCalled()
    press('Remove my admin access')
    await waitFor(() => expect(api.adminUpdateMemberRole).toHaveBeenCalledWith(SELF.id, 'member'))
  })
})

describe('setting a membership Active with no end date', () => {
  it('asks, and can add one year from today in Louisiana', async () => {
    await draw()
    choose('Membership for Player One', 'active')
    expect(screen.getByText(/no end date\?/).textContent).toContain('Player One')
    expect(api.adminUpdateMemberMembership).not.toHaveBeenCalled()
    press('Add one year')
    await waitFor(() => expect(api.adminUpdateMemberMembership).toHaveBeenCalledWith(MEMBER.id, { membershipStatus: 'active', membershipExpiry: '2027-12-26' }))
  })

  it('can also be left with no end date, or cancelled', async () => {
    await draw()
    choose('Membership for Player One', 'active')
    press('Cancel')
    expect(api.adminUpdateMemberMembership).not.toHaveBeenCalled()
    choose('Membership for Player One', 'active')
    press('No end date')
    await waitFor(() => expect(api.adminUpdateMemberMembership).toHaveBeenCalledWith(MEMBER.id, { membershipStatus: 'active' }))
  })

  it('asks before the end date of an Active membership is emptied, and keeps the date on Cancel', async () => {
    rows = [{ ...MEMBER, membership_status: 'active', membership_expiry: '2027-03-01' }, SELF]
    await draw()
    const box = () => screen.getByLabelText('Expires for Player One') as HTMLInputElement
    const empty = () => { fireEvent.change(box(), { target: { value: '' } }); fireEvent.blur(box()) }
    empty()
    expect(screen.getByText(/Remove the end date for Player One\?/)).toBeTruthy()
    expect(api.adminUpdateMemberMembership).not.toHaveBeenCalled()
    press('Cancel')
    expect(box().value).toBe('2027-03-01')
    empty()
    press('Remove end date')
    await waitFor(() => expect(api.adminUpdateMemberMembership).toHaveBeenCalledWith(MEMBER.id, { membershipExpiry: null }))
  })

  it('asks nothing when there is an end date', async () => {
    rows = [{ ...MEMBER, membership_expiry: '2027-03-01' }, SELF]
    await draw()
    choose('Membership for Player One', 'active')
    await waitFor(() => expect(api.adminUpdateMemberMembership).toHaveBeenCalledWith(MEMBER.id, { membershipStatus: 'active' }))
  })
})

describe('the members table on a narrow screen', () => {
  it('keeps the name column in place', async () => {
    await draw()
    const row = screen.getByLabelText('Role for Player One').closest('tr') as HTMLElement
    expect(within(row).getAllByRole('cell')[0].className).toContain('sticky left-0')
    expect(screen.getByRole('columnheader', { name: 'Name' }).className).toContain('sticky left-0')
  })
})
