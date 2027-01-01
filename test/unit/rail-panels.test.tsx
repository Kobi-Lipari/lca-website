// @vitest-environment jsdom
//
// The rail's panels and shell (decision 126, step 3), drawn from the rules'
// own fixtures (test/unit/fixtures/railPersonas.ts): Home with its To do and
// next event, Registrations 20 at a time, Membership, Family with its child
// row, and the shell's loading, failed and empty states, its names and counts
// for a screen reader, and where the focus goes. Every name is made up and no
// request leaves the test.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { EventRow } from '@domain/contracts'
import type { ApiRegistration } from '@/areas/registration/api'
import { DashboardRail } from '@/components/dashboard/rail/DashboardRail'
import { FamilyPanel } from '@/components/dashboard/rail/FamilyPanel'
import { HomePanel as RawHomePanel } from '@/components/dashboard/rail/HomePanel'
import { MembershipPanel } from '@/components/dashboard/rail/MembershipPanel'
import { RailPage, type RailPageProps } from '@/components/dashboard/rail/RailPage'
import { RegistrationsPanel as RawRegistrationsPanel } from '@/components/dashboard/rail/RegistrationsPanel'
import { railCounts, railGroups } from '@/components/dashboard/rail/railModel'
import { todoRows } from '@/components/dashboard/rail/todoRules'
import { usePayNow } from '@/components/dashboard/rail/usePayNow'
import { navPersona } from './fixtures/navPersonas'
import { NOW, railCase, reg } from './fixtures/railPersonas'

const children = vi.hoisted(() => ({ list: [] as unknown[], fail: false }))
const payApi = vi.hoisted(() => ({ payRegistration: vi.fn() }))
// The one payment call is mocked here: no request leaves the test.
vi.mock('@/areas/registration/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/areas/registration/api')>()),
  payRegistration: payApi.payRegistration,
}))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getMyChildren: vi.fn(async () => {
    if (children.fail) throw new Error('down')
    return children.list
  }),
}))

afterEach(cleanup)
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  children.list = []
  children.fail = false
  payApi.payRegistration.mockReset()
})

// The page holds Pay now (usePayNow in RailPage); the panels alone get it from here.
function HomePanel(props: Omit<React.ComponentProps<typeof RawHomePanel>, 'pay'>) {
  return <RawHomePanel {...props} pay={usePayNow()} />
}
function RegistrationsPanel(props: Omit<React.ComponentProps<typeof RawRegistrationsPanel>, 'pay'>) {
  return <RawRegistrationsPanel {...props} pay={usePayNow()} />
}

const wrap = (node: React.ReactNode, entry = '/dashboard') => render(<MemoryRouter initialEntries={[entry]}>{node}</MemoryRouter>)

function pageProps(key: Parameters<typeof railCase>[0], over: Partial<RailPageProps> = {}): RailPageProps {
  const c = railCase(key)
  return {
    person: c.person,
    facts: c.facts,
    current: 'home',
    displayName: 'Dana Fixture',
    member: c.facts.member as RailPageProps['member'],
    registrations: c.facts.registrations ?? [],
    children: [],
    loading: false,
    error: null,
    onRetry: () => {},
    family: { planActive: true, openToAll: true, hadFamilyPlan: true, setup: false, onChildrenChange: () => {} },
    now: NOW,
    roles: {},
    directed: [],
    account: { profile: null, security: null, support: null },
    ...over,
  }
}

