// @vitest-environment jsdom
//
// "Change section" for an entry that is not paid yet (switch changeSection):
// the rules in src/areas/registration/changeSection.ts, the button and its
// form (ChangeSection), and where the event page offers it: on the person's
// own unpaid entry and on each unpaid entry of a child. Every person and
// event is made up, and no request leaves the test.
//
// - The button is offered only with the switch on, for an entry waiting for
//   payment that is not withdrawn or on the waitlist, while registration is
//   open, before the event starts, with another section to move to.
// - It opens a form in its place: the other sections, the section's rule,
//   and Save and Cancel, each 44 pixels tall. Cancel changes nothing.
// - Save sends the one change, once; the page then says where the entry is
//   and what the fee is now, in the server's words.
// - A grade section asks for its box: Save is off until it is ticked, and the
//   ticked range goes with the move.
// - A section the rating does not fit says why and keeps Save off.
// - The server's refusal is shown as an alert, and the entry stays as it was.
// - On the event page: a parent's child gets the button beside the entry,
//   named for the child; the person's own entry gets it too; a paid entry,
//   and everyone with the switch off, do not.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { ApiMember, ApiMyRegistration, ApiTournamentDetail } from '@/lib/api'
import { CHANGE_FAILED, movedWords, shouldOfferSectionChange } from '@/areas/registration/changeSection'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'changeSection' ? flags.on : key === 'householdCheckout' ? false : Reflect.get(target, key)),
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
const { ChangeSection } = await import('@/areas/registration/components/ChangeSection')
const { DECLARED_SWITCHES } = await vi.importActual<typeof import('@/lib/features')>('@/lib/features')

const PARENT = {
  id: 'm1', email: 'parent-one@example.org', full_name: 'Parent One', uscf_id: '11110000', uscf_rating: 1500, uscf_rating_updated_at: null,
  membership_status: 'active', membership_expiry: null, role: 'member', club_id: null, created_at: '2026-01-01', guardian_id: null,
} as unknown as ApiMember

const section = (id: string, name: string, fee: number, over: Record<string, unknown> = {}) => ({
  id, name, entryFee: fee, ratingMax: null, ratingMin: null, gradeMin: null, gradeMax: null, rulesSet: true, cap: null, fees: { early: fee, regular: fee, late: fee }, ...over,
})

function event(over: Record<string, unknown> = {}): ApiTournamentDetail {
  return {
    id: 't1', name: 'Sample Winter Open', location: 'Example City, LA', venue: 'Example Hall', date: '2026-12-12', end_date: null,
    entry_fee: 30, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0,
    sections: [section('sec-1', 'Open', 30), section('sec-2', 'Under 1000', 20, { ratingMax: 999 }), section('sec-3', 'K-5', 10, { gradeMin: 0, gradeMax: 5 })],
    rounds: 4, max_players: null, status: 'upcoming', description: 'A made-up event.', registration_deadline: null, club_id: null, created_by: null,
    created_at: '2026-08-01 12:00:00', registration_status: 'open', registration_opens_at: null, is_rated: 0, is_visible: 1, round_schedule: [],
    registration_closes_at: null, custom_details: [], time_control: null, registration_url: null, eligibility: null, organizer: null,
    pairing_system: 'uscf', accelerated: 0, keep_apart: 'family', report_settings: null, is_state_championship: 0, requires_lca_membership: 0,
    club_name: null, club_color: null, waitlist_count: 0, ...over,
  } as unknown as ApiTournamentDetail
}

