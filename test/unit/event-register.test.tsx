// @vitest-environment jsdom
//
// One clear way to register on the event page (switch eventRegister, look and
// feel review change 12): the words the card and the phone's bar share, the
// card's order (status, price, spots, then the page's own form), the bar in
// the dock and when it is not drawn, the placeholder while the event loads,
// and the registration flow left as it was: the same form, the same prices,
// the same confirmation and the same call to the server with it on or off.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDockBars, DockContext, type Dock } from '@/components/layout/dockParts'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { fromPrice, registerTag, spotsWords } from '@/areas/events/registerWords'
import { STATUS_LABELS } from '@/lib/badgeStatus'
import type { ApiMember, ApiMyRegistration, ApiTournamentDetail } from '@/lib/api'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  // The one "Who is playing?" list and straight to payment are held off: this file reads the register form as it is without them
  // (who-is-playing.test.tsx, pay-after-entry.test.tsx and member-features-together.test.tsx read them on).
  return { ...real, FEATURES: { ...real.FEATURES, newEventPage: true, whoIsPlaying: false, payAfterEntry: false, get eventRegister() { return flags.on } } }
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

const scrolled = vi.fn()
beforeEach(() => {
  flags.on = true
  Element.prototype.scrollIntoView = scrolled
  vi.useFakeTimers({ toFake: ['Date'] })
  // Thursday, October 1, 2026, noon Central: registration is open.
  vi.setSystemTime(new Date('2026-10-01T17:00:00Z'))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.clearAllMocks()
})

const section = (id: string, name: string, fee: number) => ({
  id, name, entryFee: fee, ratingMax: null, ratingMin: null, gradeMin: null, gradeMax: null, rulesSet: true, cap: null, fees: { early: null, regular: fee, late: null },
})

function event(over: Record<string, unknown> = {}): ApiTournamentDetail {
  return {
    id: 't1', name: 'Example Winter Open', location: 'Example City, LA', venue: 'Example Hall', date: '2026-10-24', end_date: null,
    entry_fee: 30, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0,
    sections: [section('s1', 'Open', 30), section('s2', 'Under 1200', 25)],
    rounds: 4, max_players: 4, status: 'upcoming', description: 'A made-up event.', registration_deadline: null, club_id: null, created_by: null,
    created_at: '2026-08-01 12:00:00', registration_status: 'open', registration_opens_at: null, is_rated: 0, is_visible: 1, round_schedule: [],
    registration_closes_at: '2026-10-22', custom_details: [], time_control: 'G/60;d5', registration_url: null, eligibility: null, organizer: null,
    pairing_system: 'uscf', accelerated: 0, keep_apart: 'family', report_settings: null, is_state_championship: 0, requires_lca_membership: 1,
    club_name: null, club_color: null, waitlist_count: 0, ...over,
  } as unknown as ApiTournamentDetail
}
const entrant = (n: number) => ({ member_id: `p${n}`, section: 'Open', withdrawn_at: null, full_name: `Player ${n}`, uscf_id: null, uscf_rating: null })
const MEMBER = { id: 'm1', email: 'player@example.org', full_name: 'Player Three', uscf_id: '12345678', uscf_rating: 1100, membership_status: 'active', role: 'member' } as ApiMember

interface Draw { over?: Record<string, unknown>; players?: number; who?: ApiMember | null; mine?: ApiMyRegistration | null; search?: string }

