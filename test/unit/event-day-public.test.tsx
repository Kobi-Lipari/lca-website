// @vitest-environment jsdom
//
// The public pairings page on the day, as a scoreboard and as the plain list.
// Every name is made up.
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { ApiTournamentPairing } from '@/lib/api'

const flags = vi.hoisted(() => ({ scoreboard: false, phone: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, get scoreboard() { return flags.scoreboard } } }
})
vi.mock('@/hooks/useWideScreen', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/hooks/useWideScreen')>()), usePhoneScreen: () => flags.phone }))
const api = vi.hoisted(() => ({ getTournament: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
vi.mock('@/lib/scopeStylesheets', () => ({ loadScopeStylesheet: () => Promise.resolve(), scopeStylesheetPending: () => null, scopeFacesPending: () => null }))

const { TournamentPairingsPage } = await import('@/pages/TournamentPairingsPage')
afterEach(() => { cleanup(); flags.scoreboard = false; flags.phone = false })

const game = (round: number, board: number, section: string, result = 'pending', bye = false): ApiTournamentPairing => ({
  id: `g${round}-${section}-${board}`, tournament_id: 't1', round, board, section, result,
  white_member_id: `w${round}${section}${board}`, black_member_id: bye ? null : `b${round}${section}${board}`,
  white_name: `White ${section} ${round}.${board}`, black_name: bye ? undefined : `Black ${section} ${round}.${board}`, white_rating: 1500, black_rating: 1400,
})
const GAMES = [game(1, 1, 'Open', '1-0'), game(2, 1, 'Open'), game(2, 2, 'Open', 'bye', true), game(1, 1, 'Reserve')]

async function draw() {
  api.getTournament.mockResolvedValue({
    tournament: { id: 't1', name: 'Sample Open', date: '2026-11-07', rounds: 3, status: 'active', is_visible: 1, sections: [{ name: 'Open' }, { name: 'Reserve' }], round_schedule: [] },
    pairings: GAMES, prizes: [], roster: [],
    standings: [{ member_id: 'w1Open1', full_name: 'White Open 1.1', section: 'Open', rating: 1500, score: 1, wins: 1, draws: 0, losses: 0, place: 1, placeLabel: '1', tiebreaks: { modifiedMedian: 0, solkoff: 0, cumulative: 0, oppCumulative: 0, blacks: 0 } }],
  })
  render(
    <AuthContext.Provider value={{ user: null, member: null, registrations: [], role: 'member' } as unknown as AuthContextValue}>
      <MemoryRouter initialEntries={['/tournaments/t1/pairings']}>
        <Routes><Route path="/tournaments/:id/pairings" element={<TournamentPairingsPage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await screen.findByRole('heading', { level: 1 })
}

describe('the plain pairings list', () => {
  it('does not call a round completed while a game is pending', async () => {
    await draw()
    expect(screen.getByRole('button', { name: /Round 2/ }).textContent).toContain('In progress')
  })

  it('labels White and Black', async () => {
    await draw()
    const row = screen.getByText(/Black Open 2\.1/).closest('li') as HTMLElement
    expect(within(row).getByText('White')).toBeTruthy()
    expect(within(row).getByText('Black')).toBeTruthy()
  })

  it('opens the latest round of each section', async () => {
    await draw()
    expect(screen.getByText(/White Open 2\.1/)).toBeTruthy()
    expect(screen.getByText(/White Reserve 1\.1/)).toBeTruthy()
  })

  it('puts the boards before the standings on a phone', async () => {
    flags.phone = true
    await draw()
    const order = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(order).toEqual(['Round pairings', 'Current standings'])
  })
})

describe('the scoreboard', () => {
  it('shows each section on its own latest round', async () => {
    flags.scoreboard = true
    await draw()
    const reserve = screen.getByRole('region', { name: 'Reserve' })
    expect(reserve.textContent).toContain('Round 1')
    expect(reserve.textContent).toContain('White Reserve 1.1')
    expect(screen.getByRole('region', { name: 'Open' }).textContent).toContain('White Open 2.1')
  })
})

describe('the event page of a cancelled event', () => {
  it('says Cancelled and nothing about the stage it was at', async () => {
    const { EventBand } = await import('@/areas/events/components/event/EventHeader')
    render(
      <MemoryRouter>
        <EventBand name="Sample Open" date="2026-11-07" endDate={null} location="Example City" rounds={4} timeControl={null} isRated
          isStateChampionship={false} stage="closed" nowMs={Date.UTC(2026, 9, 1)} entered={3} limit={null} hasPairings={false} tournamentId="t1" cancelled />
      </MemoryRouter>,
    )
    expect(screen.getByText('Cancelled')).toBeTruthy()
    expect(screen.queryByText(/Registration closed|Upcoming|Registration open/)).toBeNull()
  })
})
