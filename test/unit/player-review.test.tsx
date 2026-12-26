// @vitest-environment jsdom
//
// What a player sees: the round being played in My LCA, "You're entered" on
// the list and the event page, a crosstable's rounds not yet paired, byes for
// rounds already paired, Results in the Menu, a past event's score, the page
// after paying for a membership, the calendar's list and an LCA listing's
// source line. Every name here is made up and no request leaves the test.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EventRow } from '@domain/contracts'
import { sourceLine } from '@domain/events/partnerPage'
import { Crosstable } from '@/areas/live/components/Crosstable'
import { CalendarView } from '@/areas/events/components/discovery/CalendarView'
import { ListView } from '@/areas/events/components/discovery/ListView'
import { MyEntriesContext } from '@/areas/events/myEntries'
import { entryMarks } from '@/areas/events/entryMarks'
import { HomePanel } from '@/components/dashboard/rail/HomePanel'
import { RegistrationsPanel } from '@/components/dashboard/rail/RegistrationsPanel'
import { MobileMenu } from '@/components/layout/MobileMenu'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { NOW, reg } from './fixtures/railPersonas'

const api = vi.hoisted(() => ({ confirmMembership: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
const { ByeRoundsEditor } = await import('@/pages/TournamentDetailPage')
const { MembershipSuccessPage } = await import('@/pages/MembershipSuccessPage')

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  })) as unknown as typeof window.matchMedia
  Element.prototype.scrollIntoView = () => {}
})
beforeEach(() => api.confirmMembership.mockReset())
afterEach(cleanup)

const pay = { busyId: null, error: null, pay: vi.fn() } as never
const wrap = (node: React.ReactNode) => render(<MemoryRouter>{node}</MemoryRouter>)
const text = () => (document.body.textContent ?? '').replace(/\s+/g, ' ')

const today = reg({ id: 'now', tournamentName: 'Sample Holiday Open', date: '2026-12-01', endDate: '2099-01-01', playerName: 'Casey Sample', memberId: 'm', paid: true })

describe('My LCA on the day of an event', () => {
  it('says the round, board and color with a link to pairings, not the round 1 time', () => {
    wrap(<HomePanel rows={[]} pay={pay} now={NOW} registrations={[{ ...today, first_round_at: '2026-12-01 10:00', current_pairing: { round: 3, board: 2, color: 'white' } }]} />)
    expect(text()).toContain('Round 3: board 2, White')
    expect(text()).not.toContain('10:00')
    expect(screen.getByRole('link', { name: /pairings/i }).getAttribute('href')).toBe('/tournaments/t-now/pairings')
  })
  it('says a bye', () => {
    wrap(<HomePanel rows={[]} pay={pay} now={NOW} registrations={[{ ...today, current_pairing: { round: 2, board: null, color: null } }]} />)
    expect(text()).toContain('Round 2: bye')
  })
  it('shows a past event\'s score with a link to the crosstable', () => {
    const past = reg({ id: 'old', tournamentName: 'Sample Fall Open', date: '2026-01-10', playerName: 'Casey Sample', memberId: 'm', paid: true })
    wrap(<RegistrationsPanel pay={pay} now={NOW} registrations={[{ ...past, my_score: 2.5 }]} />)
    expect(text()).toContain('Score 2½')
    expect(screen.getByRole('link', { name: /crosstable/i }).getAttribute('href')).toBe('/tournaments/t-old/pairings?view=crosstable')
  })
})

const row = (id: string): EventRow => ({
  source: 'lca', id, slug: id, name: `Sample ${id}`, start_date: id === 'oct' ? '2099-10-03' : id === 'nov' ? '2099-11-07' : '2099-12-05', end_date: null, city: 'Kenner', state: 'LA', venue: null,
  type: 'classical', rating_system: 'US Chess', eligibility: null, organizer: null, status: 'open', external_url: null,
  registered_count: 2, capacity: null, price_now: 15, price_next: null, next_price_change: null,
})

describe('an event already entered', () => {
  it('is marked for the person, or by name for a child, and only live entries count', () => {
    const base = reg({ id: 'a', tournamentName: 'x', date: '2099-01-01', playerName: 'Casey Sample', memberId: 'm', paid: true })
    const child = reg({ id: 'b', tournamentName: 'y', date: '2099-01-01', playerName: 'Robin Sample', memberId: 'c', child: true, paid: true })
    const gone = reg({ id: 'w', tournamentName: 'z', date: '2099-01-01', playerName: 'Casey Sample', memberId: 'm', paid: true, withdrawn: true })
    const marks = entryMarks([base, child, gone])
    expect(marks.get('t-a')).toEqual({ words: 'You’re entered', self: true })
    expect(marks.get('t-b')).toEqual({ words: 'Robin is entered', self: false })
    expect(marks.has('t-w')).toBe(false)
  })
  it('says so in the Tournaments list in place of Register', () => {
    wrap(
      <MyEntriesContext.Provider value={new Map([['oct', { words: 'You’re entered', self: true }]])}>
        <ListView rows={[row('oct'), row('nov')]} selectedKey={null} onSelect={() => {}} />
      </MyEntriesContext.Provider>,
    )
    const items = screen.getAllByRole('listitem')
    expect(items[0].textContent).toContain('You’re entered')
    expect(within(items[0]).queryByRole('link', { name: /register/i })).toBeNull()
    expect(items[1].textContent).not.toContain('You’re entered')
    // The list's one gold button goes to the next event still to be entered.
    expect(within(items[0]).getByRole('link', { name: /details/i }).getAttribute('data-variant')).not.toBe('gold')
    expect(within(items[1]).getByRole('link', { name: /register/i }).getAttribute('data-variant')).toBe('gold')
  })
})

