// @vitest-environment jsdom
//
// Ending or replacing a board seat says what site role the person still has and offers to change it, and the guide
// says how to hand over a role. Every name is made up.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { ADMIN_GUIDE, GUIDE_PATH } from '@/areas/admin/adminGuide'

const api = vi.hoisted(() => ({
  adminGetBoardSeats: vi.fn(),
  adminRemoveBoardSeatHolder: vi.fn(),
  adminAssignBoardSeat: vi.fn(),
  adminUpdateMemberRole: vi.fn(),
  adminFindMembers: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok' } } }) } } }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
vi.mock('@/hooks/useViewOnly', () => ({ useViewOnly: () => false }))

const { BoardSeatsPanel } = await import('@/areas/admin/components/BoardSeatsPanel')

const SEAT = { id: 'sample-seat', slug: 'sample-seat', role: 'Sample seat', category: 'officer', is_active: 1, is_shared: 0, is_listed: 1, sort_order: 10, fallback_name: '', ticket_count: 0, regions: [] }
const HOLDER = { assignment_id: 'a-1', seat_id: SEAT.id, member_id: 'player-one', member_name: 'Player One', member_email: 'player-one@example.org', member_role: 'lca_admin', started_at: '2026-01-05 12:00:00' }
const NEXT = { id: 'player-nine', full_name: 'Player Nine', email: 'player-nine@example.org' }

beforeEach(() => {
  for (const call of Object.values(api)) call.mockReset()
  api.adminGetBoardSeats.mockResolvedValue({ seats: [SEAT], holders: [HOLDER], history: [], regionClubs: [] })
  api.adminRemoveBoardSeatHolder.mockResolvedValue(undefined)
  api.adminAssignBoardSeat.mockResolvedValue(undefined)
  api.adminUpdateMemberRole.mockResolvedValue({})
  api.adminFindMembers.mockResolvedValue({ members: [NEXT], total: 1, all: 1, unclaimed: 0 })
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

const auth = { user: { id: 'me' }, member: { id: 'me', role: 'lca_admin' }, role: 'lca_admin' } as unknown as AuthContextValue
const draw = () => render(<AuthContext.Provider value={auth}><BoardSeatsPanel /></AuthContext.Provider>)

describe('after a board seat changes hands', () => {
  it('says the role the person still has, and changes it when asked', async () => {
    draw()
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Player One from Sample seat' }))
    expect(await screen.findByText(/Player One still has the site role LCA Admin\./)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Site role for Player One'), { target: { value: 'member' } })
    fireEvent.click(screen.getByRole('button', { name: 'Change role' }))
    await waitFor(() => expect(api.adminUpdateMemberRole).toHaveBeenCalledWith('player-one', 'member'))
    expect(await screen.findByText(/Player One is now Member\. Saved\./)).toBeTruthy()
  })

  it('says it for the person a new holder replaces', async () => {
    draw()
    fireEvent.click(await screen.findByRole('button', { name: 'Replace holder of Sample seat' }))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Player Nine' } })
    fireEvent.click(await screen.findByRole('button', { name: /Player Nine/ }, { timeout: 3000 }))
    expect(await screen.findByText(/Player One still has the site role LCA Admin\./)).toBeTruthy()
  })
})

describe('the guide', () => {
  it('says how to hand over a role', () => {
    const entry = (ADMIN_GUIDE as Record<string, { title: string }>)['hand-over']
    expect(entry?.title).toBe('Hand over a role')
    expect((GUIDE_PATH as Record<string, string>)['hand-over']).toBe('/admin/board-seats')
  })
})