describe('Home', () => {
  it('draws the hero with one gold button and Pay now as a button, then outline rows', () => {
    const c = railCase('parent-pending')
    wrap(<HomePanel rows={todoRows(c.facts, NOW)} registrations={c.facts.registrations!} now={NOW} />)
    const todo = screen.getByRole('region', { name: 'To do' })
    const pay = [
      ...within(todo).getAllByRole('button', { name: /^Pay now, / }),
      ...within(todo).getAllByRole('button', { name: /^Pay now for \w+, / }),
    ]
    expect(pay).toHaveLength(2)
    // The second row names whom it is for on the button itself, not only in its spoken name.
    expect(pay[1].textContent).toMatch(/^Pay now for \w+$/)
    expect(pay[0].className).toContain('bg-lca-gold')
    expect(pay[1].className).not.toContain('bg-lca-gold')
    expect(screen.getByText('Pay for Robin Fixture’s entry in Fixture Fall Open')).toBeTruthy()
    // One gold button on the whole panel.
    expect(document.querySelectorAll('a.bg-lca-gold, button.bg-lca-gold')).toHaveLength(1)
  })

  it('shows the next event with its status, its day with a weekday, the place and one outline button', () => {
    const c = railCase('parent-pending')
    wrap(<HomePanel rows={todoRows(c.facts, NOW)} registrations={c.facts.registrations!} now={NOW} />)
    const coming = screen.getByRole('region', { name: 'Coming up' })
    expect(within(coming).getAllByText('Payment pending').length).toBeGreaterThan(0)
    expect(within(coming).getByText('For Robin Fixture')).toBeTruthy()
    expect(within(coming).getByText(/Mon, Dec 14 to Tue, Dec 15, 2026/)).toBeTruthy()
    const view = within(coming).getByRole('link', { name: /View event, Fixture Fall Open/ })
    expect(view.className).not.toContain('bg-lca-gold')
  })

  it('uses the first round time with "Central time" when the entry has one', () => {
    const entry: ApiRegistration = { ...reg({ id: 'r-t', tournamentName: 'Fixture Open', date: '2026-12-12', playerName: 'Riley Fixture', memberId: 'm', paid: true }), first_round_at: '2026-12-12 09:30' }
    wrap(<HomePanel rows={[]} registrations={[entry]} now={NOW} />)
    expect(screen.getByText(/Sat, Dec 12, 2026, Round 1 at 9:30 a\.m\. Central time/)).toBeTruthy()
    expect(screen.getByText('You are playing')).toBeTruthy()
    // View event commits to nothing, so it is never gold (docs/style/buttons.md).
    expect(screen.getByRole('link', { name: /View event/ }).getAttribute('data-variant')).toBe('outline')
  })

  it('says one calm line with nothing waiting, and Browse tournaments (navy, never gold) with no event', () => {
    wrap(<HomePanel rows={[]} registrations={[]} now={NOW} />)
    expect(screen.getByText(/Nothing is waiting on you/)).toBeTruthy()
    expect(screen.getByText('Nothing coming up yet')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Browse tournaments' }).getAttribute('data-variant')).toBe('do')
  })

  it('with no entry coming up and the next events given, puts the card first, one calm line, then the next LCA tournaments', () => {
    const next = { source: 'lca', id: 'e1', slug: 'fixture-qualifier', name: 'Fixture Qualifier', start_date: '2027-02-27', end_date: null, city: 'Baton Rouge', state: 'LA', status: 'open' } as unknown as EventRow
    const { container } = wrap(<HomePanel rows={[]} registrations={[]} now={NOW} lead={{ card: <p>The card</p>, events: [next] }} />)
    expect(container.textContent).toMatch(/^The cardNothing is waiting on you\.Next LCA tournaments/)
    const link = screen.getByRole('link', { name: /Fixture Qualifier/ })
    expect(link.getAttribute('href')).toBe('/tournaments/e1')
    expect(screen.getByRole('link', { name: 'See all tournaments' }).getAttribute('href')).toBe('/tournaments')
    expect(screen.queryByText('Nothing coming up yet')).toBeNull()
    cleanup()
    // None listed, or no answer: the box that says so, as before.
    wrap(<HomePanel rows={[]} registrations={[]} now={NOW} lead={{ card: null, events: [] }} />)
    expect(screen.getByText('Nothing coming up yet')).toBeTruthy()
  })

  it('puts Join LCA first for a brand new member, with Browse tournaments as an outline', () => {
    const c = railCase('new-member')
    wrap(<HomePanel rows={todoRows(c.facts, NOW)} registrations={[]} now={NOW} />)
    expect(screen.getByRole('link', { name: /^Join LCA/ }).className).toContain('bg-lca-gold')
    expect(screen.getByRole('link', { name: 'Browse tournaments' }).className).not.toContain('bg-lca-gold')
  })

  it('keeps the focus on "Show n more" and toggles it', () => {
    const rows = Array.from({ length: 6 }, (_, i) => ({ id: `row-${i}`, rank: 8 as const, words: `Row ${i}`, button: 'Review', action: { kind: 'link' as const, href: '/x' }, date: null, requestedAt: null }))
    wrap(<HomePanel rows={rows} registrations={[]} now={NOW} />)
    expect(screen.queryByText('Row 4')).toBeNull()
    const more = screen.getByRole('button', { name: 'Show 3 more' })
    more.focus()
    fireEvent.click(more)
    expect(screen.getByText('Row 5')).toBeTruthy()
    const fewer = screen.getByRole('button', { name: 'Show fewer' })
    expect(document.activeElement).toBe(fewer)
    expect(fewer.getAttribute('aria-expanded')).toBe('true')
  })

  it('lists the next two entries then "See all (n) registrations"', () => {
    const regs = [1, 2, 3, 4].map((n) => reg({ id: `r${n}`, tournamentName: `Event ${n}`, date: `2026-12-${10 + n}`, playerName: 'Riley Fixture', memberId: 'm', paid: true }))
    wrap(<HomePanel rows={[]} registrations={regs} now={NOW} />)
    const also = screen.getByRole('list', { name: 'Also registered' })
    expect(within(also).getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'See all 4 registrations' }).getAttribute('href')).toBe('/dashboard?tab=registrations')
  })
})

