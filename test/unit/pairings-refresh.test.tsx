// @vitest-environment jsdom
//
// The pairings page says when it was read and can be read again, and a load that fails or runs long offers Try again
// in plain words, never the machine's own message or a wait with no end. Every name is made up.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { SLOW_WAIT_MS, SLOW_WORDS } from '@/hooks/useSlow'

const getTournament = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), getTournament }))

const { TournamentPairingsPage } = await import('@/pages/TournamentPairingsPage')

const answer = (name: string) => ({
  tournament: { id: 't1', name, rounds: 3, status: 'upcoming', sections: [], round_schedule: [], is_visible: 1 },
  roster: [], pairings: [], standings: [], prizes: [],
})

beforeEach(() => {
  getTournament.mockReset()
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 9, 24, 10, 5))
})
afterEach(() => { cleanup(); vi.useRealTimers() })

async function draw() {
  const auth = { member: null, registrations: [] } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/tournaments/t1/pairings']}>
        <Routes><Route path="/tournaments/:id/pairings" element={<TournamentPairingsPage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await act(async () => {})
}
const press = async (name: string) => { fireEvent.click(screen.getByRole('button', { name })); await act(async () => {}) }

describe('the pairings page', () => {
  it('says when it was read, reads again on Refresh, and keeps what it has when that fails', async () => {
    getTournament.mockResolvedValueOnce(answer('Example Open'))
    await draw()
    expect(screen.getByText('Updated at 10:05 AM')).toBeTruthy()
    vi.setSystemTime(new Date(2026, 9, 24, 10, 20))
    getTournament.mockResolvedValueOnce(answer('Example Open, renamed'))
    await press('Refresh')
    expect(screen.getByText('Updated at 10:20 AM')).toBeTruthy()
    expect(screen.getByText('Example Open, renamed')).toBeTruthy()
    getTournament.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await press('Refresh')
    expect(screen.getByText(/Could not refresh/).textContent).toContain('10:20 AM')
    expect(screen.getByText('Example Open, renamed')).toBeTruthy()
  })

  it('says a failed load in plain words and tries again', async () => {
    getTournament.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce(answer('Example Open'))
    await draw()
    expect(screen.getByRole('alert').textContent).toContain('could not be loaded')
    expect(screen.queryByText(/Failed to fetch/)).toBeNull()
    await press('Try again')
    expect(screen.getByText('Example Open')).toBeTruthy()
  })

  it('stops waiting without end and offers Try again', async () => {
    getTournament.mockReturnValueOnce(new Promise(() => {})).mockResolvedValueOnce(answer('Example Open'))
    await draw()
    await act(async () => { vi.advanceTimersByTime(SLOW_WAIT_MS) })
    expect(screen.getByText(SLOW_WORDS)).toBeTruthy()
    await press('Try again')
    expect(screen.getByText('Example Open')).toBeTruthy()
  })
})
