// @vitest-environment jsdom
//
// One "Who is playing?" list on the event page (switch whoIsPlaying): for a
// signed-in person with children on their account, the register card draws
// one list (the person and each child) with one gold button, in place of the
// single Register form and the "Register your family" panel under it. The
// clock is pinned before the event. Every person and event is made up, and no
// request leaves the test.
//
// - The switch is declared off.
// - On, a parent sees one list, one gold button and no single form; the one
//   press enters everyone ticked through the family path (POST
//   /api/registrations/batch), once, and goes to the one payment page. The
//   single path (createRegistration) is never called.
// - Each person ticked gets a section and its price; the total and the
//   button name what the press will charge.
// - Nothing ticked: the button is off and says to choose.
// - A rated event refuses a player with no US Chess ID before any call.
// - A section's rating rule stops the press, with the reason in words.
// - The server's refusal is shown in words, and nothing is left half done.
// - Someone already entered is listed with where the entry stands, and is
//   not offered again; the parent's own entry keeps its own block.
// - A person with no children, a full event, a signed-out visitor, a failed
//   read of the children, and the switch off: the form as it always was.
// - While the children are being read the card says so, and does not draw
//   the form first.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { ApiMember, ApiMyRegistration, ApiTournamentDetail } from '@/lib/api'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'whoIsPlaying' ? flags.on : key === 'householdCheckout' || key === 'changeSection' ? false : Reflect.get(target, key)),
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
const { WHO_IS_PLAYING_HINT } = await import('@/areas/households/components/FamilyRegistrationPanel')
const { DECLARED_SWITCHES } = await vi.importActual<typeof import('@/lib/features')>('@/lib/features')

const PARENT = {
  id: 'm1', email: 'parent-one@example.org', full_name: 'Parent One', uscf_id: '11110000', uscf_rating: 1500, uscf_rating_updated_at: null,
  membership_status: 'active', membership_expiry: null, role: 'member', club_id: null, created_at: '2026-01-01', guardian_id: null,
} as unknown as ApiMember

const child = (id: string, name: string, over: Record<string, unknown> = {}) => ({
  id, full_name: name, uscf_id: '22220000', uscf_rating: 900, membership_status: 'none', membership_expiry: null, membership_type: null,
  created_at: '2026-01-01', registration: null, ...over,
})

const section = (id: string, name: string, fee: number, over: Record<string, unknown> = {}) => ({
  id, name, entryFee: fee, ratingMax: null, ratingMin: null, gradeMin: null, gradeMax: null, rulesSet: true, cap: null, fees: { early: fee, regular: fee, late: fee }, ...over,
})

function event(over: Record<string, unknown> = {}): ApiTournamentDetail {
  return {
    id: 't1', name: 'Sample Winter Open', location: 'Example City, LA', venue: 'Example Hall', date: '2026-12-12', end_date: null,
    entry_fee: 30, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0,
    sections: [section('sec-1', 'Open', 30), section('sec-2', 'Under 1000', 20, { ratingMax: 999 }), section('sec-3', 'Beginners', 0)],
    rounds: 4, max_players: null, status: 'upcoming', description: 'A made-up event.', registration_deadline: null, club_id: null, created_by: null,
    created_at: '2026-08-01 12:00:00', registration_status: 'open', registration_opens_at: null, is_rated: 0, is_visible: 1, round_schedule: [],
    registration_closes_at: null, custom_details: [], time_control: null, registration_url: null, eligibility: null, organizer: null,
    pairing_system: 'uscf', accelerated: 0, keep_apart: 'family', report_settings: null, is_state_championship: 0, requires_lca_membership: 0,
    club_name: null, club_color: null, waitlist_count: 0, ...over,
  } as unknown as ApiTournamentDetail
}

const PAY_PAGE = 'https://pay.example.org/family-1'
const assign = vi.fn()
const realLocation = window.location

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  })) as unknown as typeof window.matchMedia
  Element.prototype.scrollIntoView = () => {}
})
beforeEach(() => {
  flags.on = true
  sessionStorage.clear()
  Object.defineProperty(window, 'location', { configurable: true, value: { ...realLocation, assign, reload: vi.fn(), search: '', pathname: '/tournaments/t1' } })
  // Wednesday, December 2, 2026, noon Central: before the event, registration open.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-02T18:00:00Z'))
  for (const fn of Object.values(api)) fn.mockReset()
  api.getTournamentReminderStatus.mockResolvedValue({ opted_in: false })
  api.getMyChildren.mockResolvedValue([child('c1', 'Child One'), child('c2', 'Child Two')])
  api.createBatchRegistration.mockResolvedValue({ registrations: [], total: 50, paymentUrl: PAY_PAGE, message: 'Registered.' })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  assign.mockReset()
  Object.defineProperty(window, 'location', { configurable: true, value: realLocation })
})

