// @vitest-environment jsdom
//
// The order of the cards on an event's Rounds tab (the roundsResultsFirst switch):
// - the rule itself: the old order before the first pairing and with the switch off; results, then pairing the next
//   round, once any round is paired with the switch on;
// - on the page: the headings come in that order in the page itself, every card is still there, and a result can
//   still be entered and a round still paired from where the cards now sit;
// - a view-only visitor sees the same order and can change nothing.
// Every name is made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { ROUNDS_ORDER_PLAYING, ROUNDS_ORDER_SETUP, roundsOrder } from '@/areas/events/roundsOrder'

const flags = vi.hoisted(() => ({ roundsResultsFirst: true }))
const api = vi.hoisted(() => ({
  adminGetTournamentManage: vi.fn(),
  adminUpdateGameResult: vi.fn(),
  adminGeneratePairings: vi.fn(),
  getMe: vi.fn(async () => ({ member: { role: 'member' } })),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'roundsResultsFirst' ? flags.roundsResultsFirst : Reflect.get(target, key)),
    }),
  }
})

const { TournamentManagePage } = await import('@/pages/TournamentManagePage')
const { DECLARED_SWITCHES } = await vi.importActual<typeof import('@/lib/features')>('@/lib/features')

function player(n: number, name: string) {
  return {
    registration_id: `r${n}`, member_id: `m${n}`, full_name: name, uscf_id: `9000000${n}`, uscf_rating: 1500, uscf_expiration: null,
    section: 'Open', payment_status: 'paid', bye_rounds: [], withdrawn_at: null, checked_in_at: null, waitlisted_at: null, grade: null,
  }
}
const ROSTER = [player(1, 'Ada Example'), player(2, 'Ben Sample'), player(3, 'Cleo Example'), player(4, 'Dee Sample')]
const GAMES = [
  { id: 'g1', tournament_id: 't1', round: 1, board: 1, section: 'Open', white_member_id: 'm1', black_member_id: 'm2', result: 'pending', white_name: 'Ada Example', black_name: 'Ben Sample' },
  { id: 'g2', tournament_id: 't1', round: 1, board: 2, section: 'Open', white_member_id: 'm3', black_member_id: 'm4', result: '1-0', white_name: 'Cleo Example', black_name: 'Dee Sample' },
]

function manageAnswer(games: unknown[]) {
  return {
    tournament: {
      id: 't1', name: 'Example Open', location: 'Example City, LA', venue: null, date: '2026-10-24', end_date: null,
      entry_fee: 30, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0,
      member_discount: 0, requires_lca_membership: 1,
      sections: [{ name: 'Open', entryFee: 30 }], rounds: 4, max_players: null, status: 'upcoming', description: null, registration_deadline: null,
      club_id: null, created_by: null, created_at: '2026-09-01 12:00:00', registration_status: 'open', registration_opens_at: null,
      is_rated: 0, is_visible: 1, round_schedule: [], registration_closes_at: null, custom_details: [], time_control: null,
      registration_url: null, eligibility: null, organizer: null, pairing_system: 'uscf', accelerated: 0, keep_apart: 'family',
      report_settings: null, is_state_championship: 0, club_name: null, club_color: null, waitlist_count: 0,
    },
    roster: ROSTER, games, standings: [], prizes: [],
  }
}

