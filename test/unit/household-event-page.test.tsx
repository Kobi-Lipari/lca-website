// @vitest-environment jsdom
//
// The event page's Register and Register my family controls (WS06): with householdCheckout on, both open the household
// checkout at /tournaments/:id/register and the old single form and family panel are not drawn; with it off the page
// is today's, the form's "Register now" and no link. Every person and event here is made up.
import { cleanup, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { ApiMember, ApiTournamentDetail } from '@/lib/api'

const flags = vi.hoisted(() => ({ household: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'householdCheckout' ? flags.household : Reflect.get(target, key)),
    }),
  }
})
const api = vi.hoisted(() => ({
  getTournament: vi.fn(),
  getMyChildren: vi.fn(async () => []),
  getTournamentReminderStatus: vi.fn(),
  optInTournamentReminder: vi.fn(async () => ({ ok: true })),
  optOutTournamentReminder: vi.fn(async () => ({ ok: true })),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { AuthContext } = await import('@/contexts/auth-context')
const { TournamentDetailPage } = await import('@/pages/TournamentDetailPage')

const NAMED: ApiMember = {
  id: 'fx-m-household', email: 'player-one@example.org', full_name: 'Player One', uscf_id: null, uscf_rating: null, uscf_rating_updated_at: null,
  membership_status: 'expired', membership_expiry: null, role: 'member', club_id: null, created_at: '2026-01-01',
}
function tournament(over: Partial<ApiTournamentDetail> = {}): ApiTournamentDetail {
  return {
    id: 'fx-t-household', name: 'Sample Winter Open', location: 'Sample Hall', venue: null, date: '2026-12-19', end_date: null,
    entry_fee: 0, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0,
    sections: [{ id: 'sec-1', name: 'Open', entryFee: 0, ratingMax: null, ratingMin: null, gradeMin: null, gradeMax: null, rulesSet: true, cap: null, fees: { early: 0, regular: 0, late: 0 } }],
    rounds: 4, max_players: null, status: 'upcoming', description: null, registration_deadline: null, club_id: null, created_by: null, created_at: '2026-09-01 12:00:00',
    registration_status: 'open', registration_opens_at: null, is_rated: 0, is_visible: 1, round_schedule: [], registration_closes_at: null,
    custom_details: [], time_control: null, registration_url: null, eligibility: null, organizer: null, pairing_system: 'uscf',
    accelerated: 0, keep_apart: 'family', report_settings: null, is_state_championship: 0, requires_lca_membership: 0, club_name: null, club_color: null,
    waitlist_count: 0, ...over,
  } as unknown as ApiTournamentDetail
}


function show(signedIn: boolean) {
  api.getTournament.mockResolvedValue({ tournament: tournament(), roster: [], pairings: [], myRegistration: null })
  const value = {
    user: signedIn ? { id: NAMED.id } : null, member: signedIn ? NAMED : null, memberLoading: false,
    impersonating: null, session: null, role: 'member', loading: false,
  } as unknown as AuthContextValue
  const ui: ReactNode = (
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={['/tournaments/fx-t-household']}>
        <Routes><Route path="/tournaments/:id" element={<TournamentDetailPage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  )
  render(ui)
}

beforeEach(() => {
  flags.household = true
  api.getTournamentReminderStatus.mockReset().mockResolvedValue({ opted_in: false })
  api.getMyChildren.mockReset().mockResolvedValue([])
})
afterEach(cleanup)

describe('Register on an event\'s page', () => {
  it.each([true, false])('with householdCheckout on, signed in %s: Register and Register my family open the household checkout', async (signedIn) => {
    show(signedIn)
    const register = await screen.findByRole('link', { name: 'Register' })
    expect(register.getAttribute('href')).toBe('/tournaments/fx-t-household/register')
    expect(screen.getByRole('link', { name: 'Register my family' }).getAttribute('href')).toBe('/tournaments/fx-t-household/register')
    expect(screen.queryByRole('button', { name: 'Register now' })).toBeNull()
  })

  it('with householdCheckout off, keeps today\'s form and no link to the checkout', async () => {
    flags.household = false
    show(true)
    expect(await screen.findByRole('button', { name: 'Register now' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Register my family' })).toBeNull()
  })
})
