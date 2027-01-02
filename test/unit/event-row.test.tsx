// @vitest-environment jsdom
//
// The shared event row (eventRow, work list entry W24): the date tile with the month first, the name with its text tags, the one
// line with the town and who runs it, and one action. A partner event gets the outline "Register" button with the outside arrow
// and a screen reader line saying it opens the organizer's site in a new tab; an LCA event gets the gold button. No colored dot
// and no legend. Dates are written one way. With the switch off every page draws what it drew. The data is made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ features: {} as Record<string, boolean> }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  state.features = { ...real.DECLARED_SWITCHES }
  return { ...real, FEATURES: state.features }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))

import { DateBlock } from '@/components/DateBlock'
import { EventRow } from '@/components/EventRow'
import { LighterEvents } from '@/components/home/LighterEvents'
import { AgendaList } from '@/areas/events/components/AgendaList'
import { ListView } from '@/areas/events/components/discovery/ListView'
import { ScholasticParentsRow, ScholasticTodayRow } from '@/areas/events/components/ScholasticEventRows'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import type { EventRow as EventRowData } from '@domain/contracts'

beforeEach(() => { state.features.eventRow = true })
afterEach(cleanup)

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)
const wrap = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>)

const PARTNER = { id: 'p1', source: 'clearinghouse', is_lca: 0, name: 'Sample Winter Open', start_date: '2027-01-16', end_date: '2027-01-18', organizer: 'Sample Chess Club', city: 'New Orleans', state: 'LA', venue: null, link: 'https://example.test/winter', sections: [], registration_status: null, status: 'upcoming' } as unknown as UnifiedTournament
const LCA = { id: 'l1', source: 'lca', is_lca: 1, name: 'Invitational Qualifier', start_date: '2027-02-27', end_date: null, organizer: null, city: 'Baton Rouge', state: 'LA', venue: null, link: null, sections: [], registration_status: 'closed', status: 'upcoming' } as unknown as UnifiedTournament
const LCA_OPEN = { ...LCA, id: 'l2', name: 'Louisiana Sample Pro-Am', start_date: '2027-03-13', city: 'Hammond', registration_status: 'open' } as unknown as UnifiedTournament

// A day is written without its year only in that year in Louisiana, so the clock is held in December 2026: the days of
// 2027 carry theirs.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-14T18:00:00Z'))
})
afterEach(() => { vi.useRealTimers() })

describe('the date tile with the month first', () => {
  it('writes one day as month, day and weekday, and says it in words once', () => {
    const { container } = render(<DateBlock monthFirst value="2027-01-23" />)
    const time = container.querySelector('time')!
    expect(time.getAttribute('datetime')).toBe('2027-01-23')
    expect(time.querySelector('.sr-only')!.textContent).toBe('Sat, Jan 23, 2027')
    expect(Array.from(time.querySelectorAll('[aria-hidden="true"]')).map((n) => n.textContent)).toEqual(['Jan', '23', 'Sat', '2027'])
  })

  // The dash of a range is drawn by CSS, so the page's text holds none; a screen reader hears the words.
  it('writes a range on one line and says "Sat, Jan 16 to Mon, Jan 18, 2027"', () => {
    const { container } = render(<DateBlock monthFirst value="2027-01-16" endValue="2027-01-18" />)
    const tile = container.querySelector('[data-range]')!
    expect(tile.querySelector('.sr-only')!.textContent).toBe('Sat, Jan 16 to Mon, Jan 18, 2027')
    expect(Array.from(tile.querySelectorAll('time')).map((t) => t.getAttribute('datetime'))).toEqual(['2027-01-16', '2027-01-18'])
    expect(Array.from(tile.querySelectorAll('[aria-hidden="true"]')).map((n) => n.textContent)).toEqual(['Jan', '1618', 'SatMon', '2027'])
  })

  it('is one width for a day and for a range, so the rows of a list line up', () => {
    const day = render(<DateBlock monthFirst value="2027-01-23" />).container.querySelector('[data-slot="date-block"]')!
    const range = render(<DateBlock monthFirst value="2027-01-30" endValue="2027-02-01" />).container.querySelector('[data-slot="date-block"]')!
    expect(day.className.split(' ')).toContain('w-20')
    expect(range.className).toBe(day.className)
  })

  it('names both months for a range over a month end, and both years over New Year\'s', () => {
    const month = render(<DateBlock monthFirst value="2027-03-30" endValue="2027-04-02" />)
    expect(Array.from(month.container.querySelectorAll('[aria-hidden="true"]')).map((n) => n.textContent).slice(0, 2)).toEqual(['MarApr', '302'])
    cleanup()
    const year = render(<DateBlock monthFirst value="2026-12-30" endValue="2027-01-02" />)
    expect(year.container.querySelector('.sr-only')!.textContent).toBe('Wed, Dec 30, 2026 to Sat, Jan 2, 2027')
  })

  it('is not drawn unless asked: the stacked tile of the other lists is unchanged', () => {
    const { container } = render(<DateBlock value="2027-01-23" />)
    expect(Array.from(container.querySelectorAll('[aria-hidden="true"]')).map((n) => n.textContent)).toEqual(['Sat', '23', 'Jan'])
  })
})

