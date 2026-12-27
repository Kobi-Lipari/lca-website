// @vitest-environment jsdom
//
// Straight to payment after entering yourself (switch payAfterEntry): the
// rules and words in src/areas/registration/payAfterEntry.ts, and the event
// page's own flow with the switch on and off. Made-up people, events and
// addresses only; no call leaves the test.
//
// - The switch is declared off.
// - On, an entry with a fee sends the browser to the payment page in the same
//   tab, once, after the one call that makes the entry; the dialog stays open
//   and says so, with its buttons off.
// - The page goes on only to an https address: any other address, or none,
//   keeps the "Registration submitted" box.
// - A free section and the waitlist never go to a payment page.
// - A refusal from the server goes nowhere and shows its words.
// - A browser that has not left after ten seconds, or comes back with the
//   Back button, gets the box and its payment link.
// - Off, the page is as it was: "Confirm", then the box with its link.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDockBars, DockContext, type Dock } from '@/components/layout/dockParts'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { confirmButtonWords, OPENING_PAYMENT, PAY_AFTER_ENTRY_GIVE_UP_MS, paymentAfterEntry } from '@/areas/registration/payAfterEntry'
import type { ApiMember, ApiTournamentDetail } from '@/lib/api'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, newEventPage: true, eventRegister: true, get payAfterEntry() { return flags.on } } }
})
const api = vi.hoisted(() => ({
  getTournament: vi.fn(),
  createRegistration: vi.fn(),
  getMyChildren: vi.fn(async () => []),
  getTournamentReminderStatus: vi.fn(async () => ({ opted_in: false })),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { TournamentDetailPage } = await import('@/pages/TournamentDetailPage')
const { DECLARED_SWITCHES } = await vi.importActual<typeof import('@/lib/features')>('@/lib/features')

const PAY_PAGE = 'https://pay.example.org/session-1'
const assign = vi.fn()
const realLocation = window.location

beforeEach(() => {
  flags.on = true
  Element.prototype.scrollIntoView = vi.fn()
  // jsdom cannot leave the page: the place the browser is sent to is recorded instead.
  Object.defineProperty(window, 'location', { configurable: true, value: { ...realLocation, assign, href: realLocation.href, search: '', pathname: '/tournaments/t1' } })
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
  // Thursday, October 1, 2026, noon Central: registration is open.
  vi.setSystemTime(new Date('2026-10-01T17:00:00Z'))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.clearAllMocks()
  Object.defineProperty(window, 'location', { configurable: true, value: realLocation })
})

const section = (id: string, name: string, fee: number) => ({
  id, name, entryFee: fee, ratingMax: null, ratingMin: null, gradeMin: null, gradeMax: null, rulesSet: true, cap: null, fees: { early: null, regular: fee, late: null },
})

function event(over: Record<string, unknown> = {}): ApiTournamentDetail {
  return {
    id: 't1', name: 'Example Winter Open', location: 'Example City, LA', venue: 'Example Hall', date: '2026-10-24', end_date: null,
    entry_fee: 30, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0,
    sections: [section('s1', 'Open', 30), section('s2', 'Under 1200', 25), section('s3', 'Beginners', 0)],
    rounds: 4, max_players: 4, status: 'upcoming', description: 'A made-up event.', registration_deadline: null, club_id: null, created_by: null,
    created_at: '2026-08-01 12:00:00', registration_status: 'open', registration_opens_at: null, is_rated: 0, is_visible: 1, round_schedule: [],
    registration_closes_at: '2026-10-22', custom_details: [], time_control: 'G/60;d5', registration_url: null, eligibility: null, organizer: null,
    pairing_system: 'uscf', accelerated: 0, keep_apart: 'family', report_settings: null, is_state_championship: 0, requires_lca_membership: 1,
    club_name: null, club_color: null, waitlist_count: 0, ...over,
  } as unknown as ApiTournamentDetail
}
const entrant = (n: number) => ({ member_id: `p${n}`, section: 'Open', withdrawn_at: null, full_name: `Player ${n}`, uscf_id: null, uscf_rating: null })
const MEMBER = { id: 'm1', email: 'player@example.org', full_name: 'Player Three', uscf_id: '12345678', uscf_rating: 1100, membership_status: 'active', role: 'member' } as ApiMember

async function draw(players = 1) {
  api.getTournament.mockResolvedValue({ tournament: event(), roster: Array.from({ length: players }, (_, i) => entrant(i + 1)), pairings: [], myRegistration: null })
  const bars = createDockBars()
  const value = { user: { id: MEMBER.id }, member: MEMBER, session: null, role: 'member', loading: false } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={value}>
      <DockContext.Provider value={{ bars } as unknown as Dock}>
        <div data-testid="dock" ref={bars.placeRef('action')} />
        <MemoryRouter initialEntries={['/tournaments/t1']}>
          <Routes><Route path="/tournaments/:id" element={<TournamentDetailPage />} /></Routes>
        </MemoryRouter>
      </DockContext.Provider>
    </AuthContext.Provider>,
  )
  await screen.findByRole('heading', { level: 1, name: 'Example Winter Open' })
}

/** Picks a section, opens the dialog and answers it. */
async function openDialog(sectionName = 'Open') {
  // The form is drawn once the children on the account have been read (whoIsPlaying).
  fireEvent.change(await screen.findByLabelText('Section'), { target: { value: sectionName } })
  fireEvent.click(screen.getByRole('button', { name: /Register now|Join the waitlist/ }))
  return screen.findByRole('dialog')
}

describe('the switch', () => {
  it('is declared on', () => {
    expect(DECLARED_SWITCHES.payAfterEntry).toBe(true)
  })
})

describe('where the page goes after an entry', () => {
  it('goes to an https payment page only with the switch on', () => {
    expect(paymentAfterEntry({ paymentUrl: PAY_PAGE }, true)).toBe(PAY_PAGE)
    expect(paymentAfterEntry({ paymentUrl: PAY_PAGE }, false)).toBeNull()
  })

  it.each([
    ['no address (a free section, the waitlist)', null],
    ['an address left out', undefined],
    ['an empty address', ''],
    ['an http address', 'http://pay.example.org/session-1'],
    ['a script address', 'javascript:alert(1)'],
    ['a path on the site', '/tournaments/t1'],
    ['words that are no address', 'not an address'],
    ['a number', 42],
  ])('stays on the event page for %s', (_name, paymentUrl) => {
    expect(paymentAfterEntry({ paymentUrl }, true)).toBeNull()
  })
})

describe('the words on the dialog\'s button', () => {
  const base = { switchOn: true, waitlist: false, amount: 30, registering: false, leaving: false }
  it('names the step and the amount when money is due', () => {
    expect(confirmButtonWords(base)).toBe('Register and pay $30')
    expect(confirmButtonWords({ ...base, amount: 12.5 })).toBe('Register and pay $12.50')
  })
  it('says Register for a free section', () => {
    expect(confirmButtonWords({ ...base, amount: 0 })).toBe('Register')
  })
  it('keeps the waitlist\'s own words', () => {
    expect(confirmButtonWords({ ...base, waitlist: true })).toBe('Join waitlist')
  })
  it('says what is happening while the entry is sent and while the browser leaves', () => {
    expect(confirmButtonWords({ ...base, registering: true })).toBe('Submitting…')
    expect(confirmButtonWords({ ...base, registering: true, leaving: true })).toBe(OPENING_PAYMENT)
  })
  it('is as it always was with the switch off', () => {
    expect(confirmButtonWords({ ...base, switchOn: false })).toBe('Confirm')
    expect(confirmButtonWords({ ...base, switchOn: false, amount: 0 })).toBe('Confirm')
    expect(confirmButtonWords({ ...base, switchOn: false, waitlist: true })).toBe('Join waitlist')
    expect(confirmButtonWords({ ...base, switchOn: false, registering: true })).toBe('Submitting…')
  })
})

describe('the event page with the switch on', () => {
  it('names the amount on the button and says what comes next', async () => {
    await draw()
    const dialog = await openDialog('Under 1200')
    expect(within(dialog).getByRole('button', { name: 'Register and pay $25' })).toBeTruthy()
    expect(dialog.textContent).toContain("Next you pay by card on Stripe's secure page.")
    expect(within(dialog).queryByRole('button', { name: 'Confirm' })).toBeNull()
  })

  it('makes the entry once, then sends the browser to the payment page in the same tab', async () => {
    api.createRegistration.mockResolvedValue({ message: 'Registered. Complete payment to confirm your spot.', paymentUrl: PAY_PAGE, warnings: [] })
    await draw()
    const dialog = await openDialog('Under 1200')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Register and pay $25' }))
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1))
    expect(assign).toHaveBeenCalledWith(PAY_PAGE)
    expect(api.createRegistration).toHaveBeenCalledTimes(1)
    expect(api.createRegistration).toHaveBeenCalledWith('t1', 'Under 1200', [], { gradeRange: null, waitlist: false })
    // The dialog stays, says so, and offers nothing to press twice.
    const open = screen.getByRole('dialog')
    expect(within(open).getByRole('status').textContent).toBe("You're registered. Opening the payment page…")
    const button = within(open).getByRole('button', { name: OPENING_PAYMENT }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    expect((within(open).getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(button)
    expect(api.createRegistration).toHaveBeenCalledTimes(1)
    expect(assign).toHaveBeenCalledTimes(1)
  })

  it('closes the dialog and offers the payment in the box if the browser has not left after ten seconds', async () => {
    api.createRegistration.mockResolvedValue({ message: 'Registered. Complete payment to confirm your spot.', paymentUrl: PAY_PAGE, warnings: [] })
    await draw()
    fireEvent.click(within(await openDialog()).getByRole('button', { name: 'Register and pay $30' }))
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('dialog')).toBeTruthy()
    await act(async () => { vi.advanceTimersByTime(PAY_AFTER_ENTRY_GIVE_UP_MS + 1) })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByText('Registration submitted')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Complete payment (Stripe)' }).getAttribute('href')).toBe(PAY_PAGE)
  })

  it('closes the dialog and offers the payment in the box when the Back button brings the page back', async () => {
    api.createRegistration.mockResolvedValue({ message: 'Registered. Complete payment to confirm your spot.', paymentUrl: PAY_PAGE, warnings: [] })
    await draw()
    fireEvent.click(within(await openDialog()).getByRole('button', { name: 'Register and pay $30' }))
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1))
    const back = new Event('pageshow') as PageTransitionEvent
    Object.defineProperty(back, 'persisted', { value: true })
    await act(async () => { window.dispatchEvent(back) })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByRole('link', { name: 'Complete payment (Stripe)' }).getAttribute('href')).toBe(PAY_PAGE)
    // A page shown for the first time (not out of memory) changes nothing.
    expect(assign).toHaveBeenCalledTimes(1)
  })

  it('goes nowhere for a free section, and shows the box with no payment link', async () => {
    api.createRegistration.mockResolvedValue({ message: 'No entry fee for this section. You are all set.', paymentUrl: null, warnings: [] })
    await draw()
    const dialog = await openDialog('Beginners')
    expect(dialog.textContent).not.toContain('Next you pay by card')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Register' }))
    expect(await screen.findByText('Registration submitted')).toBeTruthy()
    expect(assign).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Complete payment (Stripe)' })).toBeNull()
  })

  it('goes nowhere for the waitlist', async () => {
    api.createRegistration.mockResolvedValue({ registration: { waitlisted: true }, message: 'The director will email you.', paymentUrl: null })
    await draw(4)
    const dialog = await openDialog()
    expect(dialog.textContent).not.toContain('Next you pay by card')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Join waitlist' }))
    expect(await screen.findByText('You\u2019re on the waitlist')).toBeTruthy()
    expect(assign).not.toHaveBeenCalled()
  })

  it('goes nowhere when the address is not an https address, and shows the box', async () => {
    api.createRegistration.mockResolvedValue({ message: 'Registered.', paymentUrl: 'http://pay.example.org/session-1', warnings: [] })
    await draw()
    fireEvent.click(within(await openDialog()).getByRole('button', { name: 'Register and pay $30' }))
    expect(await screen.findByText('Registration submitted')).toBeTruthy()
    expect(assign).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('goes nowhere when the server refuses the entry, shows its words and lets the person try again', async () => {
    api.createRegistration.mockRejectedValueOnce(new Error('Online payments are paused for now. Please try again later.'))
    await draw()
    fireEvent.click(within(await openDialog()).getByRole('button', { name: 'Register and pay $30' }))
    const alert = await within(screen.getByRole('dialog')).findByRole('alert')
    expect(alert.textContent).toBe('Online payments are paused for now. Please try again later.')
    expect(assign).not.toHaveBeenCalled()
    await waitFor(() => expect((within(screen.getByRole('dialog')).getByRole('button', { name: 'Register and pay $30' }) as HTMLButtonElement).disabled).toBe(false))
  })
})

describe('the event page with the switch off', () => {
  it('is as it was: Confirm, then the box with its payment link, and the browser stays', async () => {
    flags.on = false
    api.createRegistration.mockResolvedValue({ message: 'Registered.', paymentUrl: PAY_PAGE, warnings: [] })
    await draw()
    const dialog = await openDialog()
    expect(dialog.textContent).not.toContain('Next you pay by card')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }))
    expect(await screen.findByText('Registration submitted')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Complete payment (Stripe)' }).getAttribute('href')).toBe(PAY_PAGE)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(assign).not.toHaveBeenCalled()
  })
})
