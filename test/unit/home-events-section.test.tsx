// @vitest-environment jsdom
//
// The homepage's event list and side panel (build spec 5.4) drawn in jsdom: the heading row, the filter chips,
// the rows with their dates and links, the empty state, and the cards each width shows. The switch is read
// where the old list hands over (UpcomingList); the section itself always draws.
import './holdChampionsPageOff'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiChampion } from '@/areas/events/api'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'

const flags = vi.hoisted(() => ({ homeSidePanel: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, get homeSidePanel() { return flags.homeSidePanel } } }
})

const { HomeEventsSection, UpcomingList } = await import('@/components/home/UpcomingList')

// The clock is held, so the year a date carries (only when it is not the current year) never depends on the day the test runs.
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-11T15:00:00Z')) })
afterEach(() => { cleanup(); vi.useRealTimers() })

const base = { organizer: null, venue: null, rating_system: null, eligibility: null, contact: null, link: null }
const lca = (id: string, name: string, start: string, end: string | null = null, extra: Partial<UnifiedTournament> = {}): UnifiedTournament =>
  ({ ...base, id, name, start_date: start, end_date: end, city: 'New Orleans', state: 'LA', is_lca: 1, source: 'lca', registration_status: 'open', status: 'upcoming', sections: [], ...extra })
const partner = (id: string, name: string, start: string, city = 'Lafayette'): UnifiedTournament =>
  ({ ...base, id, name, start_date: start, end_date: null, city, state: 'LA', is_lca: 0, source: 'clearinghouse', link: `https://example.org/${id}`, sections: [] })

const EVENTS = [
  lca('a', 'Fixture Memorial Open', '2027-01-16', '2027-01-18'),
  lca('b', 'Blitz at the Fixture Memorial', '2027-01-17'),
  lca('c', 'Fixture Memorial Scholastic', '2027-01-17'),
  partner('d', 'Fixture Youth January Meet', '2027-01-23'),
  partner('e', 'Fixture March Meet', '2027-03-20', 'Baton Rouge'),
]
const CHAMPIONS: ApiChampion[] = [{ id: 'c1', year: 2026, title: 'T', champion: 'Pat Example', notes: null, tournament_id: null, tournament_name: null, kind: 'state', photo_url: null }]
const CLUBS = [
  { id: 'x', name: 'Fixture Slidell Club', meeting_schedule: 'Fridays 7:00 PM' },
  { id: 'y', name: 'Fixture Baton Rouge Club', meeting_schedule: 'Saturdays 10:00 AM' },
]
const FRIDAY = new Date('2026-12-11T15:00:00Z')

const draw = (props: Partial<Parameters<typeof HomeEventsSection>[0]> = {}) =>
  render(<MemoryRouter><HomeEventsSection events={EVENTS} clubs={CLUBS} champions={CHAMPIONS} loading={false} now={FRIDAY} width={1440} {...props} /></MemoryRouter>)

describe('the list', () => {
  it('has the heading row with the count and months, and All tournaments', () => {
    draw()
    expect(screen.getByRole('heading', { level: 2, name: 'Coming up' })).toBeTruthy()
    expect(screen.getByText('5 events · January to March 2027')).toBeTruthy()
    expect(screen.getByRole('link', { name: /All tournaments/ }).getAttribute('href')).toBe('/tournaments')
  })

  it('draws a row for each event with its dates, place, tags and links', () => {
    draw()
    const rows = screen.getAllByRole('heading', { level: 3 }).filter((h) => EVENTS.some((e) => e.name === h.textContent))
    expect(rows.map((h) => h.textContent)).toEqual(EVENTS.map((e) => e.name))
    expect(screen.getByText('Sat, Jan 16 to Mon, Jan 18, 2027 · New Orleans')).toBeTruthy()
    expect(screen.getAllByText('Sun, Jan 17, 2027 · New Orleans', { selector: 'p' })).toHaveLength(2)
    const open = screen.getByRole('link', { name: 'Details for Fixture Memorial Open' })
    expect(open.getAttribute('href')).toBe('/tournaments/a')
    const partnerLink = screen.getByRole('link', { name: /Details for Fixture Youth January Meet/ })
    expect(partnerLink.getAttribute('href')).toBe('https://example.org/d')
    expect(partnerLink.getAttribute('target')).toBe('_blank')
    expect(screen.getAllByRole('button', { name: /Add to calendar for / })).toHaveLength(5)
    expect(screen.getByText('Blitz')).toBeTruthy()
    expect(screen.getAllByText('Scholastic').length).toBeGreaterThan(0)
  })

  it('shows the date block as month, day and weekday, with a range for a long event', () => {
    draw()
    const blocks = document.querySelectorAll('[data-slot="home-date-block"]')
    expect(blocks.length).toBeGreaterThanOrEqual(5)
    const range = document.querySelector('[data-range]')!
    expect(range.textContent).toContain('Sat, Jan 16 to Mon, Jan 18')
    expect(range.querySelectorAll('time')).toHaveLength(2)
  })

  it('keeps a Louisiana only, upcoming only list', () => {
    draw({ events: [...EVENTS, { ...partner('tx', 'Out of state Open', '2027-01-20'), state: 'TX' }, lca('old', 'Old event', '2026-11-01'), lca('done', 'Done', '2027-01-02', null, { status: 'completed' })] })
    expect(screen.queryByText('Out of state Open')).toBeNull()
    expect(screen.queryByText('Old event')).toBeNull()
    expect(screen.queryByText('Done')).toBeNull()
  })
})

