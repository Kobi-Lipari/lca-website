// @vitest-environment jsdom
// test/unit/board-seat-remove-asks.test.tsx
// Removing a board seat's holder on Admin's Board seats asks first. One press of the small button beside the name
// ended the term at once, and with it what the seat opens for its holder, with nothing said before or after. Now the
// press asks, naming the person and the seat; saying no changes nothing; saying yes removes the holder and the page
// says what changed. Giving a seat to someone says so too. Every name is made up.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { removeHolderQuestion, vacateSeatQuestion } from '@/areas/admin/seatWords'

const api = vi.hoisted(() => ({
  adminGetBoardSeats: vi.fn(),
  adminRemoveBoardSeatHolder: vi.fn(),
  adminAssignBoardSeat: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok-seat-asks' } } }) } } }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
vi.mock('@/hooks/useViewOnly', () => ({ useViewOnly: () => false }))

const { BoardSeatsPanel } = await import('@/areas/admin/components/BoardSeatsPanel')

const seat = (id: string, role: string, over: Record<string, unknown> = {}) =>
  ({ id, slug: id, role, category: 'officer', is_active: 1, is_shared: 0, is_listed: 1, sort_order: 10, fallback_name: '', ticket_count: 0, regions: [], ...over })
const holder = (seatId: string, memberId: string, name: string) =>
  ({ assignment_id: `a-${memberId}`, seat_id: seatId, member_id: memberId, member_name: name, member_email: `${memberId}@example.org`, started_at: '2026-01-05 12:00:00' })

const withHolders = {
  seats: [seat('sample-seat', 'Sample seat'), seat('shared-seat', 'Shared seat', { is_shared: 1 })],
  holders: [holder('sample-seat', 'player-one', 'Player One'), holder('shared-seat', 'player-two', 'Player Two'), holder('shared-seat', 'player-three', 'Player Three')],
  history: [], regionClubs: [],
}

beforeAll(() => {
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
})
beforeEach(() => {
  for (const call of Object.values(api)) call.mockReset()
  api.adminGetBoardSeats.mockResolvedValue(withHolders)
  api.adminRemoveBoardSeatHolder.mockResolvedValue(undefined)
  api.adminAssignBoardSeat.mockResolvedValue(undefined)
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('removing a board seat\'s holder', () => {
  it('asks first, naming the person and the seat, and changes nothing when the answer is no', async () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<BoardSeatsPanel />)
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Player One from Sample seat' }))
    expect(ask).toHaveBeenCalledWith(removeHolderQuestion('Player One', 'Sample seat'))
    expect(ask.mock.calls[0][0]).toContain('Remove Player One from Sample seat?')
    expect(api.adminRemoveBoardSeatHolder).not.toHaveBeenCalled()
  })

  it('removes the holder when the answer is yes, and says what changed', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<BoardSeatsPanel />)
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Player One from Sample seat' }))
    await waitFor(() => expect(api.adminRemoveBoardSeatHolder).toHaveBeenCalledWith('sample-seat', 'player-one'))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Player One no longer holds Sample seat.'))
  })

  it('asks before Vacate all, counting the holders', async () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<BoardSeatsPanel />)
    fireEvent.click(await screen.findByRole('button', { name: 'Vacate all of Shared seat' }))
    expect(ask).toHaveBeenCalledWith(vacateSeatQuestion('Shared seat', 2))
    expect(api.adminAssignBoardSeat).not.toHaveBeenCalled()
    ask.mockReturnValue(true)
    fireEvent.click(screen.getByRole('button', { name: 'Vacate all of Shared seat' }))
    await waitFor(() => expect(api.adminAssignBoardSeat).toHaveBeenCalledWith('shared-seat', null))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Nobody holds Shared seat now.'))
  })
})
