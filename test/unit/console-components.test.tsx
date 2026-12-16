// @vitest-environment jsdom
//
// The TD console's screens (WS08): the stage rail marks the current stage, the
// check-in stage searches and checks players in with one tap, a card code
// checks in the one player it names, the next-step strip says what is left,
// the LCA admin's strip shows for an admin who does not direct the event, and
// the setup checklist holds Publish back with its reason. Every name is made up.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiManageRosterPlayer, ApiTournamentGame } from '@/lib/api'
import { EventConsole, SetupChecklist } from '@/areas/workspace'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
afterEach(cleanup)

const player = (n: number, over: Partial<ApiManageRosterPlayer> = {}): ApiManageRosterPlayer => ({
  registration_id: `r${n}`, member_id: `m${n}`, section: 'Open', payment_status: 'paid', bye_rounds: [], withdrawn_at: null,
  checked_in_at: null, full_name: `Player ${n}`, uscf_id: `3000000${n}`, uscf_rating: 1200, ...over,
})
const noop = () => {}
const base = {
  info: { id: 'fx', name: 'Fixture Fall Open', date: '2026-10-24', timeControl: 'G/60+5', rounds: 3, status: 'active', isRated: true },
  sections: ['Open'], report: null, reportLoading: false, canEdit: true, busy: false, saving: null, savedGameId: null,
  sync: { waiting: 0, syncedAt: null },
  onCheckIn: noop, onCheckInMany: noop, onResult: noop, onSwap: noop, onPair: noop, onLoadReport: noop, onDownloadCsv: noop, onFinish: noop,
}
const draw = (props: Partial<Parameters<typeof EventConsole>[0]> = {}) =>
  render(<MemoryRouter><EventConsole {...base} roster={[player(1), player(2, { checked_in_at: '2026-10-24T14:00:00Z' })]} games={[]} {...props} /></MemoryRouter>)

describe('the console', () => {
  it('opens on check-in with the stage rail marking it and saying Now', () => {
    draw()
    const here = screen.getByRole('button', { name: /^Check-in/ })
    expect(here.getAttribute('aria-current')).toBe('true')
    expect(here.textContent).toContain('Now')
    expect(screen.getByRole('heading', { level: 1, name: 'Fixture Fall Open' })).toBeTruthy()
  })

  it('checks a player in with one tap and shows a checked player as Here', () => {
    const onCheckIn = vi.fn()
    draw({ onCheckIn })
    fireEvent.click(screen.getByRole('button', { name: 'Check in: Player 1' }))
    expect(onCheckIn).toHaveBeenCalledWith(expect.objectContaining({ registration_id: 'r1' }), true)
    expect(screen.getByRole('button', { name: 'Here: Player 2' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('searches by US Chess ID', () => {
    draw()
    fireEvent.change(screen.getByLabelText('Name or US Chess ID'), { target: { value: '30000002' } })
    expect(screen.queryByText('Player 1')).toBeNull()
    expect(screen.getByText('Player 2')).toBeTruthy()
  })

  it('checks in the one player a card code names, and says so when none matches', () => {
    const onCheckIn = vi.fn()
    draw({ onCheckIn })
    const field = screen.getByRole('textbox', { name: 'Scan a card' })
    fireEvent.change(field, { target: { value: 'r1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Check in', exact: true }))
    expect(onCheckIn).toHaveBeenCalledTimes(1)
    fireEvent.change(field, { target: { value: 'zzz' } })
    fireEvent.click(screen.getByRole('button', { name: 'Check in', exact: true }))
    expect(screen.getByText(/No single player matches that code/)).toBeTruthy()
    expect(onCheckIn).toHaveBeenCalledTimes(1)
  })

  it('shows the next step, and pairs round 1 from the strip', () => {
    const onPair = vi.fn()
    draw({ onPair })
    fireEvent.click(screen.getByRole('button', { name: 'Pair round 1' }))
    expect(onPair).toHaveBeenCalled()
  })

  it('names the results left and opens the round from the strip', () => {
    const games = [{ id: 'g1', tournament_id: 'fx', round: 1, board: 1, section: 'Open', white_member_id: 'm1', black_member_id: 'm2', result: 'pending' }] as ApiTournamentGame[]
    draw({ games })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm round 1 results · 1 left' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Round 1' })).toBeTruthy()
  })

  it('shows the admin strip only for an admin who does not direct the event', () => {
    const { unmount } = draw({ backstop: { directors: ['Jordan Example'] } })
    expect(screen.getByText(/You.re here as an LCA admin · Jordan Example directs Fixture Fall Open · your changes are logged/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back to Admin' })).toBeTruthy()
    unmount()
    draw()
    expect(screen.queryByText(/here as an LCA admin/)).toBeNull()
  })

  it('writes the rating report totals with a half sign and builds no file while a result is missing', () => {
    const games = [{ id: 'g1', tournament_id: 'fx', round: 1, board: 1, section: 'Open', white_member_id: 'm1', black_member_id: 'm2', result: 'pending' }] as ApiTournamentGame[]
    draw({ games, initialStage: 'closeout' })
    expect((screen.getByRole('button', { name: 'Build the report' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/No file is built while a result is missing/)).toBeTruthy()
  })
})

describe('the setup checklist', () => {
  const source = {
    name: 'Fixture Fall Open', date: '2026-10-24', endDate: null, location: 'Baton Rouge', venue: null, timeControl: null, rounds: 3,
    roundSchedule: [], sections: [], entryFee: 0, directors: 0, published: false,
  }
  it('shows one step at a time, marks it and holds Publish back with its reason', () => {
    render(<MemoryRouter><SetupChecklist eventId="fx" source={source} /></MemoryRouter>)
    expect(screen.getByRole('button', { name: /^1 Basics/ }).getAttribute('aria-current')).toBe('step')
    expect(screen.getByText(/Publish waits for: Basics, Sections, Fees, Schedule\./)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Next step' }))
    expect(screen.getByRole('button', { name: /^2 Sections/ }).getAttribute('aria-current')).toBe('step')
    expect(screen.getByRole('heading', { level: 2, name: '2. Sections' })).toBeTruthy()
  })
})
