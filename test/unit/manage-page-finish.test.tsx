// @vitest-environment jsdom
//
// Finishing an event from the Standings tab. An event with no round paired cannot be finished and says what to do
// next; one whose results are all in but whose rounds are not all played says so, and its question names what is
// unplayed before it finishes; one that is complete asks the plain question. A section with no players does not
// keep a complete event "in progress". Every name is made up.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const api = vi.hoisted(() => ({
  adminGetTournamentManage: vi.fn(),
  adminUpdateTournament: vi.fn(),
  getMe: vi.fn(async () => ({ member: { role: 'member' } })),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { TournamentManagePage } = await import('@/pages/TournamentManagePage')

const player = (n: number, section: string) => ({
  registration_id: `r${n}`, member_id: `m${n}`, full_name: `Player ${n}`, uscf_id: null, uscf_rating: 1500, uscf_expiration: null,
  section, payment_status: 'paid', bye_rounds: [], withdrawn_at: null, checked_in_at: null, waitlisted_at: null, grade: null,
})
const game = (round: number, section: string, result = '1-0') => ({
  id: `g-${section}-${round}`, tournament_id: 't1', round, board: 1, section, white_member_id: 'm1', black_member_id: 'm2',
  white_name: 'Player 1', black_name: 'Player 2', result,
})

function answer(games: unknown[], roster: unknown[] = [player(1, 'Open'), player(2, 'Open')]) {
  return {
    tournament: {
      id: 't1', name: 'Example Open', location: 'Example City, LA', venue: null, date: '2026-10-24', end_date: null,
      entry_fee: 0, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0,
      member_discount: 0, requires_lca_membership: 1,
      sections: [{ name: 'Open', entryFee: 0 }, { name: 'Reserve', entryFee: 0 }], rounds: 2, max_players: null, status: 'active', description: null, registration_deadline: null,
      club_id: null, created_by: null, created_at: '2026-09-01 12:00:00', registration_status: 'closed', registration_opens_at: null,
      is_rated: 0, is_visible: 1, round_schedule: [], registration_closes_at: null, custom_details: [], time_control: null,
      registration_url: null, eligibility: null, organizer: null, pairing_system: 'uscf', accelerated: 0, keep_apart: 'family',
      report_settings: null, is_state_championship: 0, club_name: null, club_color: null, waitlist_count: 0,
    },
    roster, games, standings: [], prizes: [],
  }
}

let asked: string[] = []
beforeEach(() => {
  asked = []
  api.adminGetTournamentManage.mockReset()
  api.adminUpdateTournament.mockReset()
  api.adminUpdateTournament.mockResolvedValue({})
  vi.spyOn(window, 'confirm').mockImplementation((words) => { asked.push(String(words)); return true })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

async function openStandings(games: unknown[], roster?: unknown[]) {
  api.adminGetTournamentManage.mockResolvedValue(answer(games, roster))
  const member = { id: 'me', role: 'member', club_id: null }
  const auth = { user: { id: 'me' }, member, session: null, role: 'member', loading: false, directedTournamentIds: ['t1'] } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/admin/tournaments/t1?tab=standings']}>
        <Routes><Route path="/admin/tournaments/:id" element={<TournamentManagePage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  return await screen.findByRole('button', { name: 'Finish event' }) as HTMLButtonElement
}

describe('finishing an event', () => {
  it('cannot finish an event with no round paired, and says what to do', async () => {
    const finish = await openStandings([])
    expect(finish.disabled).toBe(true)
    expect(screen.getByText('Not started yet')).toBeTruthy()
    expect(screen.getByText('No round has been paired. Pair round 1 on the Rounds tab.')).toBeTruthy()
  })

  it('holds the finish while a result is missing', async () => {
    const finish = await openStandings([game(1, 'Open'), game(2, 'Open', 'pending')])
    expect(finish.disabled).toBe(true)
    expect(screen.getByText('1 result still to enter.')).toBeTruthy()
  })

  it('names the unplayed rounds before finishing an event early', async () => {
    const finish = await openStandings([game(1, 'Open')])
    expect(finish.disabled).toBe(false)
    expect(screen.getByText('Event in progress')).toBeTruthy()
    expect(screen.getByText('Every result so far is in. Pair the next round on the Rounds tab, or finish the event early.')).toBeTruthy()
    fireEvent.click(finish)
    await waitFor(() => expect(api.adminUpdateTournament).toHaveBeenCalledWith('t1', { status: 'completed' }))
    expect(asked).toEqual(['Not every round has been played: Open has 1 of 2 rounds paired. Finish this event anyway? The public page will show these as final standings.'])
  })

  it('asks the plain question once every round is in, and an empty section does not hold the event open', async () => {
    const finish = await openStandings([game(1, 'Open'), game(2, 'Open')])
    expect(screen.getByText('All rounds are in')).toBeTruthy()
    fireEvent.click(finish)
    await waitFor(() => expect(api.adminUpdateTournament).toHaveBeenCalledWith('t1', { status: 'completed' }))
    expect(asked).toEqual(['Finish this event? The public page will show final standings.'])
  })

  it('does nothing when the director says no', async () => {
    const finish = await openStandings([game(1, 'Open')])
    vi.mocked(window.confirm).mockReturnValue(false)
    fireEvent.click(finish)
    await Promise.resolve()
    expect(api.adminUpdateTournament).not.toHaveBeenCalled()
  })
})

describe('the rounds paired in the heading', () => {
  it('counts only the round every section with players has reached', async () => {
    await openStandings(
      [game(1, 'Open'), game(2, 'Open'), game(1, 'Reserve')],
      [player(1, 'Open'), player(2, 'Open'), player(3, 'Reserve'), player(4, 'Reserve')],
    )
    expect(screen.getByText('rounds paired').previousElementSibling?.textContent).toBe('1/2')
  })
})
