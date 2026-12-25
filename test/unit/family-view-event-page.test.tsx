// @vitest-environment jsdom
//
// The event page while a parent has switched to a child's page (decision
// 104). The family panel opens with that child chosen and the parent not
// chosen, names the one player on its button, and enters through the family
// path (POST /api/registrations/batch); the single Register form, which
// always enters the person signed in, is not drawn, so the single path
// (createRegistration) is never called for a child. The parent's own entry is
// shown in words under the parent's name, with no Pay, byes or Withdraw. With
// the switch off, or with no view, the page is as before. The clock is pinned
// before the event. Every name here is made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { ApiMember, ApiTournamentDetail } from '@/lib/api'

const flags = vi.hoisted(() => ({ familyView: true, newEventPage: false }))
// The one "Who is playing?" list is held off: this file reads the form and the family panel as they are without it
// (member-features-together.test.tsx reads a switched view with the list on).
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'familyView' ? flags.familyView : key === 'newEventPage' ? flags.newEventPage : key === 'whoIsPlaying' || key === 'payAfterEntry' ? false : Reflect.get(target, key)),
    }),
  }
})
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
  id: 'm1', email: 'player-one@example.org', full_name: 'Player One', uscf_id: '11110000', uscf_rating: 1500, uscf_rating_updated_at: null,
  membership_status: 'active', membership_expiry: null, role: 'member', club_id: null, created_at: '2026-01-01', guardian_id: null,
} as unknown as ApiMember

const child = (id: string, name: string, over: Record<string, unknown> = {}) => ({
  id, full_name: name, uscf_id: '22220000', uscf_rating: 900, membership_status: 'none', membership_expiry: null, membership_type: null,
  created_at: '2026-01-01', registration: null, ...over,
})

