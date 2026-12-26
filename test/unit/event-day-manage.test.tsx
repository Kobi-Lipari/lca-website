// @vitest-environment jsdom
//
// Running an event from the manage page on the day. Every name is made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const api = vi.hoisted(() => ({
  adminGetTournamentManage: vi.fn(),
  adminUpdateGameResult: vi.fn(),
  adminGeneratePairings: vi.fn(),
  adminCreatePairings: vi.fn(),
  adminAddWalkIn: vi.fn(),
  updateRegistration: vi.fn(),
  getMe: vi.fn(async () => ({ member: { role: 'member' } })),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { TournamentManagePage } = await import('@/pages/TournamentManagePage')

const player = (n: number, name: string, section = 'Open') => ({
  registration_id: `r${n}`, member_id: `m${n}`, full_name: name, uscf_id: `9000000${n}`, uscf_rating: 1500, uscf_expiration: null,
  section, payment_status: 'paid', bye_rounds: [], withdrawn_at: null, checked_in_at: null as string | null, waitlisted_at: null, grade: null,
})
const ROSTER = [player(1, 'Ada Example'), player(2, 'Ben Sample'), player(3, 'Cleo Example'), player(4, 'Dee Sample'), player(5, 'Eli Late'), player(6, 'Flo Sample', 'Reserve'), player(7, 'Gus Example', 'Reserve')]
const game = (round: number, board: number, section: string, w: number, b: number, result = '1-0') => ({
  id: `g-${section}-${round}-${board}`, tournament_id: 't1', round, board, section, result,
  white_member_id: `m${w}`, black_member_id: `m${b}`, white_name: ROSTER[w - 1].full_name, black_name: ROSTER[b - 1].full_name,
})
// Open has played two rounds, the Reserve one.
const GAMES = [game(1, 1, 'Open', 1, 2), game(1, 2, 'Open', 3, 4), game(2, 1, 'Open', 1, 3, 'pending'), game(2, 2, 'Open', 2, 4), game(1, 1, 'Reserve', 6, 7)]

let over: Record<string, unknown> = {}
let games: unknown[] = GAMES
function answer() {
  return {
    tournament: {
      id: 't1', name: 'Example Open', location: 'Example City, LA', venue: null, date: '2026-10-24', end_date: null,
      entry_fee: 0, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0, member_discount: 0, requires_lca_membership: 1,
      sections: [{ name: 'Open', entryFee: 0 }, { name: 'Reserve', entryFee: 0 }], rounds: 4, max_players: null, status: 'active', description: null, registration_deadline: null,
      club_id: null, created_by: null, created_at: '2026-09-01 12:00:00', registration_status: 'open', registration_opens_at: null,
      is_rated: 1, is_visible: 1, round_schedule: [], registration_closes_at: null, custom_details: [], time_control: null,
      registration_url: null, eligibility: null, organizer: null, pairing_system: 'uscf', accelerated: 0, keep_apart: 'family',
      report_settings: null, is_state_championship: 0, club_name: null, club_color: null, waitlist_count: 0, ...over,
    },
    roster: ROSTER, games, standings: [], prizes: [],
  }
}

