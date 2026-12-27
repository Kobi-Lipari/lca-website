// @vitest-environment jsdom
//
// The event page with the switches as the app ships them: the one "Who is
// playing?" list (whoIsPlaying), Change section (changeSection) and straight to
// payment (payAfterEntry) on together, with a parent's switched view of a child
// (familyView). No switch is replaced here. The clock is pinned before the
// event. Every name here is made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { ApiMember, ApiTournamentDetail } from '@/lib/api'
import { FEATURES } from '@/lib/features'

const api = vi.hoisted(() => ({
  getTournament: vi.fn(),
  getMyChildren: vi.fn(),
  getTournamentReminderStatus: vi.fn(async () => ({ opted_in: false })),
  createRegistration: vi.fn(),
  createBatchRegistration: vi.fn(),
  payRegistration: vi.fn(),
  updateRegistration: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { TournamentDetailPage } = await import('@/pages/TournamentDetailPage')
const { FAMILY_VIEW_KEY } = await import('@/areas/households/familyView')

const PARENT = {
  id: 'm1', email: 'parent-one@example.org', full_name: 'Parent One', uscf_id: '11110000', uscf_rating: 1500, uscf_rating_updated_at: null,
  membership_status: 'active', membership_expiry: null, role: 'member', club_id: null, created_at: '2026-01-01', guardian_id: null,
} as unknown as ApiMember

const section = (id: string, name: string, fee: number) => ({
  id, name, entryFee: fee, ratingMax: null, ratingMin: null, gradeMin: null, gradeMax: null, rulesSet: true, cap: null, fees: { early: fee, regular: fee, late: fee },
})

const EVENT = {
  id: 't1', name: 'Sample Winter Open', location: 'Example City, LA', venue: 'Example Hall', date: '2026-12-12', end_date: null,
  entry_fee: 30, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0,
  sections: [section('sec-1', 'Open', 30), section('sec-2', 'Reserve', 20)],
  rounds: 4, max_players: null, status: 'upcoming', description: 'A made-up event.', registration_deadline: null, club_id: null, created_by: null,
  created_at: '2026-08-01 12:00:00', registration_status: 'open', registration_opens_at: null, is_rated: 0, is_visible: 1, round_schedule: [],
  registration_closes_at: null, custom_details: [], time_control: null, registration_url: null, eligibility: null, organizer: null,
  pairing_system: 'uscf', accelerated: 0, keep_apart: 'family', report_settings: null, is_state_championship: 0, requires_lca_membership: 0,
  club_name: null, club_color: null, waitlist_count: 0,
} as unknown as ApiTournamentDetail

const UNPAID = { id: 'r-c1', section: 'Open', payment_status: 'pending', withdrawn_at: null, waitlisted_at: null }
const child = (id: string, name: string, registration: unknown = null) => ({
  id, full_name: name, uscf_id: '22220000', uscf_rating: 900, membership_status: 'none', membership_expiry: null, membership_type: null,
  created_at: '2026-01-01', registration,
})

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  })) as unknown as typeof window.matchMedia
  Element.prototype.scrollIntoView = () => {}
})
beforeEach(() => {
  sessionStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-02T18:00:00Z'))
  for (const fn of Object.values(api)) fn.mockReset()
  api.getTournamentReminderStatus.mockResolvedValue({ opted_in: false })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

async function theList(children: unknown[]) {
  api.getMyChildren.mockResolvedValue(children)
  api.getTournament.mockResolvedValue({ tournament: EVENT, roster: [], pairings: [], myRegistration: null })
  const value = { user: { id: 'm1' }, member: PARENT, session: null, role: 'member', loading: false, impersonating: null } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={['/tournaments/t1']}>
        <Routes><Route path="/tournaments/:id" element={<TournamentDetailPage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await waitFor(() => expect(document.querySelector('[data-slot="who-is-playing"]')).not.toBeNull())
  return document.querySelector<HTMLElement>('[data-slot="who-is-playing"]')!
}

describe('the member features together, as shipped', () => {
  it('has the switches on that this file reads', () => {
    for (const name of ['whoIsPlaying', 'changeSection', 'payAfterEntry', 'familyView'] as const) expect(FEATURES[name], name).toBe(true)
  })

  it('a parent with one child entered and unpaid changes that entry\'s section from the list, and can still enter the other child', async () => {
    api.updateRegistration.mockResolvedValue({ registration: { section: 'Reserve' }, feeNote: 'The entry fee is now $20.' })
    const root = await theList([child('c1', 'Child One', UNPAID), child('c2', 'Child Two')])
    expect(within(root).queryByRole('checkbox', { name: /Child One/ })).toBeNull()
    fireEvent.click(within(root).getByRole('button', { name: /Change section/ }))
    fireEvent.change(within(root).getByRole('combobox'), { target: { value: 'Reserve' } })
    fireEvent.click(within(root).getByRole('button', { name: /^Save/ }))
    await waitFor(() => expect(api.updateRegistration).toHaveBeenCalledTimes(1))
    expect(api.updateRegistration.mock.calls[0][0]).toBe('r-c1')
    await waitFor(() => expect(root.textContent).toContain('Child One · Reserve · payment pending'))
    fireEvent.click(within(root).getByRole('checkbox', { name: 'Child Two' }))
    fireEvent.change(within(root).getByLabelText('Section for Child Two'), { target: { value: 'Open' } })
    expect(within(root).getByRole('button', { name: 'Register Child Two, pay $30' })).toBeTruthy()
    expect(api.createRegistration).not.toHaveBeenCalled()
  })

  it('a parent switched to a child\'s page gets the one list with that child ticked and nobody else, and the family path only', async () => {
    sessionStorage.setItem(FAMILY_VIEW_KEY, JSON.stringify({ parentId: 'm1', childId: 'c1', childName: 'Child One' }))
    api.createBatchRegistration.mockResolvedValue({ registrations: [], total: 30, paymentUrl: null, message: 'Registered.' })
    const root = await theList([child('c1', 'Child One'), child('c2', 'Child Two')])
    const box = (name: RegExp) => within(root).getByRole('checkbox', { name }) as HTMLInputElement
    await waitFor(() => expect(box(/Child One/).checked).toBe(true))
    expect(box(/Parent One/).checked).toBe(false)
    expect(box(/Child Two/).checked).toBe(false)
    expect(screen.queryByRole('button', { name: 'Register now' })).toBeNull()
    expect(screen.queryByText('Register your family')).toBeNull()
    fireEvent.change(within(root).getByLabelText('Section for Child One'), { target: { value: 'Open' } })
    expect(within(root).getByRole('button', { name: 'Register Child One, pay $30' })).toBeTruthy()
    fireEvent.click(box(/Child One/))
    fireEvent.click(box(/Parent One/))
    fireEvent.click(box(/Child Two/))
    for (const name of ['Parent One (me)', 'Child Two']) fireEvent.change(within(root).getByLabelText(`Section for ${name}`), { target: { value: 'Open' } })
    expect(within(root).getByRole('button', { name: 'Register 2, pay $60' })).toBeTruthy()
    expect(api.createRegistration).not.toHaveBeenCalled()
  })
})