/** The page with the dock's place for a page's bar beside it, as the phone's dock holds one. */
async function draw({ over = {}, players = 3, who = null, mine = null, search = '' }: Draw = {}) {
  api.getTournament.mockResolvedValue({ tournament: event(over), roster: Array.from({ length: players }, (_, i) => entrant(i + 1)), pairings: [], myRegistration: mine })
  const bars = createDockBars()
  const value = { user: who ? { id: who.id } : null, member: who, session: null, role: 'member', loading: false } as unknown as AuthContextValue
  const view = render(
    <AuthContext.Provider value={value}>
      <DockContext.Provider value={{ bars } as unknown as Dock}>
        <div data-testid="dock" ref={bars.placeRef('action')} />
        <MemoryRouter initialEntries={[`/tournaments/t1${search}`]}>
          <Routes><Route path="/tournaments/:id" element={<TournamentDetailPage />} /></Routes>
        </MemoryRouter>
      </DockContext.Provider>
    </AuthContext.Provider>,
  )
  await screen.findByRole('heading', { level: 1, name: 'Example Winter Open' })
  // No section is chosen for the person, so someone signed in chooses one here.
  const section = who ? screen.queryByLabelText('Section') : null
  if (section) fireEvent.change(section, { target: { value: 'Open' } })
  return view
}
const lead = () => document.querySelector<HTMLElement>('[data-slot="register-lead"]')!
const bar = () => within(screen.getByTestId('dock')).queryByRole('region', { name: 'Register for this event' })

describe('the words the card and the bar share', () => {
  it('writes the price in one line', () => {
    expect(fromPrice([])).toBeNull()
    expect(fromPrice([30])).toBe('$30')
    expect(fromPrice([30, 30])).toBe('$30')
    expect(fromPrice([30, 25])).toBe('From $25')
    expect(fromPrice([0, 0])).toBe('Free')
    expect(fromPrice([0, 12.5])).toBe('Free to $12.50')
  })

  it('writes how full the event is, with a limit and without', () => {
    expect(spotsWords(38, 60)).toBe('38 of 60 spots filled')
    expect(spotsWords(12, null)).toBe('12 registered')
  })

  it('gives every stage a tag of its own words, in a status the badge can draw', () => {
    const tags = [registerTag('before', false), registerTag('open', false), registerTag('open', true), registerTag('closed', false), registerTag('live', false), registerTag('finished', false)]
    expect(tags.map((t) => t.words)).toEqual(['Opens soon', 'Registration open', 'Full, waitlist open', 'Registration closed', 'In progress', 'Finished'])
    for (const t of tags) expect(Object.keys(STATUS_LABELS)).toContain(t.status)
  })
})