describe('Registrations', () => {
  const many = (n: number, day: (i: number) => string) => Array.from({ length: n }, (_, i) => reg({ id: `r-${day(i)}-${i}`, tournamentName: `Fixture Event ${i}`, date: day(i), playerName: 'Riley Fixture', memberId: 'm', paid: true }))

  it('splits Upcoming and Past, soonest first and most recent first, and leaves a withdrawn entry out', () => {
    const regs = [
      reg({ id: 'a', tournamentName: 'Later Open', date: '2027-02-06', playerName: 'R', memberId: 'm', paid: true }),
      reg({ id: 'b', tournamentName: 'Sooner Open', date: '2026-12-12', playerName: 'R', memberId: 'm', paid: false }),
      reg({ id: 'c', tournamentName: 'Old Open', date: '2026-10-03', playerName: 'R', memberId: 'm', paid: true }),
      { ...reg({ id: 'd', tournamentName: 'Withdrawn Open', date: '2026-12-20', playerName: 'R', memberId: 'm', paid: true }), withdrawn_at: '2026-12-01 10:00:00' },
    ]
    wrap(<RegistrationsPanel registrations={regs} now={NOW} />)
    const up = within(screen.getByRole('region', { name: 'Upcoming' })).getAllByRole('listitem')
    expect(up.map((li) => li.querySelector('p')?.textContent)).toEqual(['Sooner Open', 'Later Open'])
    expect(within(screen.getByRole('region', { name: 'Past' })).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.queryByText('Withdrawn Open')).toBeNull()
  })

  it('shows 20 at a time, moves the focus to the first new row and ends when none are left', () => {
    wrap(<RegistrationsPanel registrations={many(45, (i) => `2027-03-${String((i % 28) + 1).padStart(2, '0')}`)} now={NOW} />)
    const up = () => within(screen.getByRole('region', { name: 'Upcoming' }))
    expect(up().getAllByRole('listitem')).toHaveLength(20)
    fireEvent.click(up().getByRole('button', { name: /Show more/ }))
    expect(up().getAllByRole('listitem')).toHaveLength(40)
    expect(document.activeElement?.closest('li')).toBe(up().getAllByRole('listitem')[20])
    fireEvent.click(up().getByRole('button', { name: /Show more/ }))
    expect(up().getAllByRole('listitem')).toHaveLength(45)
    expect(up().queryByRole('button', { name: /Show more/ })).toBeNull()
  })

  it('says so when there is nothing, and wraps a very long name', () => {
    wrap(<RegistrationsPanel registrations={[]} now={NOW} />)
    expect(screen.getByText('Nothing upcoming yet.')).toBeTruthy()
    expect(screen.getByText('No past registrations.')).toBeTruthy()
    cleanup()
    const long = 'The Extraordinarily Long Named Louisiana Scholastic Championship Of The Greater Bayou Region'.repeat(2)
    wrap(<RegistrationsPanel registrations={[reg({ id: 'x', tournamentName: long, date: '2027-01-09', playerName: 'R', memberId: 'm', paid: true })]} now={NOW} />)
    expect(screen.getByText(long).className).toContain('break-words')
  })
})

describe('Membership', () => {
  it('holds the two cards as h3 names with Join LCA for none and the US Chess part', () => {
    const c = railCase('new-member')
    wrap(<MembershipPanel member={c.facts.member as never} />)
    expect(screen.getByRole('heading', { level: 3, name: 'LCA membership' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: 'US Chess membership' })).toBeTruthy()
    expect(screen.getByText('No membership')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Join LCA' }).className).toContain('bg-lca-gold')
    expect(screen.getByRole('link', { name: 'Check my last payment' })).toBeTruthy()
  })

  it('writes the day a membership runs through in words, never as stored', () => {
    const c = railCase('new-member')
    const { unmount } = wrap(<MembershipPanel member={{ ...(c.facts.member as object), membership_status: 'active', membership_expiry: '2027-12-24' } as never} />)
    expect(screen.getByText('Friday, December 24, 2027')).toBeTruthy()
    expect(screen.queryByText(/2027-12-24/)).toBeNull()
    unmount()
    wrap(<MembershipPanel member={{ ...(c.facts.member as object), membership_status: 'expired', membership_expiry: '2026-03-31' } as never} />)
    expect(screen.getByText('Tuesday, March 31, 2026')).toBeTruthy()
    expect(screen.queryByText(/2026-03-31/)).toBeNull()
  })
})

describe('Family', () => {
  const kids = navPersona('parent').answers!.me.children
  const props = (over: Partial<Parameters<typeof FamilyPanel>[0]> = {}) => ({
    children: kids.map((k) => ({ id: k.id, full_name: k.full_name })),
    registrations: railCase('parent-pending').facts.registrations!,
    now: NOW,
    planActive: true,
    openToAll: true,
    hadFamilyPlan: true,
    setup: false,
    onChildrenChange: () => {},
    ...over,
  })

  it('shows a button for each child, the chosen child\'s events and Open (name)\'s page', async () => {
    children.list = kids
    wrap(<FamilyPanel {...props()} />)
    const group = screen.getByRole('group', { name: 'Your children' })
    const buttons = within(group).getAllByRole('button')
    expect(buttons.map((b) => b.textContent)).toEqual(['Robin Fixture', 'Quinn Fixture'])
    expect(buttons[0].getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('link', { name: 'Open Robin’s page' }).getAttribute('href')).toBe('/family/fx-m-child-1')
    expect(screen.getByRole('list', { name: 'Robin’s events' }).textContent).toContain('Fixture Fall Open')
    fireEvent.click(buttons[1])
    expect(buttons[1].getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('link', { name: 'Open Quinn’s page' })).toBeTruthy()
    expect(screen.getByRole('list', { name: 'Quinn’s events' }).textContent).toContain('Fixture Winter Swiss')
    // The existing card is the place to add a child, under the item's heading as an h3.
    expect(await screen.findByRole('heading', { level: 3, name: 'My family' })).toBeTruthy()
  })

  it('wraps long names and keeps many children in a wrapping row', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, full_name: `Maximiliano Bartholomew Fixture-Longname the ${i}th` }))
    children.list = many
    wrap(<FamilyPanel {...props({ children: many, registrations: [] })} />)
    const group = screen.getByRole('group', { name: 'Your children' })
    expect(within(group).getAllByRole('button')).toHaveLength(12)
    expect(group.className).toContain('flex-wrap')
    expect(within(group).getAllByRole('button')[0].className).toContain('break-words')
    expect(screen.getByText('No events yet for Maximiliano.')).toBeTruthy()
  })

  it('draws no child row with no children, and opens the add form for ?family=setup', async () => {
    children.list = []
    wrap(<FamilyPanel {...props({ children: [], setup: true })} />)
    expect(screen.queryByRole('group', { name: 'Your children' })).toBeNull()
    expect(await screen.findByLabelText(/first name/i)).toBeTruthy()
  })

  it('says US Chess ID, never the old initials, in its own words', async () => {
    children.list = kids
    wrap(<FamilyPanel {...props()} />)
    await screen.findByRole('heading', { level: 3, name: 'My family' })
    const summary = screen.getByRole('group', { name: 'Your children' }).parentElement!
    expect(summary.textContent).not.toMatch(/USCF/)
  })
})