describe('the filter chips', () => {
  const names = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent).filter((t) => EVENTS.some((e) => e.name === t))

  it('start on All, and say which is pressed', () => {
    draw()
    const group = screen.getByRole('group', { name: 'Filter events' })
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['All', 'Scholastic', 'LCA events', 'Partner events', 'Near me'])
    expect(within(group).getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe('true')
    expect(within(group).getByRole('button', { name: 'LCA events' }).getAttribute('aria-pressed')).toBe('false')
  })

  it('filter in place', () => {
    draw()
    const group = screen.getByRole('group', { name: 'Filter events' })
    fireEvent.click(within(group).getByRole('button', { name: 'LCA events' }))
    expect(names()).toEqual(['Fixture Memorial Open', 'Blitz at the Fixture Memorial', 'Fixture Memorial Scholastic'])
    fireEvent.click(within(group).getByRole('button', { name: 'Partner events' }))
    expect(names()).toEqual(['Fixture Youth January Meet', 'Fixture March Meet'])
    fireEvent.click(within(group).getByRole('button', { name: 'Scholastic' }))
    expect(names()).toEqual(['Fixture Memorial Scholastic', 'Fixture Youth January Meet'])
    expect(within(group).getByRole('button', { name: 'Scholastic' }).getAttribute('aria-pressed')).toBe('true')
    expect(within(group).getByRole('button', { name: 'Partner events' }).getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(within(group).getByRole('button', { name: 'All' }))
    expect(names()).toHaveLength(5)
  })

  it('Near me asks for the location once and, when it is refused, says every event is shown', () => {
    const getCurrentPosition = vi.fn((_ok: unknown, fail: () => void) => fail())
    Object.defineProperty(globalThis.navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true })
    draw()
    const group = screen.getByRole('group', { name: 'Filter events' })
    fireEvent.click(within(group).getByRole('button', { name: 'Near me' }))
    fireEvent.click(within(group).getByRole('button', { name: 'All' }))
    fireEvent.click(within(group).getByRole('button', { name: 'Near me' }))
    expect(getCurrentPosition).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Your location is not available, so every event is shown.')).toBeTruthy()
    expect(names()).toHaveLength(5)
  })

  it('a filter with nothing says so and offers all events', () => {
    draw({ events: [lca('a', 'Fixture Memorial Open', '2027-01-16')] })
    fireEvent.click(screen.getByRole('button', { name: 'Partner events' }))
    expect(screen.getByText(/Nothing matches this filter right now\./)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Show all events' }))
    expect(screen.getByText('Fixture Memorial Open')).toBeTruthy()
  })
})

describe('the empty calendar', () => {
  it('says so and shows the calendar card once', () => {
    draw({ events: [] })
    expect(screen.getByText('Nothing on the calendar right now.')).toBeTruthy()
    expect(screen.getAllByText('Add the LCA calendar to your phone')).toHaveLength(1)
    expect(screen.queryByRole('group', { name: 'Filter events' })).toBeNull()
    expect(screen.getByText(/No tournaments on Dec 12 and 13/)).toBeTruthy()
  })

  it('shows nothing of the list or panel while loading', () => {
    draw({ events: [], loading: true })
    expect(screen.queryByText('Nothing on the calendar right now.')).toBeNull()
    expect(document.querySelector('[data-side-card]')).toBeNull()
  })
})

