// @vitest-environment jsdom
//
// The new Tournaments page on a phone (W21): the header counts what is coming up, the
// controls are one row (List, Calendar, Map and one Filters button with its count), a row
// opens in place with one button and closes with the same tap, the address keeps the open
// row, and the Calendar lists the chosen day's events under the month. A stand-in for
// matchMedia says the window is a phone. No request leaves the test; every name is made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EventRow } from '@domain/contracts'

const calls = vi.hoisted(() => ({ queries: [] as string[], fail: 0, empty: false, results: false, finished: false }))
// Admin's Site settings word for the Results button: off until an admin turns it on.
vi.mock('@/lib/siteSettings', () => ({ useResultsButton: () => calls.results }))
vi.mock('@/areas/events/api', () => ({
  getEvents: vi.fn(async (query: string) => {
    calls.queries.push(query)
    if (calls.fail > 0) { calls.fail -= 1; throw new Error('Network down') }
    return { events: calls.empty ? [] : calls.finished ? [{ ...ROWS[0], id: 'done', slug: 'done', name: 'Done Today', start_date: '2026-10-08', status: 'completed' }, ...ROWS] : ROWS, today: '2026-10-08' }
  }),
  // The older feed, read only for the states the list's own answer leaves out.
  getClearinghouse: vi.fn(async () => ({ tournaments: FEED })),
}))
vi.mock('@/components/auth/useFinishProfileFirst', () => ({ useFinishProfileFirst: () => ({ first: () => false, refused: () => false }) }))
vi.mock('@/areas/registration', () => ({ RegistrationReminderButton: () => <button type="button">Remind me when it opens</button> }))
vi.mock('@/areas/events/components/TournamentMap', () => ({
  default: ({ tournaments, details }: { tournaments: unknown[]; details: React.ReactNode }) => <div data-testid="map">{tournaments.length} pins{details}</div>,
}))

const lca = (over: Partial<Extract<EventRow, { source: 'lca' }>>): EventRow => ({
  source: 'lca', id: 'fall-open', slug: 'fall-open', name: 'Fall Open', start_date: '2026-10-24', end_date: '2026-10-25', city: 'Kenner', state: 'LA', venue: 'Example Hall',
  type: 'classical', rating_system: 'US Chess', eligibility: null, organizer: 'Example Chess Club', status: 'open', external_url: null,
  registered_count: 23, capacity: 60, price_now: 30, price_next: 40, next_price_change: '2026-10-20', ...over,
})
const partner = (over: Partial<Extract<EventRow, { source: 'partner' }>>): EventRow => ({
  source: 'partner', id: 'lafayette-open-2026-11-07', slug: 'lafayette-open-2026-11-07', name: 'Lafayette Open', start_date: '2026-11-07', end_date: null, city: 'Lafayette', state: 'LA',
  venue: null, type: 'classical', rating_system: 'US Chess', eligibility: null, organizer: 'Example Partner Club', status: 'listed', external_url: 'https://partner.example.org/entry', ...over,
})
const ROWS: EventRow[] = [
  lca({}),
  lca({ id: 'winter-quick', slug: 'winter-quick', name: 'Winter Quick', start_date: '2026-11-14', end_date: null, type: 'quick', status: 'announced', registered_count: 0, capacity: null, price_now: 20, price_next: null, next_price_change: null }),
  partner({}),
  partner({ id: 'gulfport-2026-12-05', slug: 'gulfport-2026-12-05', name: 'Gulfport Open', start_date: '2026-12-05', city: 'Gulfport', state: 'MS', external_url: null }),
]