describe('the rail', () => {
  it('names each item with its count for a screen reader and hides the pill', () => {
    const c = railCase('parent-pending')
    const groups = railGroups(c.person).filter((g) => g.id === 'me')
    wrap(<DashboardRail groups={groups} current="home" counts={railCounts(c.person, c.facts, NOW)} onChoose={() => {}} />)
    const nav = screen.getByRole('navigation', { name: 'My LCA sections' })
    expect(within(nav).getByRole('link', { name: 'Registrations, 2 with payment pending' })).toBeTruthy()
    expect(within(nav).getByRole('link', { name: /^Home, \d+ to do$/ })).toBeTruthy()
    expect(within(nav).getByRole('link', { name: 'Home, 3 to do' }).getAttribute('aria-current')).toBe('page')
    expect(within(nav).getByRole('link', { name: 'Registrations, 2 with payment pending' }).getAttribute('aria-current')).toBeNull()
    expect(nav.querySelectorAll('[aria-hidden="true"].rounded-full').length).toBeGreaterThan(0)
    // The temporary item is gone: every address is drawn by the rail itself.
    expect(within(nav).queryByRole('link', { name: 'More of My LCA' })).toBeNull()
  })

  it('leaves a failed count out and never draws 0', () => {
    const c = railCase('member')
    const groups = railGroups(c.person).filter((g) => g.id === 'me')
    wrap(<DashboardRail groups={groups} current="home" counts={{ home: null, registrations: null, membership: 0 }} onChoose={() => {}} />)
    expect(screen.getByRole('link', { name: 'Registrations' })).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/\b0\b/)
  })
})

describe('the page', () => {
  it('has one h1 "My LCA", a skip link first, an h2 item name and the content to skip to', () => {
    wrap(<RailPage {...pageProps('parent-pending')} />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('My LCA')
    const skip = screen.getByRole('link', { name: 'Skip to My LCA content' })
    expect(document.querySelector('a')).toBe(skip)
    fireEvent.click(skip)
    expect(document.activeElement?.id).toBe('my-lca-content')
    expect(screen.getByRole('heading', { level: 2, name: 'Home' })).toBeTruthy()
  })

  it('moves the focus to the heading when an item is chosen, and not on first arrival', () => {
    const props = pageProps('parent-pending')
    const { rerender } = wrap(<RailPage {...props} navKey="first" />)
    expect(document.activeElement).toBe(document.body)
    fireEvent.click(screen.getByRole('link', { name: /^Registrations/ }))
    rerender(<MemoryRouter><RailPage {...props} current="registrations" navKey="second" /></MemoryRouter>)
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: 'Registrations' }))
  })

  it('says "Loading your page" to a screen reader and draws the shape, which is still for everyone', () => {
    wrap(<RailPage {...pageProps('member', { loading: true })} />)
    const status = screen.getByRole('status')
    expect(status.textContent).toContain('Loading your page')
    expect(status.innerHTML).not.toMatch(/animate-/)
    expect(screen.queryByRole('navigation', { name: 'My LCA sections' })).toBeNull()
  })

  it('shows one alert with Try again for a failed load, and Try again asks again', () => {
    const onRetry = vi.fn()
    wrap(<RailPage {...pageProps('member', { error: 'Failed to load profile', onRetry })} />)
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('draws the calm page for a member with nothing waiting', () => {
    wrap(<RailPage {...pageProps('member')} />)
    expect(screen.getByText(/Nothing is waiting on you/)).toBeTruthy()
    // No count pills at all when nothing waits.
    expect(screen.getByRole('navigation', { name: 'My LCA sections' }).querySelectorAll('[aria-hidden="true"].rounded-full')).toHaveLength(0)
  })

  it('draws the Membership and Family items by name', () => {
    children.list = []
    wrap(<RailPage {...pageProps('member', { current: 'membership' })} />)
    expect(screen.getByRole('heading', { level: 2, name: 'Membership' })).toBeTruthy()
    cleanup()
    wrap(<RailPage {...pageProps('parent-pending', { current: 'family' })} />)
    expect(screen.getByRole('heading', { level: 2, name: 'Family' })).toBeTruthy()
  })
})


