// @vitest-environment jsdom
//
// The rail's panels and shell (decision 126, step 3), drawn from the rules'
// own fixtures (test/unit/fixtures/railPersonas.ts): Home with its To do and
// next event, Registrations 20 at a time, Membership, Family with its child
// row, and the shell's loading, failed and empty states, its names and counts
// for a screen reader, and where the focus goes. Every name is made up and no
// request leaves the test.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ApiRegistration } from '@/areas/registration/api'
import { DashboardRail } from '@/components/dashboard/rail/DashboardRail'
import { FamilyPanel } from '@/components/dashboard/rail/FamilyPanel'
import { HomePanel } from '@/components/dashboard/rail/HomePanel'
import { MembershipPanel } from '@/components/dashboard/rail/MembershipPanel'
import { RailPage, type RailPageProps } from '@/components/dashboard/rail/RailPage'
import { RegistrationsPanel } from '@/components/dashboard/rail/RegistrationsPanel'
import { railCounts, railGroups } from '@/components/dashboard/rail/railModel'
import { todoRows } from '@/components/dashboard/rail/todoRules'
import { navPersona } from './fixtures/navPersonas'
import { NOW, railCase, reg } from './fixtures/railPersonas'

const children = vi.hoisted(() => ({ list: [] as unknown[], fail: false }))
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
})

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
  it('draws the hero with one gold button and Pay now to the event page, then outline rows', () => {
    const c = railCase('parent-pending')
    wrap(<HomePanel rows={todoRows(c.facts, NOW)} registrations={c.facts.registrations!} now={NOW} />)
    const todo = screen.getByRole('region', { name: 'To do' })
    const pay = [
      ...within(todo).getAllByRole('link', { name: /^Pay now, / }),
      ...within(todo).getAllByRole('link', { name: /^Pay now for \w+, / }),
    ]
    expect(pay).toHaveLength(2)
    // The second row names whom it is for on the button itself, not only in its spoken name.
    expect(pay[1].textContent).toMatch(/^Pay now for \w+$/)
    expect(pay[0].getAttribute('href')).toMatch(/^\/tournaments\//)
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
    // With nothing waiting, the gold button is the next event's.
    expect(screen.getByRole('link', { name: /View event/ }).className).toContain('bg-lca-gold')
  })

  it('says one calm line with nothing waiting, and Browse tournaments (gold) with no event', () => {
    wrap(<HomePanel rows={[]} registrations={[]} now={NOW} />)
    expect(screen.getByText(/Nothing is waiting on you/)).toBeTruthy()
    expect(screen.getByText('Nothing coming up yet')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Browse tournaments' }).className).toContain('bg-lca-gold')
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