const child = (id: string, name: string, registration: Record<string, unknown> | null, over: Record<string, unknown> = {}) => ({
  id, full_name: name, uscf_id: '22220000', uscf_rating: 900, membership_status: 'none', membership_expiry: null, membership_type: null,
  created_at: '2026-01-01', registration, ...over,
})
const entry = (over: Record<string, unknown> = {}) => ({ id: 'r-child', section: 'Open', payment_status: 'pending', withdrawn_at: null, waitlisted_at: null, ...over })
const saved = (sectionName: string, feeNote: string | null = null) => ({ registration: { id: 'r-child', section: sectionName }, feeNote })

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  })) as unknown as typeof window.matchMedia
  Element.prototype.scrollIntoView = () => {}
})
beforeEach(() => {
  flags.on = true
  sessionStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-02T18:00:00Z'))
  for (const fn of Object.values(api)) fn.mockReset()
  api.getTournamentReminderStatus.mockResolvedValue({ opted_in: false })
  api.getMyChildren.mockResolvedValue([])
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('the switch', () => {
  it('is declared off', () => {
    expect(DECLARED_SWITCHES.changeSection).toBe(false)
  })
})

describe('when the button is offered', () => {
  const tournament = event()
  const base = { switchOn: true, entry: entry(), tournament }
  it('for an unpaid entry while registration is open', () => {
    expect(shouldOfferSectionChange(base)).toBe(true)
  })
  it.each([
    ['the switch is off', { switchOn: false }],
    ['the entry is paid', { entry: entry({ payment_status: 'paid' }) }],
    ['the entry is marked refunded', { entry: entry({ payment_status: 'refunded' }) }],
    ['the entry is withdrawn', { entry: entry({ withdrawn_at: '2026-12-01 10:00:00' }) }],
    ['the entry is on the waitlist', { entry: entry({ waitlisted_at: '2026-12-01 10:00:00' }) }],
    ['registration is closed', { tournament: event({ registration_status: 'closed' }) }],
    ['registration has not opened', { tournament: event({ registration_status: 'draft' }) }],
    ['the event has started', { tournament: event({ status: 'active' }) }],
    ['the event is over', { tournament: event({ status: 'completed' }) }],
    ['the event has one section', { tournament: event({ sections: [section('sec-1', 'Open', 30)] }) }],
  ])('not when %s', (_name, over) => {
    expect(shouldOfferSectionChange({ ...base, ...over })).toBe(false)
  })
})

describe('the words after a move', () => {
  it('say where the entry is now, for the person or the child, then the fee', () => {
    expect(movedWords('K-5', 'Child One', 'The entry fee is now $10.')).toBe('Child One is now in K-5. The entry fee is now $10.')
    expect(movedWords('Under 1000', null, null)).toBe('You are now in Under 1000.')
  })
})

describe('the button and its form', () => {
  const onMoved = vi.fn()
  beforeEach(() => onMoved.mockReset())
  const draw = (over: { who?: string | null; rating?: number | null; current?: string } = {}) => render(
    <ChangeSection tournament={event()} registrationId="r-child" currentSection={over.current ?? 'Open'} who={over.who === undefined ? 'Child One' : over.who} rating={over.rating === undefined ? 900 : over.rating} onMoved={onMoved} />,
  )

  it('is one outline button named for the child, 44 pixels tall, and opens the form in its place', () => {
    draw()
    const button = screen.getByRole('button', { name: 'Change section for Child One' })
    expect(button.className).toContain('min-h-11')
    expect(button.className).not.toMatch(/bg-lca-gold/)
    fireEvent.click(button)
    expect(screen.queryByRole('button', { name: 'Change section for Child One' })).toBeNull()
    const select = screen.getByLabelText("New section for Child One's entry") as HTMLSelectElement
    // The other sections only: never the one the entry is in.
    expect(Array.from(select.options).map((o) => o.value)).toEqual(['Under 1000', 'K-5'])
    expect(select.className).toContain('min-h-11')
    for (const name of ['Save section', 'Cancel']) expect(screen.getByRole('button', { name }).className).toContain('min-h-11')
    expect(screen.getByText(/Now in Open\./)).toBeTruthy()
    expect(api.updateRegistration).not.toHaveBeenCalled()
  })

  it('says "your entry" for the person\'s own', () => {
    draw({ who: null })
    fireEvent.click(screen.getByRole('button', { name: 'Change section' }))
    expect(screen.getByLabelText('New section for your entry')).toBeTruthy()
  })

  it('Cancel closes the form and changes nothing', () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Change section for Child One' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('button', { name: 'Change section for Child One' })).toBeTruthy()
    expect(api.updateRegistration).not.toHaveBeenCalled()
    expect(onMoved).not.toHaveBeenCalled()
  })

  it('Save sends the one change, once, and says where the entry is and what the fee is now', async () => {
    api.updateRegistration.mockResolvedValue(saved('Under 1000', 'The entry fee is now $20.'))
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Change section for Child One' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save section' }))
    await waitFor(() => expect(onMoved).toHaveBeenCalledWith('Under 1000'))
    expect(api.updateRegistration).toHaveBeenCalledTimes(1)
    expect(api.updateRegistration).toHaveBeenCalledWith('r-child', { section: 'Under 1000' })
    expect(screen.getByRole('status').textContent).toBe('Child One is now in Under 1000. The entry fee is now $20.')
    expect(screen.getByRole('button', { name: 'Change section for Child One' })).toBeTruthy()
  })

  it('a second press while the first is being saved sends nothing more', async () => {
    let finish: (value: unknown) => void = () => {}
    api.updateRegistration.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Change section for Child One' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save section' }))
    const busy = await screen.findByRole('button', { name: 'Saving…' }) as HTMLButtonElement
    expect(busy.disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(busy)
    expect(api.updateRegistration).toHaveBeenCalledTimes(1)
    finish(saved('Under 1000'))
    await waitFor(() => expect(onMoved).toHaveBeenCalledTimes(1))
  })

  it('a grade section keeps Save off until its box is ticked, and sends the ticked range', async () => {
    api.updateRegistration.mockResolvedValue(saved('K-5', 'The entry fee is now $10.'))
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Change section for Child One' }))
    fireEvent.change(screen.getByLabelText("New section for Child One's entry"), { target: { value: 'K-5' } })
    const save = screen.getByRole('button', { name: 'Save section' }) as HTMLButtonElement
    expect(save.disabled).toBe(true)
    fireEvent.click(screen.getByRole('checkbox'))
    expect(save.disabled).toBe(false)
    fireEvent.click(save)
    await waitFor(() => expect(api.updateRegistration).toHaveBeenCalledWith('r-child', { section: 'K-5', gradeRange: '0-5' }))
  })

  it('changing the section again clears a ticked box, so one section\'s tick never goes with another', () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Change section for Child One' }))
    const select = screen.getByLabelText("New section for Child One's entry")
    fireEvent.change(select, { target: { value: 'K-5' } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.change(select, { target: { value: 'Under 1000' } })
    fireEvent.change(select, { target: { value: 'K-5' } })
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false)
    expect((screen.getByRole('button', { name: 'Save section' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('a section the rating does not fit says why and keeps Save off', () => {
    draw({ rating: 1500 })
    fireEvent.click(screen.getByRole('button', { name: 'Change section for Child One' }))
    // Under 1000 is the first other section.
    expect((screen.getByRole('button', { name: 'Save section' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/rating/i, { selector: 'p.text-warn-800' })).toBeTruthy()
  })

  it('shows the server\'s refusal as an alert, keeps the form, and tells no one the entry moved', async () => {
    api.updateRegistration.mockRejectedValueOnce(new Error('This player has already been paired and cannot change sections'))
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Change section for Child One' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save section' }))
    expect((await screen.findByRole('alert')).textContent).toBe('This player has already been paired and cannot change sections')
    expect(onMoved).not.toHaveBeenCalled()
    expect(screen.getByLabelText("New section for Child One's entry")).toBeTruthy()
    await waitFor(() => expect((screen.getByRole('button', { name: 'Save section' }) as HTMLButtonElement).disabled).toBe(false))
  })

  it('has words of its own when the failure has none', async () => {
    api.updateRegistration.mockRejectedValueOnce('down')
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Change section for Child One' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save section' }))
    expect((await screen.findByRole('alert')).textContent).toBe(CHANGE_FAILED)
  })

  it('draws nothing when there is no other section', () => {
    const { container } = render(<ChangeSection tournament={event({ sections: [section('sec-1', 'Open', 30)] })} registrationId="r-child" currentSection="Open" who={null} rating={null} onMoved={onMoved} />)
    expect(container.textContent).toBe('')
  })
})