describe('the cards by width', () => {
  const cards = () => [...document.querySelectorAll('[data-side-card]')].map((c) => c.querySelector('p')?.textContent)

  it('four at 1440, three at 1200, two at 820 and one at 390', () => {
    draw({ width: 1440 })
    expect(cards()).toHaveLength(4)
    cleanup(); draw({ width: 1200 })
    expect(cards()).toHaveLength(3)
    cleanup(); draw({ width: 820 })
    expect(cards()).toHaveLength(2)
    cleanup(); draw({ width: 390 })
    expect(cards()).toEqual(['This weekend'])
  })

  it('on a Friday with no weekend tournament lists the clubs that meet and the next tournament', () => {
    draw()
    expect(screen.getByText('No tournaments on Dec 12 and 13, but clubs meet')).toBeTruthy()
    expect(screen.getByText('Fixture Slidell Club')).toBeTruthy()
    expect(screen.getByText('Tonight, 7:00 PM')).toBeTruthy()
    expect(screen.getByText('Sat, 10:00 AM')).toBeTruthy()
    expect(screen.getByText('Next tournament: Sat, Jan 16, 2027 in New Orleans')).toBeTruthy()
  })

  it('the calendar card links the webcal feed and the organizers card goes to Run a tournament', () => {
    draw({ width: 1440 })
    expect(screen.getByRole('link', { name: 'Subscribe' }).getAttribute('href')).toMatch(/^webcal:\/\/.+\/api\/events\/feed$/)
    expect(screen.getByRole('link', { name: 'Add your tournament →' }).getAttribute('href')).toBe('/run-a-tournament')
  })

  it('a week with a tournament names it, the days and the others that weekend', () => {
    draw({ now: new Date('2027-01-14T18:00:00Z'), width: 1440 })
    const card = screen.getByRole('region', { name: 'Fixture Memorial Open' })
    expect(within(card).getByText('Sat to Mon · New Orleans')).toBeTruthy()
    expect(within(card).getByText('Blitz at the Fixture Memorial')).toBeTruthy()
    expect(within(card).getByRole('link', { name: 'See the weekend →' }).getAttribute('href')).toBe('/tournaments?when=weekend')
  })

  it('shows Entries close soon second while an LCA event closes within 7 days', () => {
    draw({ events: [lca('w', 'Fixture Winter Classic', '2026-12-19', '2026-12-20', { registration_closes_at: '2026-12-17 23:59' }), ...EVENTS], now: new Date('2026-12-14T18:00:00Z'), width: 1440 })
    expect(cards().slice(0, 2)).toEqual(['This weekend', 'Entries close soon'])
    expect(screen.getByText('Entries close Thursday at midnight')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Enter now/ }).getAttribute('href')).toBe('/tournaments/w')
  })

  it('the scholastic card names the next scholastic event and the one after, and the champion card the newest champion', () => {
    draw({ width: 1440, now: new Date('2026-12-12T18:00:00Z') }) // day 346: the scholastic card
    expect(screen.getByText('Then: Fixture Youth January Meet, Sat, Jan 23, 2027')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'All scholastic events →' }).getAttribute('href')).toBe('/tournaments?type=scholastic')
    cleanup()
    draw({ width: 1440, now: new Date('2026-12-11T18:00:00Z') }) // day 345: the champion card
    expect(screen.getByText('2026 Louisiana State Champion')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Champions since 1915 →' }).getAttribute('href')).toBe('/about/champions')
  })
})

describe('the switch', () => {
  it('UpcomingList keeps the old list while homeSidePanel is off, and hands over while it is on', () => {
    flags.homeSidePanel = false
    render(<MemoryRouter><UpcomingList rows={[]} loading={false} data={{ events: EVENTS, clubs: CLUBS, champions: CHAMPIONS }} /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: 'Upcoming in Louisiana' })).toBeTruthy()
    cleanup()
    flags.homeSidePanel = true
    render(<MemoryRouter><UpcomingList rows={[]} loading={false} data={{ events: EVENTS, clubs: CLUBS, champions: CHAMPIONS }} /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: 'Coming up' })).toBeTruthy()
  })

  it('keeps the old list when no data is given, even with the switch on', () => {
    flags.homeSidePanel = true
    render(<MemoryRouter><UpcomingList rows={[]} loading={false} /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: 'Upcoming in Louisiana' })).toBeTruthy()
  })
})