const FEED = [
  { id: 'pensacola-open', name: 'Pensacola Open', start_date: '2026-11-21', end_date: null, organizer: 'Example Florida Club', city: 'Pensacola', state: 'FL', venue: null, rating_system: 'USCF', eligibility: null, contact: null, link: 'https://florida.example.org/entry', is_lca: 0, source: 'clearinghouse' },
  // Mississippi is in the list's own answer already, so the feed's copy is not drawn twice.
  { id: 'gulfport-2026-12-05', name: 'Gulfport Open', start_date: '2026-12-05', end_date: null, organizer: null, city: 'Gulfport', state: 'MS', venue: null, rating_system: null, eligibility: null, contact: null, link: null, is_lca: 0, source: 'clearinghouse' },
]

const { EventsDiscovery } = await import('@/areas/events/components/discovery/EventsDiscovery')

function Where() {
  const l = useLocation()
  return <output data-testid="where">{l.pathname}{l.search}</output>
}
const open = (entry = '/tournaments') => render(<MemoryRouter initialEntries={[entry]}><EventsDiscovery /><Where /></MemoryRouter>)
const where = () => screen.getByTestId('where').textContent

beforeEach(() => {
  calls.queries.length = 0; calls.fail = 0; calls.empty = false; calls.results = false; calls.finished = false
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('max-width: 639'), media: query, addEventListener: () => {}, removeEventListener: () => {},
  }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('the new Tournaments page on a phone', () => {
  it('does not count an event that is already finished as coming up', async () => {
    calls.finished = true
    open()
    await screen.findByText('Done Today')
    expect(document.querySelector('[data-slot="tournaments-count"]')?.textContent).toBe('3 coming up in Louisiana')
  })

  it('says how many are coming up in the header, with no State champions link', async () => {
    open()
    await screen.findByRole('heading', { level: 2, name: /October 2026/ })
    expect(document.querySelector('[data-slot="tournaments-count"]')?.textContent).toBe('3 coming up in Louisiana')
    expect(screen.queryByRole('link', { name: /State champions/ })).toBeNull()
  })

  it('has one control row: List, Calendar and Map with their words, and a Filters button that counts', async () => {
    open('/tournaments?type=quick')
    await screen.findByRole('button', { name: 'List' })
    expect(screen.getByRole('button', { name: 'Calendar' }).textContent).toBe('Calendar')
    expect(screen.getByRole('button', { name: 'Map' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Table$/ }).className).toContain('max-sm:hidden')
    const filters = screen.getByRole('button', { name: /^Filters/ })
    expect(filters.textContent).toContain('Filters (1)')
    // The search box is in the panel the button opens.
    const panel = document.getElementById('filter-menus') as HTMLElement
    expect(panel.hidden).toBe(true)
    expect(within(panel).getByRole('searchbox', { hidden: true })).toBeTruthy()
    fireEvent.click(filters)
    expect(panel.hidden).toBe(false)
    expect(filters.getAttribute('aria-expanded')).toBe('true')
    expect(within(panel).getByRole('button', { name: /^Show \d+ tournaments?$/ })).toBeTruthy()
  })

  it('does not count Louisiana, how the page opens, as a filter set', async () => {
    open()
    const filters = await screen.findByRole('button', { name: /^Filters/ })
    expect(filters.textContent?.trim()).toBe('Filters')
    cleanup()
    open('/tournaments?state=MS&q=open')
    expect((await screen.findByRole('button', { name: /^Filters/ })).textContent).toContain('Filters (2)')
  })

  it('opens a row in place with one button, one row at a time, and the same tap closes it', async () => {
    open()
    const fall = await screen.findByRole('button', { name: /Fall Open/ })
    expect(fall.getAttribute('aria-expanded')).toBe('false')
    // A closed row is one button with a chevron; Register is only in what it opens.
    expect(fall.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    expect(within(fall.closest('li')!).queryByRole('link')).toBeNull()
    fireEvent.click(fall)
    expect(where()).toContain('event=fall-open')
    expect(fall.getAttribute('aria-expanded')).toBe('true')
    const details = document.getElementById(fall.getAttribute('aria-controls') as string) as HTMLElement
    expect(within(details).getByText('Example Hall, Kenner')).toBeTruthy()
    expect(within(details).getByText('Example Chess Club')).toBeTruthy()
    expect(within(details).getAllByRole('link').map((a) => a.textContent)).toEqual(['Register'])
    // No pane or drawer is drawn.
    expect(screen.queryByRole('complementary')).toBeNull()

    const lafayette = screen.getByRole('button', { name: /Lafayette Open/ })
    fireEvent.click(lafayette)
    expect(fall.getAttribute('aria-expanded')).toBe('false')
    expect(document.querySelectorAll('[data-slot="row-details"]')).toHaveLength(1)
    const partnerDetails = document.querySelector('[data-slot="row-details"]') as HTMLElement
    const button = within(partnerDetails).getByRole('link', { name: /Register on organizer's site/ })
    expect(button.getAttribute('href')).toBe('https://partner.example.org/entry')
    expect(button.getAttribute('target')).toBe('_blank')
    expect(within(partnerDetails).getByText('Opens partner.example.org in a new tab.')).toBeTruthy()
    // Its page on this site, the calendar file and Share, as in the preview on a wider screen.
    expect(within(partnerDetails).getByRole('link', { name: 'Full event page' }).getAttribute('href')).toBe('/tournaments/p/lafayette-open-2026-11-07')
    expect(within(partnerDetails).getByRole('button', { name: 'Add to calendar' })).toBeTruthy()
    expect(within(partnerDetails).getByRole('button', { name: 'Share' })).toBeTruthy()

    fireEvent.click(lafayette)
    expect(document.querySelectorAll('[data-slot="row-details"]')).toHaveLength(0)
    expect(where()).not.toContain('event=')
  })

  it('opens the row a shared address names', async () => {
    open('/tournaments?event=winter-quick')
    const winter = await screen.findByRole('button', { name: /Winter Quick/ })
    await waitFor(() => expect(winter.getAttribute('aria-expanded')).toBe('true'))
    // An LCA event that has not opened has an outline button to its own page, not Register.
    const details = document.querySelector('[data-slot="row-details"]') as HTMLElement
    expect(within(details).getByRole('link', { name: 'Event details' }).getAttribute('href')).toBe('/tournaments/winter-quick')
  })

  it('lists the chosen day under the month in the Calendar', async () => {
    open('/tournaments?view=calendar')
    await screen.findByRole('grid')
    // The first listed event's day is chosen at first.
    expect(screen.getByRole('heading', { level: 3 }).textContent).toContain('1 tournament')
    expect(screen.getByRole('button', { name: /Fall Open/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Winter Quick/ })).toBeNull()
    // Today has a bar under its number and the chosen day a square outline; only a day with a tournament has a ring.
    const today = document.querySelector('[data-day="2026-10-08"]') as HTMLElement
    expect(today.querySelector('[data-slot="today-bar"]')).not.toBeNull()
    expect(today.className).not.toMatch(/\bring-2\b|\bborder-2\b/)
    expect(document.querySelectorAll('[data-slot="today-bar"]')).toHaveLength(1)
    const chosen = document.querySelector('[data-day="2026-10-24"]') as HTMLElement
    expect(chosen.parentElement!.className).toContain('border-ink')
    expect(today.parentElement!.className).toContain('border-transparent')
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    fireEvent.click(document.querySelector('[data-day="2026-11-14"]') as HTMLElement)
    expect(screen.getByRole('button', { name: /Winter Quick/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Fall Open/ })).toBeNull()
    fireEvent.click(document.querySelector('[data-day="2026-11-15"]') as HTMLElement)
    expect(screen.getByText(/No tournaments on this day/)).toBeTruthy()
  })

  it('keeps the Table on a phone for an address that names it, with no Table button in the row', async () => {
    open('/tournaments?view=table')
    expect(await screen.findByRole('table')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Table', hidden: true }).className).toContain('max-sm:hidden')
  })
})