function event(rated = false, over: Record<string, unknown> = {}): ApiTournamentDetail {
  return {
    id: 't1', name: 'Sample Winter Open', location: 'Example City, LA', venue: 'Example Hall', date: '2026-12-12', end_date: null,
    entry_fee: 30, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0,
    sections: [{ id: 'sec-1', name: 'Open', entryFee: 30, ratingMax: null, ratingMin: null, gradeMin: null, gradeMax: null, rulesSet: true, cap: null, fees: { early: 30, regular: 30, late: 30 } }],
    rounds: 4, max_players: null, status: 'upcoming', description: 'A made-up event.', registration_deadline: null, club_id: null, created_by: null,
    created_at: '2026-08-01 12:00:00', registration_status: 'open', registration_opens_at: null, is_rated: rated ? 1 : 0, is_visible: 1, round_schedule: [],
    registration_closes_at: null, custom_details: [], time_control: null, registration_url: null, eligibility: null, organizer: null,
    pairing_system: 'uscf', accelerated: 0, keep_apart: 'family', report_settings: null, is_state_championship: 0, requires_lca_membership: 0,
    club_name: null, club_color: null, waitlist_count: 0, ...over,
  } as unknown as ApiTournamentDetail
}
const OWN_ENTRY = {
  id: 'r-own', tournament_id: 't1', member_id: 'm1', section: 'Open', payment_status: 'pending', bye_rounds: [], registered_at: '2026-11-01 15:00:00',
  withdrawn_at: null, waitlisted_at: null,
}

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  })) as unknown as typeof window.matchMedia
  Element.prototype.scrollIntoView = () => {}
})
beforeEach(() => {
  flags.familyView = true
  sessionStorage.clear()
  // Wednesday, December 2, 2026, 12:00 PM Central: before the event, registration open.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-02T18:00:00Z'))
  for (const fn of Object.values(api)) fn.mockReset()
  api.getTournamentReminderStatus.mockResolvedValue({ opted_in: false })
  api.getMyChildren.mockResolvedValue([child('c1', 'Child One'), child('c2', 'Child Two')])
  api.createBatchRegistration.mockResolvedValue({ registrations: [], total: 30, paymentUrl: null, message: 'Registered.' })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

/**
 * The panel reloads the page 1200 ms after a free entry. That timer is held back, so nothing runs after the test: left
 * to run, it can fire once the file has ended and the page is gone, as on a slow run. Returns the spy, to read.
 */
function holdReload() {
  const realSetTimeout = window.setTimeout
  const timers = vi.spyOn(window, 'setTimeout').mockImplementation(((fn: TimerHandler, ms?: number, ...rest: unknown[]) =>
    (ms === 1200 ? 0 : realSetTimeout(fn, ms, ...rest))) as typeof window.setTimeout)
  onTestFinished(() => timers.mockRestore())
  return timers
}

function viewChild(childId = 'c1', childName = 'Child One') {
  sessionStorage.setItem(FAMILY_VIEW_KEY, JSON.stringify({ parentId: 'm1', childId, childName }))
}

async function draw(opts: { rated?: boolean; own?: typeof OWN_ENTRY | null; event?: Record<string, unknown> } = {}) {
  api.getTournament.mockResolvedValue({ tournament: event(opts.rated, opts.event), roster: [], pairings: [], myRegistration: opts.own ?? null })
  const value = { user: { id: 'm1' }, member: PARENT, session: null, role: 'member', loading: false, impersonating: null } as unknown as AuthContextValue
  const view = render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={['/tournaments/t1']}>
        <Routes><Route path="/tournaments/:id" element={<TournamentDetailPage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await screen.findByRole('heading', { name: 'Sections' })
  return view
}

const box = (name: string) => screen.getByRole('checkbox', { name }) as HTMLInputElement

describe('the event page while a parent has switched to a child', () => {
  it('opens the family panel with the child chosen and the parent not, and draws no single Register form', async () => {
    viewChild()
    await draw()
    await waitFor(() => expect(box('Child One').checked).toBe(true))
    expect(box('Player One (me)').checked).toBe(false)
    expect(box('Child Two').checked).toBe(false)
    expect(screen.queryByRole('button', { name: 'Register now' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Join the waitlist' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Register Child One, pay $30' })).toBeTruthy()
  })

  it('enters the child through the family path and never calls the single entry path', async () => {
    viewChild()
    const timers = holdReload()
    await draw()
    await waitFor(() => expect(box('Child One').checked).toBe(true))
    fireEvent.click(screen.getByRole('button', { name: 'Register Child One, pay $30' }))
    await waitFor(() => expect(api.createBatchRegistration).toHaveBeenCalledTimes(1))
    expect(api.createBatchRegistration.mock.calls[0][0]).toBe('t1')
    expect(api.createBatchRegistration.mock.calls[0][1]).toEqual([{ memberId: 'c1', section: 'Open', byeRounds: [], gradeRange: null }])
    expect(api.createRegistration).not.toHaveBeenCalled()
    await waitFor(() => expect(timers).toHaveBeenCalledWith(expect.any(Function), 1200))
  })

  it('lets the parent untick the child and tick themselves, naming whoever is picked on the button', async () => {
    viewChild()
    await draw()
    await waitFor(() => expect(box('Child One').checked).toBe(true))
    fireEvent.click(box('Child One'))
    expect(box('Child One').checked).toBe(false)
    fireEvent.click(box('Player One (me)'))
    expect(screen.getByRole('button', { name: 'Register Player One, pay $30' })).toBeTruthy()
    fireEvent.click(box('Child Two'))
    expect(screen.getByRole('button', { name: 'Register 2 · pay $60' })).toBeTruthy()
  })

  it('chooses no one when the child is already entered', async () => {
    viewChild()
    api.getMyChildren.mockResolvedValue([child('c1', 'Child One', { registration: { id: 'r-c1', section: 'Open', payment_status: 'paid', withdrawn_at: null, waitlisted_at: null } }), child('c2', 'Child Two')])
    await draw()
    await screen.findByRole('checkbox', { name: 'Child Two' })
    expect(screen.queryByRole('checkbox', { name: 'Child One' })).toBeNull()
    expect(box('Child Two').checked).toBe(false)
    expect(box('Player One (me)').checked).toBe(false)
  })

  it('shows the parent\'s own entry in words under the parent\'s name, with no Pay, byes or Withdraw', async () => {
    viewChild()
    await draw({ own: OWN_ENTRY })
    await screen.findByRole('checkbox', { name: 'Child One' })
    expect(screen.queryByRole('button', { name: 'Complete payment' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Withdraw from this tournament/ })).toBeNull()
    expect(screen.queryByText('Bye rounds')).toBeNull()
    const named = screen.getAllByRole('heading', { name: 'Player One' })
    expect(named.length).toBeGreaterThanOrEqual(1)
    expect(named.some((h) => h.parentElement?.textContent?.includes('Registered · Open · payment pending'))).toBe(true)
    expect(screen.queryByRole('heading', { name: 'Your registration' })).toBeNull()
  })

  it('says a paid or a refunded own entry as it is, never as payment pending', async () => {
    for (const [payment_status, words] of [['paid', 'Registered · Open · paid'], ['refunded', 'Registered · Open · refunded']] as const) {
      viewChild()
      const view = await draw({ own: { ...OWN_ENTRY, payment_status } })
      await screen.findByRole('checkbox', { name: 'Child One' })
      const named = screen.getAllByRole('heading', { name: 'Player One' })
      expect(named.some((h) => h.parentElement?.textContent?.includes(words)), payment_status).toBe(true)
      view.unmount()
    }
  })

  it('points "Add it on your profile" at the child\'s page for a rated event when that child is the only one missing an ID, and at the Family part of My LCA otherwise', async () => {
    viewChild()
    api.getMyChildren.mockResolvedValue([child('c1', 'Child One', { uscf_id: null, uscf_rating: null }), child('c2', 'Child Two', { uscf_id: null, uscf_rating: null })])
    await draw({ rated: true })
    await waitFor(() => expect(box('Child One').checked).toBe(true))
    const link = () => screen.getByRole('link', { name: 'Add it on your profile' }).getAttribute('href')
    expect(link()).toBe('/family/c1')
    // Another child missing an ID as well: the Family part of My LCA, where each child's ID is.
    fireEvent.click(box('Child Two'))
    expect(link()).toBe('/dashboard?tab=family')
    // Only the other child missing one.
    fireEvent.click(box('Child One'))
    expect(link()).toBe('/dashboard?tab=family')
  })

  it('points "Add it on your profile" at the profile in My LCA when the parent is the one missing an ID', async () => {
    viewChild()
    const parent = { ...PARENT, uscf_id: null } as unknown as ApiMember
    api.getTournament.mockResolvedValue({ tournament: event(true), roster: [], pairings: [], myRegistration: null })
    const value = { user: { id: 'm1' }, member: parent, session: null, role: 'member', loading: false, impersonating: null } as unknown as AuthContextValue
    render(
      <AuthContext.Provider value={value}>
        <MemoryRouter initialEntries={['/tournaments/t1']}>
          <Routes><Route path="/tournaments/:id" element={<TournamentDetailPage />} /></Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )
    await waitFor(() => expect(box('Child One').checked).toBe(true))
    fireEvent.click(box('Child One'))
    fireEvent.click(box('Player One (me)'))
    // The parent's own ID is on the profile of My LCA.
    expect(screen.getByRole('link', { name: 'Add it on your profile' }).getAttribute('href')).toBe('/dashboard?tab=profile')
  })

  it('does not pick the child again after a free entry went through', async () => {
    viewChild()
    const timers = holdReload()
    api.getTournament.mockResolvedValue({ tournament: event(), roster: [], pairings: [], myRegistration: null })
    await draw({ event: { entry_fee: 0, sections: [{ id: 'sec-1', name: 'Open', entryFee: 0, ratingMax: null, ratingMin: null, gradeMin: null, gradeMax: null, rulesSet: true, cap: null, fees: { early: 0, regular: 0, late: 0 } }] } })
    await waitFor(() => expect(box('Child One').checked).toBe(true))
    fireEvent.click(screen.getByRole('button', { name: 'Register Child One' }))
    await screen.findByText('Registered.')
    expect(api.createBatchRegistration).toHaveBeenCalledTimes(1)
    expect(box('Child One').checked).toBe(false)
    expect(screen.getByRole('button', { name: 'Choose who is playing' })).toBeTruthy()
    expect(timers).toHaveBeenCalledWith(expect.any(Function), 1200)
  })

  it('offers no "Notify me when it opens", the parent\'s own reminder', async () => {
    viewChild()
    await draw({ event: { registration_status: 'not_open', registration_opens_at: '2026-12-20 18:00:00' } })
    expect(screen.queryByRole('button', { name: /Notify me when it opens/ })).toBeNull()
    cleanup()
    sessionStorage.clear()
    await draw({ event: { registration_status: 'not_open', registration_opens_at: '2026-12-20 18:00:00' } })
    expect(await screen.findByRole('button', { name: /Notify me when it opens/ })).toBeTruthy()
  })

  it('says in words when the players on the account could not be loaded', async () => {
    viewChild()
    api.getMyChildren.mockRejectedValue(new Error('offline'))
    await draw()
    expect((await screen.findByRole('alert')).textContent).toBe('The players on your account could not be loaded. Reload the page to try again.')
  })
})

describe('the event page with no switched view, or with the switch off', () => {
  it('with the switch on and no view, a list that fails to load stays silent, as before', async () => {
    api.getMyChildren.mockRejectedValue(new Error('offline'))
    await draw()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText('Register your family')).toBeNull()
  })

  it('with the switch on and no view: the single Register form and the parent\'s own controls as before, and nobody chosen', async () => {
    await draw({ own: OWN_ENTRY })
    await screen.findByRole('checkbox', { name: 'Child One' })
    expect(box('Child One').checked).toBe(false)
    expect(screen.getByRole('button', { name: 'Complete payment' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Withdraw from this tournament' })).toBeTruthy()
    expect(screen.getAllByRole('heading', { name: 'Your registration' }).length).toBe(2)
    cleanup()
    await draw()
    expect(screen.getByRole('button', { name: 'Register now' })).toBeTruthy()
  })

  it('with the switch off, a kept view changes nothing: Register now, nobody chosen, the count on the button, and a failed list silent', async () => {
    flags.familyView = false
    viewChild()
    await draw()
    await screen.findByRole('checkbox', { name: 'Child One' })
    expect(screen.getByRole('button', { name: 'Register now' })).toBeTruthy()
    expect(box('Child One').checked).toBe(false)
    fireEvent.click(box('Child One'))
    const family = screen.getByText('Register your family').closest('div')!.parentElement as HTMLElement
    expect(within(family).getByRole('button', { name: 'Register 1 · pay $30' })).toBeTruthy()
    cleanup()
    api.getMyChildren.mockRejectedValue(new Error('offline'))
    await draw()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText('Register your family')).toBeNull()
  })
})
