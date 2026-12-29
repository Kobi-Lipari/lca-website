// @vitest-environment jsdom
//
// The Registration tab on event day, as a director uses it on a phone:
// - a player's bye buttons stay on one line (wrapped, four rounds made every row of the list five times as tall);
// - a chosen button is marked for dark mode, where the cards are the same navy as the light look's chosen fill,
//   and says it is chosen to a screen reader;
// - only an LCA admin is offered "refunded", which the server takes from nobody else;
// - adding a walk-in reads the roster again without blanking the page.
// Every name is made up.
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
const { CHOSEN } = await import('@/pages/tournamentManage/classes')

function player(n: number, name: string, extra: Record<string, unknown> = {}) {
  return {
    registration_id: `r${n}`, member_id: `m${n}`, full_name: name, uscf_id: `9000000${n}`, uscf_rating: 1500, uscf_expiration: null,
    section: 'Open', payment_status: 'paid', bye_rounds: [], withdrawn_at: null, checked_in_at: null, waitlisted_at: null, grade: null,
    ...extra,
  }
}

function manageAnswer(roster: unknown[]) {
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
    roster, games: [], standings: [], prizes: [],
  }
}

beforeEach(() => {
  api.adminGetTournamentManage.mockReset()
  api.adminAddWalkIn.mockReset()
})
afterEach(cleanup)

async function openRegistration(role: string, roster: unknown[]) {
  api.adminGetTournamentManage.mockResolvedValue(manageAnswer(roster))
  const member = { id: 'me', role, club_id: null }
  const auth = { user: { id: 'me' }, member, session: null, role, loading: false, directedTournamentIds: ['t1'] } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/admin/tournaments/t1?tab=registration']}>
        <Routes><Route path="/admin/tournaments/:id" element={<TournamentManagePage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await screen.findByRole('heading', { name: /Registered players/ })
}

// The Check-in list above the table names each player too, so a row is looked for in the table.
const table = () => within(screen.getByRole('table'))
const rowOf = (name: string) => table().getByText(name).closest('tr') as HTMLTableRowElement

describe('the Registration tab on event day', () => {
  it('lets an LCA admin mark a withdrawn entry refunded, and nobody else touch its payment', async () => {
    const roster = [player(1, 'Ada Example', { withdrawn_at: '2026-10-20T12:00:00Z' })]
    await openRegistration('lca_admin', roster)
    const list = () => within(rowOf('Ada Example')).getByRole('combobox', { name: 'Payment status for Ada Example' }) as HTMLSelectElement
    expect(list().disabled).toBe(false)
    cleanup()
    await openRegistration('member', roster)
    expect(list().disabled).toBe(true)
  })

  it('keeps a player\'s bye buttons on one line and names each for the player', async () => {
    await openRegistration('member', [player(1, 'Ada Example', { bye_rounds: [2] })])
    const byes = within(rowOf('Ada Example')).getAllByRole('button', { name: /^Round \d bye for Ada Example$/ })
    expect(byes).toHaveLength(4)
    const line = byes[0].parentElement as HTMLElement
    expect(line.className.split(/\s+/)).toContain('flex')
    expect(line.className.split(/\s+/)).not.toContain('flex-wrap')
    for (const b of byes) expect(b.className.split(/\s+/)).toContain('shrink-0')
    expect(byes.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false', 'false'])
  })

  it('draws a chosen button so it shows in dark mode, and says which is chosen', async () => {
    expect(CHOSEN).toMatch(/(^| )dark:bg-ink( |$)/)
    expect(CHOSEN).toMatch(/(^| )dark:text-ground( |$)/)
    await openRegistration('member', [player(1, 'Ada Example', { bye_rounds: [2], checked_in_at: '2026-10-24T14:00:00Z' })])
    const chosen = [
      screen.getByRole('button', { name: 'Visible to public' }),
      screen.getByRole('button', { name: 'Paid (cash/check)' }),
      screen.getByRole('button', { name: 'Round 2 bye for Ada Example' }),
    ]
    for (const b of chosen) {
      expect(b.getAttribute('aria-pressed')).toBe('true')
      expect(b.className).toContain(CHOSEN)
    }
    const notChosen = [screen.getByRole('button', { name: 'Hidden (draft)' }), screen.getByRole('button', { name: 'Pending' })]
    for (const b of notChosen) {
      expect(b.getAttribute('aria-pressed')).toBe('false')
      expect(b.className).not.toContain('dark:bg-ink')
    }
    expect(screen.getByRole('button', { name: 'Present: Ada Example' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('offers "refunded" to an LCA admin only', async () => {
    await openRegistration('member', [player(1, 'Ada Example'), player(2, 'Ben Example', { payment_status: 'refunded' })])
    const ada = within(rowOf('Ada Example')).getByLabelText('Payment status for Ada Example') as HTMLSelectElement
    const refunded = [...ada.options].find((o) => o.value === 'refunded') as HTMLOptionElement
    expect(refunded.disabled).toBe(true)
    expect(refunded.textContent).toBe('refunded (admin)')
    expect(ada.disabled).toBe(false)
    // An entry already marked refunded is the admin's to change.
    expect((screen.getByLabelText('Payment status for Ben Example') as HTMLSelectElement).disabled).toBe(true)
    expect(screen.getByText(/an LCA admin makes refunds and marks them here/)).toBeTruthy()
    cleanup()

    await openRegistration('lca_admin', [player(1, 'Ada Example'), player(2, 'Ben Example', { payment_status: 'refunded' })])
    const adminSelect = screen.getByLabelText('Payment status for Ada Example') as HTMLSelectElement
    const adminRefunded = [...adminSelect.options].find((o) => o.value === 'refunded') as HTMLOptionElement
    expect(adminRefunded.disabled).toBe(false)
    expect(adminRefunded.textContent).toBe('refunded')
    expect((screen.getByLabelText('Payment status for Ben Example') as HTMLSelectElement).disabled).toBe(false)
    expect(screen.getByText(/Refunds are handled manually in the Stripe dashboard/)).toBeTruthy()
  })

  it('adds a walk-in without blanking the page', async () => {
    await openRegistration('member', [player(1, 'Ada Example')])
    api.adminAddWalkIn.mockResolvedValue({})
    let finish: (value: unknown) => void = () => {}
    api.adminGetTournamentManage.mockImplementation(() => new Promise((resolve) => { finish = resolve }))
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Walt Example' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add walk-in' }))
    await waitFor(() => expect(api.adminAddWalkIn).toHaveBeenCalledWith('t1', expect.objectContaining({ fullName: 'Walt Example', section: 'Open', markPaid: true })))
    // While the roster is read again the list stays on screen, and the page never falls back to its loading line.
    await waitFor(() => expect(api.adminGetTournamentManage).toHaveBeenCalledTimes(2))
    expect(screen.queryByText('Loading tournament...')).toBeNull()
    expect(table().getByText('Ada Example')).toBeTruthy()
    finish(manageAnswer([player(1, 'Ada Example'), player(2, 'Walt Example', { member_id: 'guest-1' })]))
    await waitFor(() => expect(table().getByText('Walt Example')).toBeTruthy())
    expect((screen.getByLabelText('Full name') as HTMLInputElement).value).toBe('')
  })
})
