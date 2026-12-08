// @vitest-environment jsdom
// test/unit/member-pickers-leave-out.test.tsx
// The Directors window and the Board seats panel ask the server for members as they are typed (the paging plan's second
// part), and leave out the members already chosen: an event's directors, and a seat's holders. Neither loads the whole
// member list when it opens. Every name and address is made up.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  adminFindMembers: vi.fn(),
  adminGetMembers: vi.fn(),
  adminGetTournamentDirectors: vi.fn(),
  adminGetBoardSeats: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok-pickers' } } }) } },
}))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
vi.mock('@/hooks/useViewOnly', () => ({ useViewOnly: () => false }))

const { DirectorsModal } = await import('@/areas/admin/components/DirectorsModal')
const { BoardSeatsPanel } = await import('@/areas/admin/components/BoardSeatsPanel')

const member = (id: string, name: string) =>
  ({ id, full_name: name, email: `${id}@example.org`, uscf_id: null, membership_status: 'active', membership_expiry: null })
const ONE = member('player-one', 'Player One')
const TWO = member('player-two', 'Player Two')

beforeAll(() => {
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  Element.prototype.scrollIntoView = () => {}
})
beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
  api.adminFindMembers.mockResolvedValue({ members: [ONE, TWO], total: 2, all: 2, unclaimed: 0, nextOffset: null })
  api.adminGetTournamentDirectors.mockResolvedValue([
    { tournament_id: 't-sample', member_id: ONE.id, assigned_at: '2026-12-01', full_name: ONE.full_name, email: ONE.email },
  ])
  api.adminGetBoardSeats.mockResolvedValue({
    seats: [{ id: 'sample-seat', slug: 'sample-seat', role: 'Sample seat', category: 'officer', is_active: 1, is_shared: 0, is_listed: 1, sort_order: 10, fallback_name: '', ticket_count: 0, regions: [] }],
    holders: [{ assignment_id: 'a-1', seat_id: 'sample-seat', member_id: ONE.id, member_name: ONE.full_name, member_email: ONE.email, started_at: '2026-01-01' }],
    history: [],
    regionClubs: [],
  })
})
afterEach(() => cleanup())

describe('the member pickers leave out the members already chosen', () => {
  it('offers the Directors window no member who already directs the event', async () => {
    render(<DirectorsModal tournament={{ id: 't-sample', name: 'Sample Open' }} onClose={() => {}} />)
    fireEvent.change(await screen.findByPlaceholderText('Search members by name or email…'), { target: { value: 'player' } })
    expect(await screen.findByText(TWO.email)).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Add' })).toHaveLength(1)
    expect(api.adminGetMembers).not.toHaveBeenCalled()
    expect(api.adminFindMembers).toHaveBeenCalledWith(expect.objectContaining({ q: 'player', match: 'name-email' }))
  })

  it('offers a seat no member who already holds it', async () => {
    render(<BoardSeatsPanel />)
    fireEvent.click(await screen.findByRole('button', { name: 'Replace holder of Sample seat' }))
    fireEvent.change(screen.getByPlaceholderText('Search members by name or email'), { target: { value: 'player' } })
    const offered = await screen.findByRole('button', { name: /Player Two/ })
    // The picker's buttons are the ones that name an address; the holder's own Remove button does not.
    const picks = offered.parentElement!.querySelectorAll('button')
    expect([...picks].map((b) => b.textContent)).toEqual([`${TWO.full_name}${TWO.email}`])
    expect(api.adminGetMembers).not.toHaveBeenCalled()
  })
})
