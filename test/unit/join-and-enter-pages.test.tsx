// @vitest-environment jsdom
//
// "Membership with the entry" (joinAndEnter) on the pages: a player without the membership goes from the event's form
// to the household checkout with the choices kept, and sees the membership and the entry as two lines of one total.
// With the setting off the form enters as before and the checkout's address is not found. Every name is made up.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { ApiMember, ApiTournamentDetail } from '@/lib/api'

const flags = vi.hoisted(() => ({ join: true }))
vi.mock('@/lib/siteSettings', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/siteSettings')>()), useJoinAndEnter: () => flags.join }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getTournament: async () => ({ tournament: TOURNAMENT, roster: [], pairings: [], myRegistration: null }),
  getMyChildren: async () => [],
  getTournamentReminderStatus: async () => ({ opted_in: false }),
}))
vi.mock('@/areas/registration/api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getHouseholdCheckoutInfo: async () => ({ membershipRequiredForAll: false, openOrderId: null }),
}))

const { AuthContext } = await import('@/contexts/auth-context')
const { TournamentDetailPage } = await import('@/pages/TournamentDetailPage')
const { HouseholdCheckoutRoute } = await import('@/pages/HouseholdCheckoutPage')

const MEMBER = {
  id: 'fx-m-join', email: 'player-one@example.org', full_name: 'Player One', uscf_id: null, uscf_rating: null,
  membership_status: 'expired', membership_expiry: '2098-01-01', role: 'member', club_id: null, created_at: '2026-01-01',
} as unknown as ApiMember
const TOURNAMENT = {
  id: 'fx-t-join', name: 'Sample Open', location: 'Sample Hall', venue: null, date: '2099-03-01', end_date: null,
  entry_fee: 30, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0,
  sections: [{ id: 'sec-1', name: 'Open', entryFee: 30, ratingMax: null, ratingMin: null, gradeMin: null, gradeMax: null, rulesSet: true, cap: null, fees: { early: null, regular: 30, late: null } }],
  rounds: 4, max_players: null, status: 'upcoming', registration_status: 'open', is_rated: 0, is_visible: 1, round_schedule: [],
  custom_details: [], club_id: null, requires_lca_membership: 1, waitlist_count: 0,
} as unknown as ApiTournamentDetail

function show(path: string) {
  const value = { user: { id: MEMBER.id }, member: MEMBER, memberLoading: false, impersonating: null, session: null, role: 'member', loading: false } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/tournaments/:id" element={<TournamentDetailPage />} />
          <Route path="/tournaments/:id/register" element={<HouseholdCheckoutRoute />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

beforeEach(() => { flags.join = true; sessionStorage.clear() })
afterEach(cleanup)

describe('joining while entering', () => {
  it('carries the choices from the event to one total with the membership and the entry apart', async () => {
    show('/tournaments/fx-t-join')
    expect(await screen.findByText(/This event needs a current LCA membership/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Rd 2' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue: membership and entry' }))
    expect(await screen.findByRole('button', { name: 'Pay $45.00' })).toBeTruthy()
    expect((screen.getByRole('checkbox', { name: 'Player One (me)' }) as HTMLInputElement).checked).toBe(true)
    expect(screen.getByRole('button', { name: 'Round 2' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText('Player One: LCA Adult Membership (1 year)')).toBeTruthy()
    expect(screen.getByText('Player One: Open')).toBeTruthy()
  })

  it('with the setting off, keeps today\'s button and finds no checkout', async () => {
    flags.join = false
    show('/tournaments/fx-t-join')
    expect(await screen.findByRole('button', { name: 'Register now' })).toBeTruthy()
    expect(screen.queryByText(/needs a current LCA membership/)).toBeNull()
    cleanup()
    show('/tournaments/fx-t-join/register')
    expect(await screen.findByText(/The page you asked for is not here/)).toBeTruthy()
  })
})
