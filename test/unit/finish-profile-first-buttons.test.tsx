// @vitest-environment jsdom
//
// An event's page is public, so a person whose account was made ahead by
// Admin's "Add past members" and still carries the placeholder name could
// press Register or Notify me there (decision 103). With memberImport on,
// those buttons send such a person to "Finish your profile" first, with the
// event's page as the one to come back to, and nothing is sent. Taking a
// notice off is left alone. With the switch off, or with a real name, the
// buttons do what they did. Every person and event here is made up.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { ApiMember, ApiTournamentDetail } from '@/lib/api'
import { PAST_MEMBER_NAME } from '@domain/members/pastMember'

const flags = vi.hoisted(() => ({ memberImport: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'memberImport' ? flags.memberImport : Reflect.get(target, key)),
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
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { AuthContext } = await import('@/contexts/auth-context')
const { TournamentDetailPage } = await import('@/pages/TournamentDetailPage')
const { RegistrationReminderButton } = await import('@/areas/registration/components/RegistrationReminderButton')
const { useFinishProfileFirst } = await import('@/components/auth/useFinishProfileFirst')

const person = (fullName: string): ApiMember => ({
  id: 'fx-m-finish', email: 'player-one@example.org', full_name: fullName, uscf_id: null, uscf_rating: null, uscf_rating_updated_at: null,
  membership_status: 'expired', membership_expiry: null, role: 'member', club_id: null, created_at: '2026-01-01',
})
const PAST = person(PAST_MEMBER_NAME)
const NAMED = person('Player One')

function withAuth(who: ApiMember, ui: ReactNode) {
  const value = { user: { id: who.id }, member: who, memberLoading: false, impersonating: null, session: null, role: 'member', loading: false } as unknown as AuthContextValue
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

function showEvent(who: ApiMember, t: ApiTournamentDetail) {
  api.getTournament.mockResolvedValue({ tournament: t, roster: [], pairings: [], myRegistration: null })
  render(withAuth(who, (
    <MemoryRouter initialEntries={['/tournaments/fx-t-finish?from=list']}>
      <Routes>
        <Route path="/tournaments/:id" element={<TournamentDetailPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>
  )))
}

beforeEach(() => {
  flags.memberImport = true
  for (const fn of Object.values(api)) fn.mockClear()
  api.getTournamentReminderStatus.mockReset().mockResolvedValue({ opted_in: false })
})
afterEach(cleanup)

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
})

describe('Notify me on an event\'s page', () => {
  it('sends an account with no name yet to Finish your profile, and asks for no notice', async () => {
    showEvent(PAST, tournament({ registration_status: 'draft' } as Partial<ApiTournamentDetail>))
    fireEvent.click(await screen.findByRole('button', { name: 'Notify me when it opens' }))
    await waitFor(() => expect(where()).toBe('/finish-profile from /tournaments/fx-t-finish?from=list'))
    expect(api.optInTournamentReminder).not.toHaveBeenCalled()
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

describe('Notify me in the events list', () => {
  /** The list's button with the check its pane hands down, as src/pages/TournamentsPage.tsx draws it. */
  function Pane() {
    const finishProfileFirst = useFinishProfileFirst()
    return <RegistrationReminderButton tournamentId="fx-t-finish" finishProfileFirst={finishProfileFirst} />
  }

  function showList(who: ApiMember) {
    render(withAuth(who, (
      <MemoryRouter initialEntries={['/tournaments']}>
        <Routes>
          <Route path="/tournaments" element={<Pane />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    )))
  }

  it('sends an account with no name yet to Finish your profile, back to the list', async () => {
    showList(PAST)
    const button = (await screen.findByRole('button', { name: 'Notify me when it opens' })) as HTMLButtonElement
    await waitFor(() => expect(button.disabled).toBe(false))
    fireEvent.click(button)
    await waitFor(() => expect(where()).toBe('/finish-profile from /tournaments'))
    expect(api.optInTournamentReminder).not.toHaveBeenCalled()
  })

  it('asks for the notice as before for a person with a name, and with the switch off', async () => {
    /** The button once the status is read and it is turned on. */
    const ready = async () => {
      const button = (await screen.findByRole('button', { name: 'Notify me when it opens' })) as HTMLButtonElement
      await waitFor(() => expect(button.disabled).toBe(false))
      return button
    }
    showList(NAMED)
    const named = await ready()
    await act(async () => fireEvent.click(named))
    expect(api.optInTournamentReminder).toHaveBeenCalledTimes(1)
    cleanup()
    flags.memberImport = false
    showList(PAST)
    const off = await ready()
    await act(async () => fireEvent.click(off))
    expect(api.optInTournamentReminder).toHaveBeenCalledTimes(2)
  })
})
