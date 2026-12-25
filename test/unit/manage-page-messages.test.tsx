// @vitest-environment jsdom
//
// A refused action on the manage page says so where the director is looking. The words are drawn with the tab bar,
// which sticks under the site's header (--header-h), not at the top of a page that may be thousands of pixels
// above a long roster; they are an alert, and Dismiss takes them away. Every name is made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const api = vi.hoisted(() => ({
  adminGetTournamentManage: vi.fn(),
  adminAddWalkIn: vi.fn(),
  getMe: vi.fn(async () => ({ member: { role: 'member' } })),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { TournamentManagePage } = await import('@/pages/TournamentManagePage')

const ANSWER = {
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
  roster: [], games: [], standings: [], prizes: [],
}

beforeEach(() => {
  api.adminGetTournamentManage.mockReset()
  api.adminGetTournamentManage.mockResolvedValue(ANSWER)
  api.adminAddWalkIn.mockReset()
})
afterEach(cleanup)

async function openRegistration() {
  const member = { id: 'me', role: 'member', club_id: null }
  const auth = { user: { id: 'me' }, member, session: null, role: 'member', loading: false, directedTournamentIds: ['t1'] } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/admin/tournaments/t1?tab=registration']}>
        <Routes><Route path="/admin/tournaments/:id" element={<TournamentManagePage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await screen.findByRole('heading', { name: /Registered players/ })
}

/** The bar the tabs are drawn in. */
const tabBar = () => screen.getByRole('button', { name: 'Standings' }).closest('.sticky') as HTMLElement

describe('a refused action on the manage page', () => {
  it('keeps the tabs under the site header, not behind it', async () => {
    await openRegistration()
    const classes = tabBar().className.split(/\s+/)
    expect(classes).toContain('top-[var(--header-h,0px)]')
    expect(classes).not.toContain('top-0')
  })

  it('draws the words with the tabs as an alert, and Dismiss takes them away', async () => {
    await openRegistration()
    expect(screen.queryByRole('alert')).toBeNull()
    api.adminAddWalkIn.mockRejectedValue(new Error('This tournament is full'))
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Walt Example' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add walk-in' }))
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText('This tournament is full').className.split(/\s+/)).toContain('text-destructive')
    // In the bar that stays on screen, and nowhere else on the page.
    expect(tabBar().contains(alert)).toBe(true)
    expect(screen.getAllByText('This tournament is full')).toHaveLength(1)
    // What was typed is kept, so the director can put it right and try again.
    expect((screen.getByLabelText('Full name') as HTMLInputElement).value).toBe('Walt Example')
    fireEvent.click(within(alert).getByRole('button', { name: 'Dismiss' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })
})