interface Draw { over?: Record<string, unknown>; who?: ApiMember | null; mine?: ApiMyRegistration | null; players?: number; query?: string }
async function draw({ over = {}, who = PARENT, mine = null, players = 0, query = '' }: Draw = {}) {
  const roster = Array.from({ length: players }, (_, i) => ({ member_id: `p${i}`, section: 'Open', withdrawn_at: null, full_name: `Player ${i + 1}`, uscf_id: null, uscf_rating: null }))
  api.getTournament.mockResolvedValue({ tournament: event(over), roster, pairings: [], myRegistration: mine })
  const value = { user: who ? { id: who.id } : null, member: who, session: null, role: 'member', loading: false } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={[`/tournaments/t1${query}`]}>
        <Routes><Route path="/tournaments/:id" element={<TournamentDetailPage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await screen.findByRole('heading', { level: 1, name: 'Sample Winter Open' })
}

const list = () => document.querySelector<HTMLElement>('[data-slot="who-is-playing"]')
const theList = async () => {
  await waitFor(() => expect(list()).not.toBeNull())
  return list()!
}
/** Ticks a player and chooses the first section for them: none is chosen for anyone. */
const tick = (root: HTMLElement, name: string) => {
  fireEvent.click(within(root).getByRole('checkbox', { name }))
  const section = within(root).queryByLabelText(`Section for ${name}`) as HTMLSelectElement | null
  if (section && !section.value) fireEvent.change(section, { target: { value: 'Open' } })
}
/** Every gold button on the page: the commit buttons a visitor could press. */
const goldButtons = () => Array.from(document.querySelectorAll('button')).filter((b) => /bg-lca-gold|bg-brand-gold/.test(b.className) && !b.closest('[hidden]'))

describe('the switch', () => {
  it('is declared on', () => {
    expect(DECLARED_SWITCHES.whoIsPlaying).toBe(true)
  })
})

describe('a parent, with the switch on', () => {
  it('sees one list of everyone on the account, in place of the form and the family panel', async () => {
    await draw()
    const root = await theList()
    expect(within(root).getByRole('heading', { level: 3, name: 'Who is playing?' })).toBeTruthy()
    expect(root.textContent).toContain(WHO_IS_PLAYING_HINT)
    expect(within(root).getAllByRole('checkbox').map((box) => box.closest('label')!.textContent)).toEqual(['Parent One (me)', 'Child One', 'Child Two'])
    // No single form, and no second panel.
    expect(screen.queryByRole('button', { name: 'Register now' })).toBeNull()
    expect(screen.queryByLabelText('Section')).toBeNull()
    expect(screen.queryByText('Register your family')).toBeNull()
    expect(screen.queryByText('One checkout for everyone you select.')).toBeNull()
    // One gold button, off until someone is ticked.
    expect(goldButtons()).toHaveLength(1)
    const button = within(root).getByRole('button', { name: 'Choose who is playing' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    expect(api.getMyChildren).toHaveBeenCalledTimes(1)
  })

  it('enters everyone ticked with the one press, once, by the family path, and goes to the one payment page', async () => {
    await draw()
    const root = await theList()
    tick(root, 'Parent One (me)')
    tick(root, 'Child Two')
    fireEvent.change(within(root).getByLabelText('Section for Child Two'), { target: { value: 'Under 1000' } })
    expect(root.textContent).toContain('2 players')
    expect(root.textContent).toContain('Total $50')
    const button = within(root).getByRole('button', { name: 'Register 2, pay $50' })
    expect(button.className).toContain('min-h-11')
    fireEvent.click(button)
    await waitFor(() => expect(assign).toHaveBeenCalledWith(PAY_PAGE))
    expect(api.createBatchRegistration).toHaveBeenCalledTimes(1)
    expect(api.createBatchRegistration).toHaveBeenCalledWith('t1', [
      { memberId: undefined, section: 'Open', byeRounds: [], gradeRange: null },
      { memberId: 'c2', section: 'Under 1000', byeRounds: [], gradeRange: null },
    ])
    expect(api.createRegistration).not.toHaveBeenCalled()
    expect(assign).toHaveBeenCalledTimes(1)
  })

  it('names the one player and the amount when one is ticked, and says there is no fee for a free section', async () => {
    await draw()
    const root = await theList()
    tick(root, 'Child One')
    expect(within(root).getByRole('button', { name: 'Register Child One, pay $30' })).toBeTruthy()
    expect(root.textContent).toContain('1 player')
    fireEvent.change(within(root).getByLabelText('Section for Child One'), { target: { value: 'Beginners' } })
    expect(within(root).getByRole('button', { name: 'Register Child One' })).toBeTruthy()
    expect(root.textContent).toContain('No entry fee')
  })

  it('shows each ticked player\'s price beside their name, and takes it away when unticked', async () => {
    await draw()
    const root = await theList()
    const label = () => within(root).getByRole('checkbox', { name: /Child One/ }).closest('label')!
    expect(label().textContent).toBe('Child One')
    tick(root, 'Child One')
    expect(label().textContent).toBe('Child One$30')
    fireEvent.click(within(root).getByRole('checkbox', { name: /Child One/ }))
    expect(label().textContent).toBe('Child One')
    expect((within(root).getByRole('button', { name: 'Choose who is playing' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('keeps every box, section and bye 44 pixels tall by its classes', async () => {
    await draw()
    const root = await theList()
    tick(root, 'Child One')
    expect(within(root).getByRole('checkbox', { name: /Child One/ }).closest('label')!.className).toContain('min-h-11')
    expect(within(root).getByLabelText('Section for Child One').className).toContain('min-h-11')
    for (const bye of within(root).getAllByRole('button', { pressed: false })) expect(bye.className).toContain('min-h-11')
  })

  it('sends the byes each player asked for', async () => {
    await draw()
    const root = await theList()
    tick(root, 'Child One')
    fireEvent.click(within(root).getByRole('button', { name: '2', pressed: false }))
    fireEvent.click(within(root).getByRole('button', { name: 'Register Child One, pay $30' }))
    await waitFor(() => expect(api.createBatchRegistration).toHaveBeenCalledTimes(1))
    expect(api.createBatchRegistration).toHaveBeenCalledWith('t1', [{ memberId: 'c1', section: 'Open', byeRounds: [2], gradeRange: null }])
  })
})

describe('what stops the press', () => {
  it('a rated event and a player with no US Chess ID: the reason is said, the press is refused by the button, and nothing is sent', async () => {
    api.getMyChildren.mockResolvedValue([child('c1', 'Child One', { uscf_id: null })])
    await draw({ over: { is_rated: 1 } })
    const root = await theList()
    tick(root, 'Child One')
    expect(root.textContent).toContain('This is a rated event: Child One needs a US Chess ID.')
    const button = within(root).getByRole('button', { name: 'Register Child One, pay $30' }) as HTMLButtonElement
    fireEvent.click(button)
    const alert = await within(root).findByRole('alert')
    expect(alert.textContent).toContain('US Chess ID for Child One')
    await waitFor(() => expect(document.activeElement).toBe(alert))
    expect(api.createBatchRegistration).not.toHaveBeenCalled()
  })

  it('a section the player\'s rating does not fit: the reason is said and the button is off', async () => {
    await draw()
    const root = await theList()
    tick(root, 'Parent One (me)')
    fireEvent.change(within(root).getByLabelText('Section for Parent One (me)'), { target: { value: 'Under 1000' } })
    expect((within(root).getByRole('button', { name: /Register Parent One/ }) as HTMLButtonElement).disabled).toBe(true)
    expect(within(root).getByText(/rating/i)).toBeTruthy()
    // Another section clears it.
    fireEvent.change(within(root).getByLabelText('Section for Parent One (me)'), { target: { value: 'Open' } })
    expect((within(root).getByRole('button', { name: 'Register Parent One, pay $30' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('the server\'s refusal is said in its own words as an alert, the browser goes nowhere, and the choice is kept', async () => {
    api.createBatchRegistration.mockRejectedValueOnce(new Error('Only 1 spot left, fewer than the 2 players you selected. Nothing was charged.'))
    await draw()
    const root = await theList()
    tick(root, 'Child One')
    tick(root, 'Child Two')
    fireEvent.click(within(root).getByRole('button', { name: 'Register 2, pay $60' }))
    const alert = await within(root).findByRole('alert')
    expect(alert.textContent).toBe('Only 1 spot left, fewer than the 2 players you selected. Nothing was charged.')
    expect(assign).not.toHaveBeenCalled()
    expect((within(root).getByRole('checkbox', { name: /Child One/ }) as HTMLInputElement).checked).toBe(true)
    await waitFor(() => expect((within(root).getByRole('button', { name: 'Register 2, pay $60' }) as HTMLButtonElement).disabled).toBe(false))
  })

  it('a second press while the first is being sent sends nothing more', async () => {
    let finish: (value: unknown) => void = () => {}
    api.createBatchRegistration.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
    await draw()
    const root = await theList()
    tick(root, 'Child One')
    const button = within(root).getByRole('button', { name: 'Register Child One, pay $30' }) as HTMLButtonElement
    fireEvent.click(button)
    await waitFor(() => expect(button.textContent).toBe('Registering…'))
    expect(button.disabled).toBe(true)
    fireEvent.click(button)
    expect(api.createBatchRegistration).toHaveBeenCalledTimes(1)
    finish({ registrations: [], total: 30, paymentUrl: PAY_PAGE, message: 'Registered.' })
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1))
  })
})

describe('people already entered', () => {
  it('lists a child who is entered with where the entry stands, and does not offer them again', async () => {
    api.getMyChildren.mockResolvedValue([
      child('c1', 'Child One', { registration: { id: 'r1', section: 'Open', payment_status: 'pending', withdrawn_at: null, waitlisted_at: null } }),
      child('c2', 'Child Two'),
    ])
    await draw()
    const root = await theList()
    const entered = within(root).getByRole('list', { name: 'Already entered' })
    expect(entered.textContent).toBe('Child One · Open · payment pending')
    expect(within(root).getAllByRole('checkbox').map((box) => box.closest('label')!.textContent)).toEqual(['Parent One (me)', 'Child Two'])
    expect(within(root).getByRole('link', { name: 'go to My LCA' })).toBeTruthy()
  })

  it('keeps the parent\'s own entry in its own block, and lists only the children still to enter', async () => {
    const mine = { id: 'r-own', tournament_id: 't1', member_id: 'm1', section: 'Open', payment_status: 'paid', bye_rounds: [], registered_at: '2026-11-01 15:00:00', withdrawn_at: null, waitlisted_at: null } as unknown as ApiMyRegistration
    await draw({ mine })
    const root = await theList()
    expect(screen.getByText(/Registered · Open/)).toBeTruthy()
    expect(within(root).getAllByRole('checkbox').map((box) => box.closest('label')!.textContent)).toEqual(['Child One', 'Child Two'])
    expect(goldButtons()).toHaveLength(1)
  })

  it('says so when everyone is entered, with nothing left to press', async () => {
    const entry = { id: 'r1', section: 'Open', payment_status: 'paid', withdrawn_at: null, waitlisted_at: null }
    api.getMyChildren.mockResolvedValue([child('c1', 'Child One', { registration: entry }), child('c2', 'Child Two', { registration: { ...entry, id: 'r2' } })])
    const mine = { id: 'r-own', tournament_id: 't1', member_id: 'm1', section: 'Open', payment_status: 'paid', bye_rounds: [], registered_at: '2026-11-01 15:00:00', withdrawn_at: null, waitlisted_at: null } as unknown as ApiMyRegistration
    await draw({ mine })
    const root = await theList()
    expect(root.textContent).toContain('Everyone on your account is entered.')
    expect(within(root).queryAllByRole('checkbox')).toHaveLength(0)
    expect(goldButtons()).toHaveLength(0)
  })
})

describe('who keeps the form as it was', () => {
  const formIsThere = async () => {
    expect(await screen.findByRole('button', { name: /Register now|Join the waitlist/ })).toBeTruthy()
    expect(screen.getByLabelText('Section')).toBeTruthy()
    expect(list()).toBeNull()
  }

  it('a person with no children', async () => {
    api.getMyChildren.mockResolvedValue([])
    await draw()
    await formIsThere()
    expect(screen.queryByText('Register your family')).toBeNull()
  })

  it('a person whose children could not be read', async () => {
    api.getMyChildren.mockRejectedValue(new Error('down'))
    await draw()
    await formIsThere()
  })

  it('a signed-out visitor, for whom no children are read', async () => {
    await draw({ who: null })
    await formIsThere()
    expect(api.getMyChildren).not.toHaveBeenCalled()
  })

  it('a full event: the form is the way onto the waitlist, and the family panel is under it as before', async () => {
    await draw({ over: { max_players: 2 }, players: 2 })
    expect(await screen.findByRole('button', { name: 'Join the waitlist' })).toBeTruthy()
    expect(list()).toBeNull()
    expect(await screen.findByText('Register your family')).toBeTruthy()
  })

  it('everyone, with the switch off: the form, and the family panel under it for a parent', async () => {
    flags.on = false
    await draw()
    expect(await screen.findByText('Register your family')).toBeTruthy()
    await formIsThere()
    expect(screen.getByText('One checkout for everyone you select.')).toBeTruthy()
    expect(screen.queryByText('Who is playing?')).toBeNull()
    expect(screen.queryByText('Loading who can play…')).toBeNull()
  })
})

describe('while the children are being read', () => {
  it('says so in the form\'s place, and never draws the form first', async () => {
    let answer: (value: unknown) => void = () => {}
    api.getMyChildren.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    await draw()
    expect(screen.getByText('Loading who can play…').getAttribute('role')).toBe('status')
    expect(screen.queryByRole('button', { name: 'Register now' })).toBeNull()
    answer([child('c1', 'Child One')])
    await theList()
    expect(screen.queryByText('Loading who can play…')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Register now' })).toBeNull()
  })
})

describe('what was chosen before signing in', () => {
  const grades = [section('sec-1', 'Open', 30), section('sec-2', 'Elementary', 20, { gradeMin: 0, gradeMax: 5 })]
  const asked = '?section=Elementary&byes=2&grade=section'

  it('starts every child ticked with the section and byes, and only the first with the grade box', async () => {
    await draw({ over: { sections: grades }, query: asked })
    const root = await theList()
    expect(root.textContent).toContain('Before you signed in you chose the Elementary section and a bye in round 2.')
    fireEvent.click(within(root).getByRole('checkbox', { name: 'Child One' }))
    fireEvent.click(within(root).getByRole('checkbox', { name: 'Child Two' }))
    for (const name of ['Child One', 'Child Two']) {
      expect((within(root).getByLabelText(`Section for ${name}`) as HTMLSelectElement).value).toBe('Elementary')
    }
    expect(within(root).getAllByRole('button', { name: '2' }).map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'true'])
    const boxes = within(root).getAllByRole('checkbox', { name: /this school year/ }) as HTMLInputElement[]
    expect(boxes.map((b) => b.checked)).toEqual([true, false])
    // The button that is off says why.
    expect(root.textContent).toContain('Tick the grade box for Child Two to continue.')
    fireEvent.click(boxes[1])
    expect(root.textContent).not.toContain('Tick the grade box')
    fireEvent.click(within(root).getByRole('button', { name: 'Register 2, pay $40' }))
    await waitFor(() => expect(api.createBatchRegistration).toHaveBeenCalledTimes(1))
    expect(api.createBatchRegistration).toHaveBeenCalledWith('t1', [
      { memberId: 'c1', section: 'Elementary', byeRounds: [2], gradeRange: '0-5' },
      { memberId: 'c2', section: 'Elementary', byeRounds: [2], gradeRange: '0-5' },
    ])
  })

  it('names no total until every player has a section, and drops the refusal once one is chosen', async () => {
    await draw()
    const root = await theList()
    fireEvent.click(within(root).getByRole('checkbox', { name: 'Child One' }))
    expect(root.textContent).toContain('Choose a section to see the total')
    expect(root.textContent).not.toContain('No entry fee')
    fireEvent.click(within(root).getByRole('button', { name: 'Register Child One' }))
    expect(within(root).getByRole('alert').textContent).toBe('Choose a section for Child One.')
    fireEvent.change(within(root).getByLabelText('Section for Child One'), { target: { value: 'Open' } })
    expect(within(root).queryByRole('alert')).toBeNull()
    expect(root.textContent).toContain('Total $30')
  })
})