describe('the register card', () => {
  it('leads with the status, then the price, the spots and when entry closes, over the page\'s own form', async () => {
    await draw()
    expect(lead().textContent).toMatch(/^RegisterRegistration openFrom \$253 of 4 spots filledCloses Thu, Oct 22/)
    const spots = within(lead()).getByRole('progressbar', { name: 'Spots filled' })
    expect([spots.getAttribute('aria-valuenow'), spots.getAttribute('aria-valuemax'), spots.getAttribute('aria-valuetext')]).toEqual(['3', '4', '3 of 4 spots filled'])
    const card = document.getElementById('register')!
    expect(within(card).getByLabelText('Section')).toBeTruthy()
    expect(within(card).getAllByRole('button', { name: 'Register now' })).toHaveLength(1)
    // The facts card follows it and says the format the old card listed.
    const facts = screen.getByRole('region', { name: 'Event facts' })
    expect(card.compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(facts.textContent).toContain('4-round Swiss, unrated')
  })

  it('says Join the waitlist on the button once the event is full', async () => {
    await draw({ players: 4 })
    expect(lead().textContent).toContain('Full, waitlist open')
    expect(screen.getByRole('button', { name: 'Join the waitlist' })).toBeTruthy()
    expect(within(bar()!).getByRole('link', { name: 'Join the waitlist' })).toBeTruthy()
  })

  it('draws no bar of spots for an event with no limit, and no price once the reader has entered', async () => {
    const mine = { id: 'r1', section: 'Open', payment_status: 'pending', bye_rounds: [], withdrawn_at: null, waitlisted_at: null } as unknown as ApiMyRegistration
    await draw({ over: { max_players: null }, who: MEMBER, mine })
    expect(lead().textContent).toContain('Your registration')
    expect(lead().textContent).toContain('3 registered')
    expect(lead().textContent).not.toContain('$')
    expect(within(lead()).queryByRole('progressbar')).toBeNull()
    expect(screen.getByRole('button', { name: 'Complete payment' })).toBeTruthy()
    expect(bar()).toBeNull()
  })

  it('is not drawn with the switch off, where the page is as it was', async () => {
    flags.on = false
    await draw()
    expect(lead()).toBeNull()
    expect(bar()).toBeNull()
    expect(document.getElementById('register')).toBeNull()
    expect(screen.getByText('Spots filled')).toBeTruthy()
  })
})

describe('the phone\'s bar', () => {
  it('holds the price, the spots and one button, which goes to the card and sends nothing', async () => {
    await draw({ who: MEMBER })
    const region = bar()!
    expect(region.textContent).toBe('From $253 of 4 spots filledRegister')
    fireEvent.click(within(region).getByRole('link', { name: 'Register' }))
    expect(scrolled).toHaveBeenCalled()
    expect(document.activeElement).toBe(document.getElementById('register-title'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(api.createRegistration).not.toHaveBeenCalled()
  })

  it.each([
    ['registration has not opened', { registration_status: 'draft' }],
    ['registration has closed', { registration_status: 'closed' }],
    ['the event is over', { status: 'completed' }],
  ])('is not drawn when %s', async (_name, over) => {
    await draw({ over })
    expect(bar()).toBeNull()
  })
})

describe('the registration flow is as it was', () => {
  it.each([true, false])('sends the same entry after the same confirmation, with the switch %s', async (on) => {
    flags.on = on
    api.createRegistration.mockResolvedValue({ message: 'You are in.', paymentUrl: 'https://pay.example.org/1', warnings: [] })
    await draw({ who: MEMBER })
    fireEvent.change(screen.getByLabelText('Section'), { target: { value: 'Under 1200' } })
    fireEvent.click(screen.getByRole('button', { name: 'Register now' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).toContain('Under 1200')
    expect(dialog.textContent).toContain('$25')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(api.createRegistration).toHaveBeenCalledTimes(1))
    expect(api.createRegistration).toHaveBeenCalledWith('t1', 'Under 1200', [], { gradeRange: null, waitlist: false })
    const pay = await screen.findByRole('link', { name: 'Complete payment (Stripe)' })
    expect(pay.getAttribute('href')).toBe('https://pay.example.org/1')
  })
})

describe('once the entry is sent', () => {
  // The server's answer to the second read holds the new entry, which once hid both the confirmation and the pay button.
  it.each([true, false])('keeps the confirmation and its pay link when the event is read back with the entry, with the switch %s', async (on) => {
    flags.on = on
    api.createRegistration.mockResolvedValue({ message: 'You are in.', paymentUrl: 'https://pay.example.org/1', warnings: [] })
    await draw({ who: MEMBER })
    const mine = { id: 'r1', section: 'Open', payment_status: 'pending', bye_rounds: [], withdrawn_at: null, waitlisted_at: null } as unknown as ApiMyRegistration
    api.getTournament.mockResolvedValue({ tournament: event(), roster: [entrant(1)], pairings: [], myRegistration: mine })
    fireEvent.click(screen.getByRole('button', { name: 'Register now' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Confirm' }))
    expect(await screen.findByText('Registration submitted')).toBeTruthy()
    expect(screen.getByText('You are in.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Complete payment (Stripe)' }).getAttribute('href')).toBe('https://pay.example.org/1')
    // One way to pay, not two.
    expect(screen.queryByRole('button', { name: 'Complete payment' })).toBeNull()
  })
})

describe('when the last spot goes while the dialog is open', () => {
  it('reads the event again, so the same dialog offers the waitlist', async () => {
    api.createRegistration.mockRejectedValueOnce(new Error('This tournament is full. You can join the waitlist.'))
    await draw({ who: MEMBER })
    api.getTournament.mockResolvedValue({ tournament: event(), roster: [1, 2, 3, 4].map(entrant), pairings: [], myRegistration: null })
    fireEvent.click(screen.getByRole('button', { name: 'Register now' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Confirm' }))
    const join = await screen.findByRole('button', { name: 'Join waitlist' })
    expect(screen.getByRole('dialog').textContent).toContain('This tournament is full. You can join the waitlist.')
    api.createRegistration.mockResolvedValue({ message: 'You are on the waitlist.', paymentUrl: null })
    fireEvent.click(join)
    await waitFor(() => expect(api.createRegistration).toHaveBeenLastCalledWith('t1', 'Open', [], { gradeRange: null, waitlist: true }))
  })
})

describe('joining the waitlist', () => {
  it('says so, and not that a registration was submitted', async () => {
    api.createRegistration.mockResolvedValue({ registration: { waitlisted: true }, message: 'The director will email you.', paymentUrl: null })
    await draw({ who: MEMBER, players: 4 })
    fireEvent.click(screen.getByRole('button', { name: 'Join the waitlist' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Join waitlist' }))
    expect(await screen.findByText('You\u2019re on the waitlist')).toBeTruthy()
    expect(screen.queryByText('Registration submitted')).toBeNull()
  })
})

describe('back from the payment page without paying', () => {
  const words = /You left the payment page before paying, so nothing was charged/
  const pending = { id: 'r1', section: 'Open', payment_status: 'pending', bye_rounds: [], withdrawn_at: null, waitlisted_at: null } as unknown as ApiMyRegistration

  it('says nothing was charged and where to finish', async () => {
    await draw({ who: MEMBER, mine: pending, search: '?payment=cancelled' })
    expect(screen.getByText(words)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Finish paying in My LCA' }).getAttribute('href')).toBe('/dashboard')
  })

  it('is silent on a plain visit, and once the entry is paid', async () => {
    await draw({ who: MEMBER, mine: pending })
    expect(screen.queryByText(words)).toBeNull()
    cleanup()
    await draw({ who: MEMBER, mine: { ...pending, payment_status: 'paid' } as ApiMyRegistration, search: '?payment=cancelled' })
    expect(screen.queryByText(words)).toBeNull()
  })
})

describe('while the event loads', () => {
  it('draws the page\'s header and quiet blocks, with one status line', () => {
    api.getTournament.mockReturnValue(new Promise(() => {}))
    const { container } = render(
      <AuthContext.Provider value={{ user: null, member: null } as unknown as AuthContextValue}>
        <MemoryRouter initialEntries={['/tournaments/t1']}>
          <Routes><Route path="/tournaments/:id" element={<TournamentDetailPage />} /></Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('status').textContent).toBe('Loading tournament…')
    expect(container.querySelectorAll('[data-loading-block]').length).toBeGreaterThan(3)
  })
})

describe('back from the payment page after paying', () => {
  const words = /Thank you\. An entry you paid for shows as Paid here and in My LCA/
  const paid = { id: 'r1', section: 'Open', payment_status: 'paid', bye_rounds: [], withdrawn_at: null, waitlisted_at: null } as unknown as ApiMyRegistration

  it('says thank you, as a status, and where the entries are', async () => {
    await draw({ who: MEMBER, mine: paid, search: '?payment=success' })
    expect(screen.getByText(words).getAttribute('role')).toBe('status')
    expect(screen.getByRole('link', { name: 'See my registrations' }).getAttribute('href')).toBe('/dashboard?tab=registrations')
  })

  it('is silent on a plain visit, and for a visitor who is signed out', async () => {
    await draw({ who: MEMBER, mine: paid })
    expect(screen.queryByText(words)).toBeNull()
    cleanup()
    await draw({ search: '?payment=success' })
    expect(screen.queryByText(words)).toBeNull()
  })
})