describe('the row', () => {
  it('draws a partner event: the town and who runs it, an outline Register with the arrow, and the new tab said in words', () => {
    wrap(<EventRow name="Sample Winter Open" start="2027-01-16" end="2027-01-18" lca={false} meta={['New Orleans', 'Run by Sample Chess Club']} action={{ href: 'https://example.test/winter', external: true, label: 'Register' }} />)
    expect(screen.getByText('New Orleans · Run by Sample Chess Club')).toBeTruthy()
    const link = screen.getByRole('link', { name: "Register for Sample Winter Open, opens the organizer's site in a new tab" })
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    expect(link.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true')
    expect(link.className).not.toMatch(/bg-lca-gold/)
    expect(screen.queryByText('Run by LCA')).toBeNull()
  })

  it('draws an LCA event: the "Run by LCA" text tag and the gold button to a page of this site', () => {
    wrap(<EventRow name="Invitational Qualifier" start="2027-02-27" lca meta={['Baton Rouge']} tags={['Scholastic']} action={{ href: '/tournaments/l1', external: false, label: 'Details' }} />)
    expect(screen.getByText('Run by LCA')).toBeTruthy()
    expect(screen.getByText('Scholastic')).toBeTruthy()
    const link = screen.getByRole('link', { name: 'Details for Invitational Qualifier' })
    expect(link.getAttribute('href')).toBe('/tournaments/l1')
    expect(link.getAttribute('target')).toBeNull()
    expect(link.className).toMatch(/bg-lca-gold/)
  })

  it('makes every control at least 44 pixels high and draws no dot', () => {
    const { container } = wrap(<EventRow name="X" start="2027-01-16" lca={false} meta={['Town']} action={{ href: 'https://example.test', external: true, label: 'Register' }} onSelect={() => {}} />)
    for (const control of container.querySelectorAll('a, button')) expect(control.className + ' ' + (control.closest('a, button')?.className ?? '')).toMatch(/h-11|min-h-11/)
    expect(container.querySelector('.rounded-full.size-2, .size-1\\.5')).toBeNull()
  })

  it('leaves out a missing action and empty pieces of the line', () => {
    const { container } = wrap(<EventRow name="X" start="2027-01-16" lca={false} meta={['Town', null, undefined, false]} action={null} />)
    expect(screen.getByText('Town')).toBeTruthy()
    expect(container.querySelector('a, button')).toBeNull()
  })

  it('picks a row that selects, with the action still its own link', () => {
    const onSelect = vi.fn()
    wrap(<EventRow name="Sample Winter Open" start="2027-01-16" lca={false} meta={[]} action={{ href: 'https://example.test', external: true, label: 'Register' }} onSelect={onSelect} selected rowKey="k" />)
    const pick = screen.getByRole('button')
    expect(pick.getAttribute('aria-current')).toBe('true')
    fireEvent.click(pick)
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(within(pick).queryByRole('link')).toBeNull()
  })
})

describe('the pages that draw it', () => {
  const EVENTS = [
    { ...PARTNER, start_date: day(9), end_date: day(11) },
    { ...LCA_OPEN, start_date: day(20) },
  ] as UnifiedTournament[]

  it('Home: the lighter list shows both kinds of event in the one row (fetched on first use), and the old row with the switch off', async () => {
    const { container, unmount } = wrap(<LighterEvents events={EVENTS} clubs={[]} loading={false} />)
    await waitFor(() => expect(container.querySelectorAll('[data-slot="event-row"]')).toHaveLength(2))
    expect(screen.getByRole('link', { name: /^Register on organizer's site for Sample Winter Open, opens the organizer's site in a new tab/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Register for Louisiana Sample Pro-Am' }).className).toMatch(/bg-lca-gold/)
    unmount()
    state.features.eventRow = false
    const off = wrap(<LighterEvents events={EVENTS} clubs={[]} loading={false} />)
    expect(off.container.querySelector('[data-slot="event-row"]')).toBeNull()
    expect(screen.getAllByText(/^Details/).length).toBeGreaterThan(0)
  })

  it('Tournaments (the live list): rows select, an LCA event closed to entries says Details, and no dot or legend colors the name', () => {
    const picked = vi.fn()
    const { container } = wrap(<AgendaList tournaments={[PARTNER, LCA, LCA_OPEN]} selectedKey={null} onSelect={picked} />)
    expect(container.querySelectorAll('[data-slot="event-row"]')).toHaveLength(3)
    expect(screen.getByRole('link', { name: 'Details for Invitational Qualifier' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Register for Louisiana Sample Pro-Am' })).toBeTruthy()
    expect(container.querySelector('[style*="background-color"]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Sample Winter Open/ }))
    expect(picked).toHaveBeenCalledWith(PARTNER)
  })

  it('Tournaments (the built list): a partner row goes out to the organizer, an LCA row to its page, and the row still opens in place', () => {
    const row = (over: Partial<EventRowData>) => ({ id: 'e', slug: 'e', name: 'N', start_date: '2027-01-16', end_date: null, city: 'New Orleans', state: 'LA', venue: null, type: 'classical', rating_system: null, eligibility: null, organizer: 'Sample Chess Club', status: 'listed', external_url: 'https://example.test/x', source: 'partner', ...over }) as EventRowData
    const rows = [
      row({ id: 'p', slug: 'sample-open', name: 'Sample Open', type: 'blitz' }),
      row({ id: 'l', slug: 'lca-open', name: 'LCA Open', source: 'lca', organizer: null, status: 'open', external_url: null, registered_count: 4, capacity: 20, price_now: 25, price_next: null, next_price_change: null } as Partial<EventRowData>),
    ]
    const select = vi.fn()
    // Beside a pane each row keeps its own way out.
    const beside = wrap(<ListView rows={rows} selectedKey={null} onSelect={select} groupBy="none" />)
    expect(screen.getByRole('link', { name: /^Register on organizer's site for Sample Open, opens the organizer's site in a new tab/ }).getAttribute('href')).toBe('https://example.test/x')
    expect(screen.getByRole('link', { name: 'Register for LCA Open' }).getAttribute('href')).toBe('/tournaments/l')
    beside.unmount()
    // Opened in place (a phone), a row is one button, and its way out is in what it opens.
    wrap(<ListView rows={rows} selectedKey="sample-open" onSelect={select} groupBy="none" renderOpen={(r, id) => <p id={id}>{`Open: ${r.name}`}</p>} />)
    expect(screen.getByText('Blitz')).toBeTruthy()
    expect(screen.getByText('Open: Sample Open')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Sample Open/ }).getAttribute('aria-expanded')).toBe('true')
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('4 of 20 registered')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /LCA Open/ }))
    expect(select).toHaveBeenCalledTimes(1)
  })

  it('Scholastic: both pages draw it, without the redundant "Scholastic" tag, and keep the status and places left', () => {
    const lca = { ...LCA_OPEN, entry_fee: 25, max_players: 40, registered_count: 12 } as unknown as UnifiedTournament
    const parents = wrap(<ul><ScholasticParentsRow t={lca} /><ScholasticParentsRow t={PARTNER} /></ul>)
    expect(parents.container.querySelectorAll('[data-slot="event-row"]')).toHaveLength(2)
    expect(screen.getByText('Run by LCA')).toBeTruthy()
    expect(screen.queryByText('Scholastic')).toBeNull()
    expect(screen.getByText('$25 entry', { exact: false })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Register on organizer's site for Sample Winter Open/ })).toBeTruthy()
    cleanup()
    wrap(<ScholasticTodayRow t={{ ...PARTNER, sections: [{ name: 'K-5' }] } as unknown as UnifiedTournament} />)
    expect(screen.getByText('K-5')).toBeTruthy()
    expect(screen.getByText('New Orleans · Run by Sample Chess Club')).toBeTruthy()
  })
})