beforeEach(() => {
  flags.roundsResultsFirst = true
  for (const fn of Object.values(api)) if (fn !== api.getMe) fn.mockReset()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

async function openRounds(games: unknown[], { role = 'member', directs = true }: { role?: string; directs?: boolean } = {}) {
  api.adminGetTournamentManage.mockResolvedValue(manageAnswer(games))
  const member = { id: 'me', role, club_id: null }
  const auth = { user: { id: 'me' }, member, session: null, role, loading: false, directedTournamentIds: directs ? ['t1'] : [] } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/admin/tournaments/t1?tab=rounds']}>
        <Routes><Route path="/admin/tournaments/:id" element={<TournamentManagePage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await screen.findByText('Pair the next round')
}

/** The cards' titles in the order the page holds them: its h2 headings, and the manual override's summary line. */
function cardTitles(): string[] {
  const main = screen.getByText('Pair the next round').closest('.space-y-8') as HTMLElement
  return [...main.querySelectorAll('h2, details > summary')].map((el) => (el.textContent ?? '').trim())
}

const SETUP = ['Rounds & schedule', 'Pair the next round', 'Manual pairing override', 'Pairings & results']
const PLAYING = ['Pairings & results', 'Pair the next round', 'Manual pairing override', 'Rounds & schedule']

describe('the rounds order switch', () => {
  it('is declared and starts off', () => {
    expect(DECLARED_SWITCHES.roundsResultsFirst).toBe(false)
  })
})

describe('the rule', () => {
  it('keeps the old order with the switch off, however many rounds are paired', () => {
    expect(roundsOrder(false, 0)).toEqual(ROUNDS_ORDER_SETUP)
    expect(roundsOrder(false, 1)).toEqual(ROUNDS_ORDER_SETUP)
    expect(roundsOrder(false, 500)).toEqual(ROUNDS_ORDER_SETUP)
  })

  it('keeps the old order with the switch on until a round is paired', () => {
    expect(roundsOrder(true, 0)).toEqual(ROUNDS_ORDER_SETUP)
  })

  it('puts results first and pairing second once any board is paired', () => {
    expect(roundsOrder(true, 1)).toEqual(ROUNDS_ORDER_PLAYING)
    expect(roundsOrder(true, 40)).toEqual(ROUNDS_ORDER_PLAYING)
    expect(ROUNDS_ORDER_PLAYING.slice(0, 2)).toEqual(['results', 'pair'])
    expect(ROUNDS_ORDER_PLAYING[ROUNDS_ORDER_PLAYING.length - 1]).toBe('schedule')
  })

  it('holds the same cards in both orders, each once', () => {
    expect([...ROUNDS_ORDER_PLAYING].sort()).toEqual([...ROUNDS_ORDER_SETUP].sort())
    expect(new Set(ROUNDS_ORDER_SETUP).size).toBe(ROUNDS_ORDER_SETUP.length)
    expect(ROUNDS_ORDER_SETUP).toEqual(['schedule', 'pair', 'publish', 'manual', 'results'])
  })
})

describe('the Rounds tab', () => {
  it('keeps its order while the switch is off, with rounds paired', async () => {
    flags.roundsResultsFirst = false
    await openRounds(GAMES)
    expect(cardTitles()).toEqual(SETUP)
  })

  it('keeps its order with the switch on before the first pairing', async () => {
    await openRounds([])
    expect(cardTitles()).toEqual(SETUP)
    expect(screen.getByText('No pairings yet.')).toBeTruthy()
  })

  it('puts results first, then pairing the next round, once round 1 is paired, and keeps every card', async () => {
    await openRounds(GAMES)
    expect(cardTitles()).toEqual(PLAYING)
    // Nothing went missing with the move: the schedule's fields, the pairing button and the override are all there.
    expect(screen.getByLabelText('Number of rounds')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Save schedule' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Pair round 2' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add manual pairing' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Delete Rd 1 pairings/ })).toBeTruthy()
  })

  it('still saves a result entered from the top card', async () => {
    await openRounds(GAMES)
    api.adminUpdateGameResult.mockResolvedValue({})
    const results = screen.getByRole('heading', { name: 'Pairings & results' }).closest('.rounded-xl') as HTMLElement
    const board = within(results).getByText('Ada Example').closest('tr, li, div') as HTMLElement
    expect(board).toBeTruthy()
    fireEvent.click(within(results).getAllByRole('button', { name: /1-0/ })[0])
    await waitFor(() => expect(api.adminUpdateGameResult).toHaveBeenCalledWith('t1', 'g1', '1-0'))
  })

  it('moves to the event-day order as soon as round 1 is paired from the page', async () => {
    await openRounds([])
    expect(cardTitles()).toEqual(SETUP)
    api.adminGeneratePairings.mockResolvedValue({ games: GAMES, notes: [] })
    api.adminGetTournamentManage.mockResolvedValue(manageAnswer(GAMES))
    fireEvent.click(screen.getByRole('button', { name: 'Pair round 1' }))
    await waitFor(() => expect(cardTitles()).toEqual(PLAYING))
  })

  it('shows a view-only visitor the same order, with nothing to press', async () => {
    await openRounds(GAMES, { role: 'lca_observer', directs: false })
    expect(cardTitles()).toEqual(PLAYING)
    expect((screen.getByRole('button', { name: 'Pair round 2' }) as HTMLButtonElement).matches(':disabled')).toBe(true)
    expect((screen.getByRole('button', { name: 'Save schedule' }) as HTMLButtonElement).matches(':disabled')).toBe(true)
  })
})