const confirm = vi.fn<(words?: string) => boolean>(() => true)
beforeEach(() => {
  over = {}
  games = GAMES
  for (const fn of Object.values(api)) if (fn !== api.getMe) fn.mockReset()
  api.adminGeneratePairings.mockResolvedValue({ warnings: [] })
  api.adminCreatePairings.mockResolvedValue({ warnings: [] })
  api.adminUpdateGameResult.mockResolvedValue({})
  api.updateRegistration.mockResolvedValue({})
  confirm.mockClear()
  confirm.mockImplementation(() => true)
  window.confirm = confirm
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(cleanup)

async function open(tab: 'rounds' | 'registration' | 'details') {
  api.adminGetTournamentManage.mockImplementation(async () => answer())
  const member = { id: 'me', role: 'member', club_id: null }
  const auth = { user: { id: 'me' }, member, session: null, role: 'member', loading: false, directedTournamentIds: ['t1'] } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[`/admin/tournaments/t1?tab=${tab}`]}>
        <Routes><Route path="/admin/tournaments/:id" element={<TournamentManagePage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await screen.findByRole('heading', { level: 1, name: 'Example Open' })
}

const manual = () => screen.getByRole('button', { name: 'Add manual pairing' }).closest('form') as HTMLFormElement
const field = (name: string) => within(manual()).getByLabelText(name) as HTMLInputElement

describe('adding a pairing by hand', () => {
  it('starts at the section\'s current round and next free board', async () => {
    await open('rounds')
    expect([field('Round').value, field('Board').value]).toEqual(['2', '3'])
    fireEvent.change(field('Section'), { target: { value: 'Reserve' } })
    expect([field('Round').value, field('Board').value]).toEqual(['1', '2'])
  })
})

describe('pairing the next round in all sections', () => {
  it('leaves finished sections alone, and Cancel on nothing stops the rest', async () => {
    games = [...GAMES.filter((g) => (g as { section: string }).section === 'Reserve'), ...[1, 2, 3, 4].map((r) => game(r, 1, 'Open', 1, 2))]
    confirm.mockImplementation(() => false)
    await open('rounds')
    fireEvent.click(screen.getByRole('button', { name: 'Pair round 2, all sections' }))
    await waitFor(() => expect(api.adminGeneratePairings).toHaveBeenCalledTimes(1))
    expect(api.adminGeneratePairings.mock.calls[0][1]).toMatchObject({ section: 'Reserve', round: 2 })
    expect(confirm).not.toHaveBeenCalled()
  })

  it('offers an extra round in a finished section as its own action', async () => {
    games = [...GAMES.filter((g) => (g as { section: string }).section === 'Reserve'), ...[1, 2, 3, 4].map((r) => game(r, 1, 'Open', 1, 2))]
    await open('rounds')
    fireEvent.click(screen.getByRole('button', { name: 'Pair an extra round in Open' }))
    await waitFor(() => expect(api.adminGeneratePairings).toHaveBeenCalledTimes(1))
    expect(api.adminGeneratePairings.mock.calls[0][1]).toMatchObject({ section: 'Open', round: 5, allowExtraRound: true })
  })
})

describe('results entry', () => {
  it('opens each section on its own latest round', async () => {
    await open('rounds')
    const reserve = screen.getByRole('region', { name: 'Reserve section' })
    expect(within(reserve).getByRole('table')).toBeTruthy()
    expect(reserve.textContent).toContain('Round 1')
    expect(screen.getByRole('region', { name: 'Open section' }).textContent).toContain('Round 2')
  })

  it('offers the next round beside "All results in"', async () => {
    games = GAMES.map((g) => ({ ...g, result: '1-0' }))
    await open('rounds')
    const beside = screen.getByText('All results in').parentElement as HTMLElement
    fireEvent.click(within(beside).getByRole('button', { name: 'Pair next round' }))
    await waitFor(() => expect(api.adminGeneratePairings).toHaveBeenCalledTimes(2))
  })

  it('asks before swapping colors on a board with no result', async () => {
    confirm.mockImplementation(() => false)
    await open('rounds')
    const openSection = screen.getByRole('region', { name: 'Open section' })
    fireEvent.click(within(openSection).getByRole('button', { name: 'Swap colors on board 1' }))
    expect(confirm.mock.calls[0][0]).toContain('Ada Example')
    expect(api.adminCreatePairings).not.toHaveBeenCalled()
  })

  it('gives an unpaired late player a half-point or zero-point bye', async () => {
    await open('rounds')
    const openSection = screen.getByRole('region', { name: 'Open section' })
    expect(within(openSection).getByRole('button', { name: 'Zero-point bye for Eli Late' })).toBeTruthy()
    fireEvent.click(within(openSection).getByRole('button', { name: 'Half-point bye for Eli Late' }))
    await waitFor(() => expect(api.adminCreatePairings).toHaveBeenCalled())
    expect(api.adminCreatePairings.mock.calls[0][1]).toMatchObject({ round: 2, section: 'Open', pairings: [{ board: 3, whiteMemberId: 'm5', blackMemberId: null, bye: 'half' }] })
  })

  it('names the board when the connection drops, and offers Retry', async () => {
    api.adminUpdateGameResult.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await open('rounds')
    const openSection = screen.getByRole('region', { name: 'Open section' })
    fireEvent.click(within(openSection).getAllByRole('button', { name: '0-1' })[0])
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('board 1 in Open')
    expect(alert.textContent).not.toContain('Failed to fetch')
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(api.adminUpdateGameResult).toHaveBeenCalledTimes(2))
    expect(api.adminUpdateGameResult.mock.calls[1]).toEqual(['t1', 'g-Open-2-1', '0-1'])
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })
})

const list = () => screen.getByRole('list', { name: 'Players' })

describe('the check-in list', () => {
  it('names the player when the connection drops, and offers Retry', async () => {
    api.updateRegistration.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await open('registration')
    fireEvent.click(within(list()).getByRole('button', { name: 'Check in: Ada Example' }))
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Ada Example was not checked in')
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(api.updateRegistration).toHaveBeenCalledTimes(2))
  })

  it('clears the search after a check-in', async () => {
    await open('registration')
    const search = screen.getByLabelText('Name or US Chess ID') as HTMLInputElement
    fireEvent.change(search, { target: { value: 'ada' } })
    fireEvent.click(within(list()).getByRole('button', { name: 'Check in: Ada Example' }))
    expect(search.value).toBe('')
  })

  it('changes byes, section, payment and withdrawal from a tapped player', async () => {
    await open('registration')
    fireEvent.click(within(list()).getByRole('button', { name: 'Ada Example' }))
    const panel = screen.getByRole('group', { name: 'Changes for Ada Example' })
    fireEvent.click(within(panel).getByRole('button', { name: 'Round 3' }))
    await waitFor(() => expect(api.updateRegistration).toHaveBeenLastCalledWith('r1', { byeRounds: [3] }))
    await waitFor(() => expect((within(panel).getByLabelText('Section') as HTMLSelectElement).disabled).toBe(false))
    fireEvent.change(within(panel).getByLabelText('Section'), { target: { value: 'Reserve' } })
    await waitFor(() => expect(api.updateRegistration).toHaveBeenLastCalledWith('r1', { section: 'Reserve' }))
    await waitFor(() => expect((within(panel).getByLabelText('Payment') as HTMLSelectElement).disabled).toBe(false))
    fireEvent.change(within(panel).getByLabelText('Payment'), { target: { value: 'pending' } })
    await waitFor(() => expect(api.updateRegistration).toHaveBeenLastCalledWith('r1', { paymentStatus: 'pending' }))
    await waitFor(() => expect((within(panel).getByRole('button', { name: 'Withdraw' }) as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(within(panel).getByRole('button', { name: 'Withdraw' }))
    await waitFor(() => expect(api.updateRegistration).toHaveBeenLastCalledWith('r1', { withdrawn: true }))
  })
})

describe('walk-ins', () => {
  it('has a button near the top that goes to the form', async () => {
    await open('registration')
    const top = screen.getByRole('button', { name: 'Add walk-in: go to the form' })
    expect(top.textContent).toBe('Add walk-in')
    fireEvent.click(top)
    expect(document.activeElement).toBe(screen.getByLabelText(/^US Chess ID/))
  })

  it('starts the section at "Select"', async () => {
    await open('registration')
    expect((document.getElementById('wi-section') as HTMLSelectElement).value).toBe('')
  })

  it('marks the US Chess ID required for a rated event, and says so at the field', async () => {
    api.adminAddWalkIn.mockRejectedValueOnce(new Error('An older message.'))
    await open('registration')
    const id = screen.getByLabelText(/^US Chess ID/) as HTMLInputElement
    expect(id.labels![0].textContent).toBe('US Chess ID (required)')
    fireEvent.change(id, { target: { value: '10000001' } })
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Walt Example' } })
    fireEvent.change(document.getElementById('wi-section')!, { target: { value: 'Open' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add walk-in' }))
    await screen.findByText('An older message.')
    fireEvent.change(id, { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: '' } })
    fireEvent.invalid(id)
    // The empty name's own bubble is held back too, so the focus stays on the ID.
    expect(fireEvent.invalid(screen.getByLabelText('Full name'))).toBe(false)
    expect(screen.queryByText('An older message.')).toBeNull()
    expect(screen.getByText('Enter a US Chess ID. Rated events require it.')).toBeTruthy()
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'center' })
  })
})

describe('what the page says about the event', () => {
  it('warns when registration is open while the event is hidden', async () => {
    over = { is_visible: 0 }
    await open('registration')
    expect(screen.getByText(/Registration is open, but this event is hidden/)).toBeTruthy()
  })

  it.each([
    ['cancelled', { cancelled_at: '2026-10-01 12:00:00', status: 'upcoming' }, 'Cancelled'],
    ['finished', { status: 'completed' }, 'Finished'],
  ])('gives one status once the event is %s', async (_, change, word) => {
    over = change
    await open('details')
    const hero = screen.getByRole('heading', { level: 1 }).parentElement as HTMLElement
    expect(within(hero).getByText(word)).toBeTruthy()
    expect(hero.textContent).not.toMatch(/Reg:|upcoming|completed/)
  })
})
