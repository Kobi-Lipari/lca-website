// @vitest-environment jsdom
//
// An event's page is public, so a person whose account was made ahead by
// Admin's "Add past members" and still carries the placeholder name could
// press Register or Notify me there (decision 103). With memberImport on,
// those buttons send such a person to "Finish your profile" first, with the
// event's page as the one to come back to, and nothing is sent. Taking a
// notice off is left alone. The server refuses such a person too; when its
// refusal comes back (a notice asked for while the member is still being
// read, or anything an admin logged in as the person presses), the page sends
// them to the step, or, for the admin, shows the refusal's words. Register
// and the family checkout cannot be pressed before the member is read. With the switch off, or with a real name, the buttons do
// what they did. The events list and the family checkout are drawn as their
// pages draw them. Every person and event here is made up.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { ApiMember, ApiTournamentDetail } from '@/lib/api'
import { PAST_MEMBER_NAME } from '@domain/members/pastMember'

// newTournaments is held off: the Notify me buttons read here are the older list's (the page keeps it behind that switch, on since its switch-on change).
const flags = vi.hoisted(() => ({ memberImport: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  // The one "Who is playing?" list and straight to payment are held off: this file reads the register form as it is without them
  // (who-is-playing.test.tsx, pay-after-entry.test.tsx and member-features-together.test.tsx read them on).
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'memberImport' ? flags.memberImport : key === 'newTournaments' || key === 'whoIsPlaying' || key === 'payAfterEntry' ? false : Reflect.get(target, key)),
    }),
  }
})
const api = vi.hoisted(() => ({
  getTournament: vi.fn(),
  getMyChildren: vi.fn(async () => []),
  getTournamentReminderStatus: vi.fn(),
  optInTournamentReminder: vi.fn(async () => ({ ok: true })),
  optOutTournamentReminder: vi.fn(async () => ({ ok: true })),
  createRegistration: vi.fn(),
  createBatchRegistration: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { AuthContext } = await import('@/contexts/auth-context')
const { TournamentDetailPage } = await import('@/pages/TournamentDetailPage')
const { TournamentsPage } = await import('@/pages/TournamentsPage')
const { ApiError } = await import('@/lib/http')
const { FINISH_PROFILE_FIRST } = await import('@domain/members/pastMember')

/** The server's refusal of an account with no name yet, as the shared request helper throws it. */
const refusal = () => new ApiError(FINISH_PROFILE_FIRST, 403)

const person = (fullName: string): ApiMember => ({
  id: 'fx-m-finish', email: 'player-one@example.org', full_name: fullName, uscf_id: null, uscf_rating: null, uscf_rating_updated_at: null,
  membership_status: 'expired', membership_expiry: null, role: 'member', club_id: null, created_at: '2026-01-01',
})
const PAST = person(PAST_MEMBER_NAME)
const NAMED = person('Player One')

/** Signed in as `who`; `loading` while the member is still being read (none in hand), `asAdmin` while an admin is logged in as them. */
function withAuth(who: ApiMember, ui: ReactNode, opts: { loading?: boolean; asAdmin?: boolean } = {}) {
  const value = {
    user: { id: who.id }, member: opts.loading ? null : who, memberLoading: !!opts.loading,
    impersonating: opts.asAdmin ? { id: who.id, full_name: who.full_name } : null, session: null, role: 'member', loading: false,
  } as unknown as AuthContextValue
  return <AuthContext.Provider value={value}>{ui}</AuthContext.Provider>
}

/** Where the router is, and the page it was handed to come back to. */
function Where() {
  const location = useLocation()
  return <output data-testid="where">{`${location.pathname} from ${(location.state as { from?: string } | null)?.from ?? '-'}`}</output>
}
const where = () => screen.getByTestId('where').textContent

function tournament(over: Partial<ApiTournamentDetail> = {}): ApiTournamentDetail {
  return {
    id: 'fx-t-finish', name: 'Sample Winter Open', location: 'Sample Hall', venue: null, date: '2026-12-19', end_date: null,
    entry_fee: 0, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0,
    sections: [{ id: 'sec-1', name: 'Open', entryFee: 0, ratingMax: null, ratingMin: null, gradeMin: null, gradeMax: null, rulesSet: true, cap: null, fees: { early: 0, regular: 0, late: 0 } }],
    rounds: 4, max_players: null, status: 'upcoming', description: null, registration_deadline: null, club_id: null, created_by: null, created_at: '2026-09-01 12:00:00',
    registration_status: 'open', registration_opens_at: null, is_rated: 0, is_visible: 1, round_schedule: [], registration_closes_at: null,
    custom_details: [], time_control: null, registration_url: null, eligibility: null, organizer: null, pairing_system: 'uscf',
    accelerated: 0, keep_apart: 'family', report_settings: null, is_state_championship: 0, requires_lca_membership: 0, club_name: null, club_color: null,
    waitlist_count: 0, ...over,
  } as unknown as ApiTournamentDetail
}

function showEvent(who: ApiMember, t: ApiTournamentDetail, opts: { loading?: boolean; asAdmin?: boolean } = {}) {
  api.getTournament.mockResolvedValue({ tournament: t, roster: [], pairings: [], myRegistration: null })
  render(withAuth(who, (
    <MemoryRouter initialEntries={['/tournaments/fx-t-finish?from=list']}>
      <Routes>
        <Route path="/tournaments/:id" element={<TournamentDetailPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>
  ), opts))
}

beforeEach(() => {
  flags.memberImport = true
  for (const fn of Object.values(api)) fn.mockClear()
  api.getTournamentReminderStatus.mockReset().mockResolvedValue({ opted_in: false })
  api.getMyChildren.mockReset().mockResolvedValue([])
  api.createRegistration.mockReset()
  api.createBatchRegistration.mockReset()
  api.optInTournamentReminder.mockReset().mockResolvedValue({ ok: true })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Register on an event\'s page', () => {
  it('sends an account with no name yet to Finish your profile, back to this event, and sends nothing', async () => {
    showEvent(PAST, tournament())
    fireEvent.click(await screen.findByRole('button', { name: 'Register now' }))
    await waitFor(() => expect(where()).toBe('/finish-profile from /tournaments/fx-t-finish?from=list'))
    expect(api.createRegistration).not.toHaveBeenCalled()
  })

  it('opens the confirmation as before for a person with a name', async () => {
    showEvent(NAMED, tournament())
    fireEvent.click(await screen.findByRole('button', { name: 'Register now' }))
    expect(await screen.findByRole('button', { name: 'Confirm' })).toBeTruthy()
    expect(screen.queryByTestId('where')).toBeNull()
  })

  it('opens the confirmation as before with the switch off', async () => {
    flags.memberImport = false
    showEvent(PAST, tournament())
    fireEvent.click(await screen.findByRole('button', { name: 'Register now' }))
    expect(await screen.findByRole('button', { name: 'Confirm' })).toBeTruthy()
  })

  it('shows the refusal\'s words, and sends nobody anywhere, while an admin is logged in as the person', async () => {
    api.createRegistration.mockRejectedValue(refusal())
    showEvent(PAST, tournament(), { asAdmin: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Register now' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
    expect((await screen.findAllByText(FINISH_PROFILE_FIRST)).length).toBeGreaterThan(0)
    expect(screen.queryByTestId('where')).toBeNull()
  })
})

describe('Notify me on an event\'s page', () => {
  it('sends an account with no name yet to Finish your profile, and asks for no notice', async () => {
    showEvent(PAST, tournament({ registration_status: 'draft' } as Partial<ApiTournamentDetail>))
    fireEvent.click(await screen.findByRole('button', { name: 'Notify me when it opens' }))
    await waitFor(() => expect(where()).toBe('/finish-profile from /tournaments/fx-t-finish?from=list'))
    expect(api.optInTournamentReminder).not.toHaveBeenCalled()
  })

  it('sends the person to the step when the server refuses the notice', async () => {
    api.optInTournamentReminder.mockRejectedValue(refusal())
    showEvent(PAST, tournament({ registration_status: 'draft' } as Partial<ApiTournamentDetail>), { loading: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Notify me when it opens' }))
    await waitFor(() => expect(where()).toBe('/finish-profile from /tournaments/fx-t-finish?from=list'))
  })

  it('says the refusal in an alert, rather than dropping it, while an admin is logged in as the person', async () => {
    api.optInTournamentReminder.mockRejectedValue(refusal())
    showEvent(PAST, tournament({ registration_status: 'draft' } as Partial<ApiTournamentDetail>), { asAdmin: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Notify me when it opens' }))
    expect((await screen.findByRole('alert')).textContent).toBe(FINISH_PROFILE_FIRST)
    expect(screen.queryByTestId('where')).toBeNull()
  })

  it('still lets such an account take a notice off', async () => {
    api.getTournamentReminderStatus.mockResolvedValue({ opted_in: true })
    showEvent(PAST, tournament({ registration_status: 'draft' } as Partial<ApiTournamentDetail>))
    const remove = await screen.findByRole('button', { name: 'Remove notification' })
    await act(async () => fireEvent.click(remove))
    expect(api.optOutTournamentReminder).toHaveBeenCalledWith('fx-t-finish')
    expect(screen.queryByTestId('where')).toBeNull()
  })
})

describe('Notify me in the events list, on the real page', () => {
  /** One LCA event whose registration is not open yet, as the events feed answers it. */
  const FEED = [{
    id: 'fx-t-finish', name: 'Sample Winter Open', start_date: '2027-01-16', end_date: null, organizer: null, city: 'Baton Rouge', state: 'LA',
    venue: null, rating_system: null, eligibility: null, contact: null, link: null, is_lca: 1, source: 'lca', registration_status: 'draft',
    status: 'upcoming', club_id: null, sections: [],
  }]

  async function showList(who: ApiMember, opts: { asAdmin?: boolean } = {}) {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ tournaments: FEED }), { headers: { 'Content-Type': 'application/json' } })))
    render(withAuth(who, (
      <MemoryRouter initialEntries={['/tournaments']}>
        <Routes>
          <Route path="/tournaments" element={<TournamentsPage />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    ), opts))
    const button = (await screen.findByRole('button', { name: 'Notify me when it opens' }, { timeout: 3000 })) as HTMLButtonElement
    await waitFor(() => expect(button.disabled).toBe(false))
    return button
  }

  it('sends an account with no name yet to Finish your profile, back to the list, and asks for no notice', async () => {
    fireEvent.click(await showList(PAST))
    await waitFor(() => expect(where()).toBe('/finish-profile from /tournaments'))
    expect(api.optInTournamentReminder).not.toHaveBeenCalled()
  })

  it('asks for the notice as before for a person with a name, and with the switch off', async () => {
    const named = await showList(NAMED)
    await act(async () => fireEvent.click(named))
    expect(api.optInTournamentReminder).toHaveBeenCalledTimes(1)
    cleanup()
    flags.memberImport = false
    const off = await showList(PAST)
    await act(async () => fireEvent.click(off))
    expect(api.optInTournamentReminder).toHaveBeenCalledTimes(2)
  })

  it('says the server\'s refusal in an alert while an admin is logged in as the person', async () => {
    api.optInTournamentReminder.mockRejectedValue(refusal())
    const asAdmin = await showList(PAST, { asAdmin: true })
    await act(async () => fireEvent.click(asAdmin))
    expect((await screen.findByRole('alert')).textContent).toBe(FINISH_PROFILE_FIRST)
    expect(screen.queryByTestId('where')).toBeNull()
  })
})

describe('the family checkout on an event\'s page', () => {
  const CHILD = {
    id: 'fx-k-finish', full_name: 'Player Kid', uscf_id: null, uscf_rating: null, membership_status: 'active', membership_expiry: null,
    membership_type: 'family', created_at: '2026-01-01', registration: null,
  }

  async function pickChildAndRegister(who: ApiMember, opts: { asAdmin?: boolean } = {}) {
    api.getMyChildren.mockResolvedValue([CHILD])
    showEvent(who, tournament(), opts)
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Player Kid' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Register Player Kid' }))
  }

  it('sends a parent with no name yet to Finish your profile, back to this event, and sends nothing', async () => {
    await pickChildAndRegister(PAST)
    await waitFor(() => expect(where()).toBe('/finish-profile from /tournaments/fx-t-finish?from=list'))
    expect(api.createBatchRegistration).not.toHaveBeenCalled()
  })

  it('sends the entry as before for a parent with a name', async () => {
    api.createBatchRegistration.mockResolvedValue({ registrations: [], total: 0, paymentUrl: null, message: 'Player Kid is registered.' })
    await pickChildAndRegister(NAMED)
    await waitFor(() => expect(api.createBatchRegistration).toHaveBeenCalledTimes(1))
    expect(await screen.findByText('Player Kid is registered.')).toBeTruthy()
  })

  it('shows the server\'s refusal in its words while an admin is logged in as the parent', async () => {
    api.createBatchRegistration.mockRejectedValue(refusal())
    await pickChildAndRegister(PAST, { asAdmin: true })
    expect((await screen.findAllByText(FINISH_PROFILE_FIRST)).length).toBeGreaterThan(0)
    expect(screen.queryByTestId('where')).toBeNull()
  })
})