describe('on the event page', () => {
  interface Draw { over?: Record<string, unknown>; mine?: ApiMyRegistration | null }
  async function drawPage({ over = {}, mine = null }: Draw = {}) {
    api.getTournament.mockResolvedValue({ tournament: event(over), roster: [], pairings: [], myRegistration: mine })
    const value = { user: { id: PARENT.id }, member: PARENT, session: null, role: 'member', loading: false } as unknown as AuthContextValue
    render(
      <AuthContext.Provider value={value}>
        <MemoryRouter initialEntries={['/tournaments/t1']}>
          <Routes><Route path="/tournaments/:id" element={<TournamentDetailPage />} /></Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )
    await screen.findByRole('heading', { level: 1, name: 'Sample Winter Open' })
  }
  const OWN = { id: 'r-own', tournament_id: 't1', member_id: 'm1', section: 'Open', payment_status: 'pending', bye_rounds: [], registered_at: '2026-11-01 15:00:00', withdrawn_at: null, waitlisted_at: null } as unknown as ApiMyRegistration

  it('a parent changes a child\'s unpaid entry beside it, and the line then names the new section', async () => {
    api.getMyChildren.mockResolvedValue([child('c1', 'Child One', entry()), child('c2', 'Child Two', entry({ id: 'r-paid', payment_status: 'paid' }))])
    api.updateRegistration.mockResolvedValue(saved('K-5', 'The entry fee is now $10.'))
    await drawPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Change section for Child One' }))
    // The paid child has no button.
    expect(screen.queryByRole('button', { name: 'Change section for Child Two' })).toBeNull()
    fireEvent.change(screen.getByLabelText("New section for Child One's entry"), { target: { value: 'K-5' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /Child One is/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Save section' }))
    await waitFor(() => expect(api.updateRegistration).toHaveBeenCalledWith('r-child', { section: 'K-5', gradeRange: '0-5' }))
    expect(await screen.findByText('Child One · K-5 · payment pending')).toBeTruthy()
    expect(screen.getByText('Child One is now in K-5. The entry fee is now $10.')).toBeTruthy()
  })

  it('the person changes their own unpaid entry, and the page names the new section', async () => {
    api.updateRegistration.mockResolvedValue({ registration: { id: 'r-own', section: 'K-5' }, feeNote: 'The entry fee is now $10.' })
    await drawPage({ mine: OWN })
    fireEvent.click(await screen.findByRole('button', { name: 'Change section' }))
    fireEvent.change(screen.getByLabelText('New section for your entry'), { target: { value: 'K-5' } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Save section' }))
    await waitFor(() => expect(api.updateRegistration).toHaveBeenCalledWith('r-own', { section: 'K-5', gradeRange: '0-5' }))
    expect(await screen.findByText(/Registered · K-5/)).toBeTruthy()
    expect(screen.getByText('You are now in K-5. The entry fee is now $10.')).toBeTruthy()
  })

  it('offers no button on a paid entry of the person\'s own', async () => {
    await drawPage({ mine: { ...OWN, payment_status: 'paid' } as ApiMyRegistration })
    await screen.findByText(/Registered · Open/)
    expect(screen.queryByRole('button', { name: 'Change section' })).toBeNull()
  })

  it('offers no button once registration has closed', async () => {
    await drawPage({ mine: OWN, over: { registration_status: 'closed' } })
    await screen.findByText(/Registered · Open/)
    expect(screen.queryByRole('button', { name: 'Change section' })).toBeNull()
  })

  it('offers no button to anyone with the switch off, and the family line is as it was', async () => {
    flags.on = false
    api.getMyChildren.mockResolvedValue([child('c1', 'Child One', entry())])
    await drawPage({ mine: OWN })
    expect(await screen.findByText('Child One · Open · payment pending')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Change section/ })).toBeNull()
    expect(document.querySelector('[data-slot="change-section"]')).toBeNull()
  })
})