describe('Pay now starts the existing payment flow from the entry\'s id', () => {
  const assign = vi.fn()
  const realLocation = window.location
  beforeEach(() => {
    assign.mockReset()
    Object.defineProperty(window, 'location', { configurable: true, value: { ...realLocation, assign } })
  })
  afterEach(() => Object.defineProperty(window, 'location', { configurable: true, value: realLocation }))

  const home = () => {
    const c = railCase('parent-pending')
    wrap(<HomePanel rows={todoRows(c.facts, NOW)} registrations={c.facts.registrations!} now={NOW} />)
    return c.facts.registrations!
  }

  it('calls payRegistration with the entry id and goes to the address it answers with', async () => {
    payApi.payRegistration.mockResolvedValue({ paymentUrl: 'https://pay.example.test/c/1' })
    home()
    const [first] = screen.getAllByRole('button', { name: /^Pay now, / })
    fireEvent.click(first)
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://pay.example.test/c/1'))
    expect(payApi.payRegistration).toHaveBeenCalledTimes(1)
    expect(payApi.payRegistration.mock.calls[0][0]).toMatch(/\S/)
  })

  it('is disabled while the call is out, and a second press starts nothing', async () => {
    let resolve!: (v: { paymentUrl: string }) => void
    payApi.payRegistration.mockReturnValue(new Promise((r) => { resolve = r }))
    home()
    const buttons = screen.getAllByRole('button', { name: /Pay now( for \w+)?, / })
    fireEvent.click(buttons[0])
    fireEvent.click(buttons[0])
    fireEvent.click(buttons[1])
    expect(payApi.payRegistration).toHaveBeenCalledTimes(1)
    for (const b of screen.getAllByRole('button', { name: /Pay now( for \w+)?, / })) expect(b.getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByRole('status').textContent).toContain('Opening the payment page')
    resolve({ paymentUrl: 'https://pay.example.test/c/2' })
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1))
  })

  it('shows one alert with Try again on failure, turns the buttons on, and Try again asks again for the same entry', async () => {
    payApi.payRegistration.mockRejectedValueOnce(new Error('Payment is not available right now.'))
    home()
    fireEvent.click(screen.getAllByRole('button', { name: /^Pay now( for \w+)?, / })[1])
    const alert = await screen.findByRole('alert')
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(alert.textContent).toContain('Payment is not available right now.')
    await waitFor(() => expect(document.activeElement).toBe(alert))
    for (const b of screen.getAllByRole('button', { name: /^Pay now( for \w+)?, / })) expect(b.getAttribute('aria-disabled')).toBeNull()
    const firstId = payApi.payRegistration.mock.calls[0][0]
    payApi.payRegistration.mockResolvedValueOnce({ paymentUrl: 'https://pay.example.test/c/3' })
    fireEvent.click(within(alert).getByRole('button', { name: /^Try again, / }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://pay.example.test/c/3'))
    expect(payApi.payRegistration.mock.calls[1][0]).toBe(firstId)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('says a plain line when the call fails with no words, and when no address comes back', async () => {
    payApi.payRegistration.mockResolvedValueOnce({ paymentUrl: '' })
    home()
    fireEvent.click(screen.getAllByRole('button', { name: /^Pay now, / })[0])
    expect((await screen.findByRole('alert')).textContent).toContain('The payment page could not be opened.')
    expect(assign).not.toHaveBeenCalled()
  })

  it('turns the buttons on again when the page comes back from memory after the payment page', async () => {
    payApi.payRegistration.mockResolvedValue({ paymentUrl: 'https://pay.example.test/c/4' })
    home()
    fireEvent.click(screen.getAllByRole('button', { name: /^Pay now, / })[0])
    await waitFor(() => expect(assign).toHaveBeenCalled())
    expect(screen.getAllByRole('button', { name: /Pay now, / })[0].getAttribute('aria-disabled')).toBe('true')
    act(() => { window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true })) })
    for (const b of screen.getAllByRole('button', { name: /^Pay now( for \w+)?, / })) expect(b.getAttribute('aria-disabled')).toBeNull()
    payApi.payRegistration.mockResolvedValue({ paymentUrl: 'https://pay.example.test/c/5' })
    fireEvent.click(screen.getAllByRole('button', { name: /^Pay now, / })[0])
    await waitFor(() => expect(payApi.payRegistration).toHaveBeenCalledTimes(2))
  })

  it('Registrations: only a pending entry that is not past has Pay now, and it starts the same call', async () => {
    const c = railCase('parent-pending')
    const regs = c.facts.registrations!
    payApi.payRegistration.mockResolvedValue({ paymentUrl: 'https://pay.example.test/c/6' })
    wrap(<RegistrationsPanel registrations={regs} now={NOW} />)
    const owing = regs.filter((r) => r.payment_status === 'pending' && !r.withdrawn_at && !r.waitlisted_at)
    const buttons = screen.getAllByRole('button', { name: /^Pay now, / })
    expect(buttons).toHaveLength(owing.length)
    fireEvent.click(buttons[0])
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://pay.example.test/c/6'))
    expect(owing.map((r) => r.id)).toContain(payApi.payRegistration.mock.calls[0][0])
  })

  it('Registrations: only the 2 upcoming pending entries have Pay now, not a past, withdrawn or $0 one', () => {
    const regs = [
      reg({ id: 'u1', tournamentName: 'Upcoming One', date: '2026-12-20', playerName: 'A', memberId: 'm', paid: false, amount: 20 }),
      reg({ id: 'u2', tournamentName: 'Upcoming Two', date: '2027-01-10', playerName: 'B', memberId: 'm', paid: false, amount: 20 }),
      reg({ id: 'past', tournamentName: 'Past Pending', date: '2026-11-01', playerName: 'C', memberId: 'm', paid: false, amount: 20 }),
      reg({ id: 'gone', tournamentName: 'Withdrawn Open', date: '2026-12-22', playerName: 'D', memberId: 'm', paid: false, amount: 20, withdrawn: true }),
      reg({ id: 'free', tournamentName: 'Free Open', date: '2026-12-24', playerName: 'E', memberId: 'm', paid: false, amount: 0 }),
    ]
    wrap(<RegistrationsPanel registrations={regs} now={NOW} />)
    const buttons = screen.getAllByRole('button', { name: /^Pay now, / })
    expect(buttons).toHaveLength(2)
    expect(buttons.map((b) => b.getAttribute('aria-label')).join('|')).toMatch(/Upcoming One.*Upcoming Two/)
  })

  it('keeps focus on the button while it is busy (aria-disabled, not disabled), and its name starts with the visible words', async () => {
    let resolve!: (v: { paymentUrl: string }) => void
    payApi.payRegistration.mockReturnValue(new Promise((r) => { resolve = r }))
    home()
    const first = screen.getAllByRole('button', { name: /^Pay now, / })[0]
    first.focus()
    fireEvent.click(first)
    expect((first as HTMLButtonElement).disabled).toBe(false)
    expect(document.activeElement).toBe(first)
    expect(first.textContent).toBe('Opening…')
    expect(first.getAttribute('aria-label')).toMatch(/^Opening the payment page, Pay now, /)
    resolve({ paymentUrl: 'https://pay.example.test/c/7' })
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1))
  })

  it('keeps the alert while a retry is out, names the entry, and does not start a second call from Try again', async () => {
    payApi.payRegistration.mockRejectedValueOnce(new Error('Payment is not available right now.'))
    home()
    fireEvent.click(screen.getAllByRole('button', { name: /^Pay now, / })[0])
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Pay for ')
    let resolve!: (v: { paymentUrl: string }) => void
    payApi.payRegistration.mockReturnValue(new Promise((r) => { resolve = r }))
    const retry = within(alert).getByRole('button', { name: /^Try again, Pay for / })
    retry.focus()
    fireEvent.click(retry)
    fireEvent.click(retry)
    expect(payApi.payRegistration).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('alert')).toBe(alert)
    expect(document.activeElement).toBe(retry)
    resolve({ paymentUrl: 'https://pay.example.test/c/8' })
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1))
  })

  it('a failure that arrives after the person moved the focus to another control does not take it', async () => {
    let reject!: (e: Error) => void
    payApi.payRegistration.mockReturnValue(new Promise((_, r) => { reject = r }))
    home()
    const press = screen.getAllByRole('button', { name: /^Pay now, / })[0]
    press.focus()
    fireEvent.click(press)
    const other = Array.from(document.querySelectorAll<HTMLElement>('a[href]'))[0]
    other.focus()
    await act(async () => { reject(new Error('Down.')) })
    await screen.findByRole('alert')
    expect(document.activeElement).toBe(other)
  })

  it('a failure takes the focus from the pressed Pay now, or from the page when the click gave it none', async () => {
    payApi.payRegistration.mockRejectedValue(new Error('Down.'))
    home()
    const press = screen.getAllByRole('button', { name: /^Pay now, / })[0]
    press.focus()
    fireEvent.click(press)
    const alert = await screen.findByRole('alert')
    await waitFor(() => expect(document.activeElement).toBe(alert))
  })

  it('refuses an address that is not a string, does not parse, or is not https', async () => {
    for (const bad of [undefined, 42, 'not a url', 'http://pay.example.test/c', 'javascript:alert(1)']) {
      payApi.payRegistration.mockReset()
      payApi.payRegistration.mockResolvedValueOnce({ paymentUrl: bad })
      const { unmount } = wrap(<HomePanel rows={todoRows(railCase('parent-pending').facts, NOW)} registrations={railCase('parent-pending').facts.registrations!} now={NOW} />)
      fireEvent.click(screen.getAllByRole('button', { name: /^Pay now, / })[0])
      expect((await screen.findByRole('alert')).textContent).toContain('The payment page could not be opened.')
      unmount()
    }
    expect(assign).not.toHaveBeenCalled()
  })

  it('one guard covers both panels of the page: switching panels while a call is out starts no second checkout', async () => {
    let resolve!: (v: { paymentUrl: string }) => void
    payApi.payRegistration.mockReturnValue(new Promise((r) => { resolve = r }))
    const { rerender } = wrap(<RailPage {...pageProps('parent-pending')} />)
    fireEvent.click(screen.getAllByRole('button', { name: /^Pay now, / })[0])
    rerender(<MemoryRouter initialEntries={['/dashboard']}><RailPage {...pageProps('parent-pending', { current: 'registrations' })} /></MemoryRouter>)
    const others = screen.getAllByRole('button', { name: /Pay now, / })
    expect(others.every((b) => b.getAttribute('aria-disabled') === 'true')).toBe(true)
    fireEvent.click(others[0])
    expect(payApi.payRegistration).toHaveBeenCalledTimes(1)
    resolve({ paymentUrl: 'https://pay.example.test/c/9' })
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1))
  })

  it('does not go to the payment page when the page is gone before the call answers', async () => {
    let resolve!: (v: { paymentUrl: string }) => void
    payApi.payRegistration.mockReturnValue(new Promise((r) => { resolve = r }))
    const view = wrap(<RailPage {...pageProps('parent-pending')} />)
    fireEvent.click(screen.getAllByRole('button', { name: /^Pay now, / })[0])
    view.unmount()
    resolve({ paymentUrl: 'https://pay.example.test/c/10' })
    await Promise.resolve()
    await Promise.resolve()
    expect(assign).not.toHaveBeenCalled()
  })

  it('reads the entries again when the page comes back from memory, and not for an ordinary pageshow', async () => {
    const onRefresh = vi.fn()
    payApi.payRegistration.mockResolvedValue({ paymentUrl: 'https://pay.example.test/c/11' })
    wrap(<RailPage {...pageProps('parent-pending', { onRefresh })} />)
    fireEvent.click(screen.getAllByRole('button', { name: /^Pay now, / })[0])
    await waitFor(() => expect(assign).toHaveBeenCalled())
    act(() => { window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: false })) })
    expect(onRefresh).not.toHaveBeenCalled()
    act(() => { window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true })) })
    expect(onRefresh).toHaveBeenCalledTimes(1)
  })

  it('turns the buttons on again after about 10 seconds if the browser did not leave', async () => {
    vi.useFakeTimers()
    try {
      payApi.payRegistration.mockResolvedValue({ paymentUrl: 'https://pay.example.test/c/12' })
      home()
      fireEvent.click(screen.getAllByRole('button', { name: /^Pay now, / })[0])
      await act(async () => { await vi.advanceTimersByTimeAsync(50) })
      expect(assign).toHaveBeenCalledTimes(1)
      expect(screen.getAllByRole('button', { name: /Pay now, / })[0].getAttribute('aria-disabled')).toBe('true')
      await act(async () => { await vi.advanceTimersByTimeAsync(10_000) })
      for (const b of screen.getAllByRole('button', { name: /^Pay now( for \w+)?, / })) expect(b.getAttribute('aria-disabled')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  const pageshow = (persisted: boolean) => act(() => { window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted })) })
  const payButtons = () => screen.getAllByRole('button', { name: /^Pay now( for \w+)?, / })

  it('a second press after the 10 seconds goes to the same address and makes no second checkout', async () => {
    vi.useFakeTimers()
    try {
      payApi.payRegistration.mockResolvedValue({ paymentUrl: 'https://pay.example.test/c/20' })
      home()
      fireEvent.click(payButtons()[0])
      await act(async () => { await vi.advanceTimersByTimeAsync(10_050) })
      expect(assign).toHaveBeenCalledTimes(1)
      expect(payButtons()[0].getAttribute('aria-disabled')).toBeNull()
      fireEvent.click(payButtons()[0])
      expect(assign).toHaveBeenCalledTimes(2)
      expect(assign).toHaveBeenLastCalledWith('https://pay.example.test/c/20')
      expect(payApi.payRegistration).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('a press on another entry after the 10 seconds goes to that entry\'s own address, never the first one', async () => {
    vi.useFakeTimers()
    try {
      payApi.payRegistration.mockImplementation(async (id: string) => ({ paymentUrl: `https://pay.example.test/c/${id}` }))
      wrap(<RailPage {...pageProps('parent-pending', { current: 'registrations' })} />)
      const [a, b] = payButtons()
      const idA = a.getAttribute('data-registration-id')!
      const idB = b.getAttribute('data-registration-id')!
      expect(idA).not.toBe(idB)
      fireEvent.click(a)
      await act(async () => { await vi.advanceTimersByTimeAsync(10_050) })
      fireEvent.click(payButtons()[1])
      await act(async () => { await vi.advanceTimersByTimeAsync(50) })
      expect(payApi.payRegistration).toHaveBeenCalledTimes(2)
      expect(payApi.payRegistration).toHaveBeenLastCalledWith(idB)
      expect(assign).toHaveBeenLastCalledWith(`https://pay.example.test/c/${idB}`)
    } finally {
      vi.useRealTimers()
    }
  })

  it('a press after the stored address is older than 3 minutes asks again', async () => {
    vi.useFakeTimers()
    try {
      payApi.payRegistration.mockResolvedValueOnce({ paymentUrl: 'https://pay.example.test/c/30' })
      home()
      fireEvent.click(payButtons()[0])
      await act(async () => { await vi.advanceTimersByTimeAsync(10_050) })
      // Still under three minutes: the same address, no new call.
      await act(async () => { await vi.advanceTimersByTimeAsync(100_000) })
      fireEvent.click(payButtons()[0])
      expect(payApi.payRegistration).toHaveBeenCalledTimes(1)
      expect(assign).toHaveBeenLastCalledWith('https://pay.example.test/c/30')
      await act(async () => { await vi.advanceTimersByTimeAsync(10_050) })
      // Over three minutes since the first send.
      await act(async () => { await vi.advanceTimersByTimeAsync(100_000) })
      payApi.payRegistration.mockResolvedValueOnce({ paymentUrl: 'https://pay.example.test/c/31' })
      fireEvent.click(payButtons()[0])
      await act(async () => { await vi.advanceTimersByTimeAsync(50) })
      expect(payApi.payRegistration).toHaveBeenCalledTimes(2)
      expect(assign).toHaveBeenLastCalledWith('https://pay.example.test/c/31')
    } finally {
      vi.useRealTimers()
    }
  })

  it('a persisted pageshow clears the stored address', async () => {
    payApi.payRegistration.mockResolvedValueOnce({ paymentUrl: 'https://pay.example.test/c/32' })
    home()
    fireEvent.click(payButtons()[0])
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1))
    pageshow(true)
    payApi.payRegistration.mockResolvedValueOnce({ paymentUrl: 'https://pay.example.test/c/33' })
    fireEvent.click(payButtons()[0])
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(2))
    expect(payApi.payRegistration).toHaveBeenCalledTimes(2)
    expect(assign).toHaveBeenLastCalledWith('https://pay.example.test/c/33')
  })

  it('focus goes back to the pressed button after a click that gave it no focus (the page has it), without scrolling', async () => {
    const onRefresh = vi.fn(async () => {})
    payApi.payRegistration.mockResolvedValue({ paymentUrl: 'https://pay.example.test/c/34' })
    wrap(<RailPage {...pageProps('parent-pending', { onRefresh })} />)
    const first = payButtons()[0]
    const spy = vi.spyOn(first, 'focus')
    // Safari and Firefox on a Mac, iOS: a click does not focus the button.
    expect(document.activeElement).toBe(document.body)
    fireEvent.click(first)
    await waitFor(() => expect(assign).toHaveBeenCalled())
    pageshow(true)
    await waitFor(() => expect(document.activeElement).toBe(first))
    expect(spy).toHaveBeenCalledWith({ preventScroll: true })
  })

  it('does not move the focus if the person has moved it on since', async () => {
    const onRefresh = vi.fn(async () => {})
    payApi.payRegistration.mockResolvedValue({ paymentUrl: 'https://pay.example.test/c/35' })
    wrap(<RailPage {...pageProps('parent-pending', { onRefresh })} />)
    fireEvent.click(payButtons()[0])
    await waitFor(() => expect(assign).toHaveBeenCalled())
    const other = Array.from(document.querySelectorAll<HTMLElement>('a[href], button')).find((b) => !b.hasAttribute('data-registration-id'))!
    other.focus()
    pageshow(true)
    await waitFor(() => expect(onRefresh).toHaveBeenCalled())
    await Promise.resolve()
    expect(document.activeElement).toBe(other)
  })

  it('a return from memory with no payment started does nothing', async () => {
    const onRefresh = vi.fn()
    wrap(<RailPage {...pageProps('parent-pending', { onRefresh })} />)
    pageshow(true)
    await Promise.resolve()
    expect(onRefresh).not.toHaveBeenCalled()
  })

  it('after a payment was started a return refreshes quietly and the focus is not dropped to the page', async () => {
    const onRefresh = vi.fn(async () => {})
    payApi.payRegistration.mockResolvedValue({ paymentUrl: 'https://pay.example.test/c/21' })
    wrap(<RailPage {...pageProps('parent-pending', { onRefresh })} />)
    const first = payButtons()[0]
    first.focus()
    fireEvent.click(first)
    await waitFor(() => expect(assign).toHaveBeenCalled())
    // The browser drops the focus to the page when the document is restored.
    ;(document.activeElement as HTMLElement).blur()
    pageshow(true)
    expect(onRefresh).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(document.activeElement).toBe(first))
  })

  it('puts the focus on the item heading when the pressed button is gone after a return', async () => {
    const regs = pageProps('parent-pending').registrations
    const onRefresh = vi.fn(async () => { view.rerender(<MemoryRouter><RailPage {...pageProps('parent-pending', { onRefresh, registrations: [] })} /></MemoryRouter>) })
    payApi.payRegistration.mockResolvedValue({ paymentUrl: 'https://pay.example.test/c/23' })
    const view = wrap(<RailPage {...pageProps('parent-pending', { onRefresh, registrations: regs })} />)
    const first = payButtons()[0]
    first.focus()
    fireEvent.click(first)
    await waitFor(() => expect(assign).toHaveBeenCalled())
    ;(document.activeElement as HTMLElement).blur()
    pageshow(true)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 })))
  })

  it('when the 10 seconds come due while the page is hidden, the buttons come back when it is seen again', async () => {
    vi.useFakeTimers()
    const state = vi.spyOn(document, 'visibilityState', 'get')
    try {
      payApi.payRegistration.mockResolvedValue({ paymentUrl: 'https://pay.example.test/c/24' })
      home()
      fireEvent.click(payButtons()[0])
      await act(async () => { await vi.advanceTimersByTimeAsync(50) })
      state.mockReturnValue('hidden')
      await act(async () => { await vi.advanceTimersByTimeAsync(10_000) })
      expect(payButtons()[0].getAttribute('aria-disabled')).toBe('true')
      state.mockReturnValue('visible')
      act(() => { document.dispatchEvent(new Event('visibilitychange')) })
      for (const b of payButtons()) expect(b.getAttribute('aria-disabled')).toBeNull()
    } finally {
      state.mockRestore()
      vi.useRealTimers()
    }
  })

  it('drops an old failure alert on a return, and when its entry no longer owes a payment', async () => {
    payApi.payRegistration.mockRejectedValue(new Error('Down.'))
    const props = pageProps('parent-pending')
    const view = wrap(<RailPage {...props} />)
    fireEvent.click(payButtons()[0])
    await screen.findByRole('alert')
    // The entry is paid or withdrawn in the entries as they are now.
    view.rerender(<MemoryRouter><RailPage {...pageProps('parent-pending', { registrations: [] })} /></MemoryRouter>)
    expect(screen.queryByRole('alert')).toBeNull()
    view.rerender(<MemoryRouter><RailPage {...props} /></MemoryRouter>)
    await screen.findByRole('alert')
    pageshow(true)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('looks off while it is off: Pay now and Try again carry the aria-disabled styles', async () => {
    payApi.payRegistration.mockRejectedValue(new Error('Down.'))
    home()
    expect(payButtons()[0].className).toMatch(/aria-disabled:opacity-50/)
    expect(payButtons()[0].className).toMatch(/aria-disabled:cursor-not-allowed/)
    fireEvent.click(payButtons()[0])
    const again = await screen.findByRole('button', { name: /^Try again, / })
    expect(again.className).toMatch(/aria-disabled:opacity-50/)
    expect(again.className).toMatch(/aria-disabled:cursor-not-allowed/)
  })

  it('Registrations: a paid entry has no Pay now', () => {
    const regs = [reg({ id: 'p', tournamentName: 'Paid Open', date: '2026-12-20', playerName: 'R', memberId: 'm', paid: true })]
    wrap(<RegistrationsPanel registrations={regs} now={NOW} />)
    expect(screen.queryByRole('button', { name: /Pay now/ })).toBeNull()
  })
})

describe('Membership renewal', () => {
  it('sends Renew membership to the renew path, not the membership page', () => {
    const c = railCase('new-member')
    wrap(<MembershipPanel member={{ ...(c.facts.member as object), membership_status: 'expired', membership_expiry: '2026-03-31' } as never} />)
    expect(screen.getByRole('link', { name: 'Renew membership' }).getAttribute('href')).toBe('/renew')
  })
})