describe('the calendar on a laptop', () => {
  it('lists from the chosen month on', () => {
    wrap(<CalendarView rows={[row('oct'), row('nov'), row('dec')]} today="2099-10-01" selectedKey={null} onSelect={() => {}} />)
    expect(text()).toContain('Sample oct')
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.queryByText('Sample oct')).toBeNull()
    expect(text()).toContain('Sample nov')
    expect(text()).toContain('Sample dec')
  })
})

describe('a crosstable', () => {
  it('leaves a round not yet paired blank', () => {
    const standings = ['a', 'b', 'c'].map((id, i) => ({ member_id: id, full_name: `Player ${id}`, section: 'Open', rating: null, score: 0, wins: 0, draws: 0, losses: 0, place: i + 1, placeLabel: String(i + 1) }))
    wrap(<Crosstable standings={standings as never} pairings={[{ round: 1, section: 'Open', white_member_id: 'a', black_member_id: 'b', result: '1-0' }] as never} sectionName="Open" rounds={3} />)
    const codes = [...document.querySelectorAll('tbody [data-result="U"]')]
    // Player c sat out the paired round; rounds 2 and 3 are empty for all three.
    expect(codes).toHaveLength(1)
    expect(document.querySelectorAll('tbody [data-slot="result-cell"]')).toHaveLength(3)
  })
})

describe('byes for rounds already paired', () => {
  it('cannot be ticked, and say to ask the director', () => {
    wrap(<ByeRoundsEditor registration={{ bye_rounds: [] } as never} totalRounds={4} pairedThrough={2} onSave={async () => {}} />)
    const button = (n: number) => screen.getByRole('button', { name: `Round ${n}` }) as HTMLButtonElement
    expect([1, 2, 3, 4].map((n) => button(n).disabled)).toEqual([true, true, false, false])
    expect(text()).toContain('Ask the director')
  })
})

describe('the phone Menu', () => {
  it('has Results on its first screen', () => {
    render(
      <AuthContext.Provider value={{ user: null, loading: false, member: null, registrations: [] } as unknown as AuthContextValue}>
        <MemoryRouter><MobileMenu open onOpenChange={() => {}} shape="full" id="m" returnFocus={() => null} onDonate={() => {}} /></MemoryRouter>
      </AuthContext.Provider>,
    )
    const card = document.querySelector('[data-slot="menu-sheet-results"]') as HTMLElement
    expect(within(card).getByRole('link', { name: 'Results' }).getAttribute('href')).toBe('/results')
  })
})

describe('after paying for a membership', () => {
  const draw = () => render(
    <AuthContext.Provider value={{ user: { id: 'm' }, loading: false, member: {}, refreshMember: async () => {} } as unknown as AuthContextValue}>
      <MemoryRouter initialEntries={['/membership/success?paymentId=pay-1']}><Routes><Route path="*" element={<MembershipSuccessPage />} /></Routes></MemoryRouter>
    </AuthContext.Provider>,
  )
  it('shows the date the membership runs to and the receipt', async () => {
    api.confirmMembership.mockResolvedValue({ paymentState: 'paid', tier: 'adult', paymentId: 'pay-1', member: { membership_expiry: '2027-12-25' } })
    draw()
    await waitFor(() => expect(text()).toContain('Member through Saturday, December 25, 2027'))
    expect(screen.getByRole('link', { name: /receipt/i }).getAttribute('href')).toBe('/dashboard?tab=payments&receipt=pay-1')
    expect(text()).not.toContain('register for tournaments from your profile')
    expect(screen.getByRole('link', { name: 'Find a tournament' }).getAttribute('href')).toBe('/tournaments')
  })
  it('shows a child\'s own date', async () => {
    api.confirmMembership.mockResolvedValue({ paymentState: 'paid', tier: 'scholastic', paymentId: 'pay-1', member: {}, child: { id: 'c', fullName: 'Robin Sample', membershipExpiry: '2028-01-02' } })
    draw()
    await waitFor(() => expect(text()).toContain('Member through Sunday, January 2, 2028'))
  })
})

describe('an LCA listing', () => {
  it('does not say it came from the Gulf South calendar', () => {
    expect(sourceLine('2026-10-06 12:00:00', false, 'Louisiana Chess Association')).toBe('Listed by the Louisiana Chess Association')
    expect(sourceLine('2026-10-06 12:00:00', false, 'Some Other Club')).toContain('Gulf South')
  })
})
