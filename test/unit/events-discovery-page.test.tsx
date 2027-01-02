// @vitest-environment jsdom
//
// The new Tournaments page (WS04), drawn from the real components with the
// events call stubbed: one list with four views, the filter-and-sort line with
// a remove button on each filter in force, the info note, and the one preview
// whose button row differs for an open LCA event, one not yet open and a
// partner listing. Every state is in the address, so each case reads it back.
// No request leaves the test. Every name, city and organizer here is made up.
import './holdLookOff'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EventRow } from '@domain/contracts'

const calls = vi.hoisted(() => ({ queries: [] as string[], fail: 0, empty: false, results: false }))
// Admin's Site settings word for the Results button: off until an admin turns it on.
vi.mock('@/lib/siteSettings', () => ({ useResultsButton: () => calls.results }))
vi.mock('@/areas/events/api', () => ({
  getEvents: vi.fn(async (query: string) => {
    calls.queries.push(query)
    if (calls.fail > 0) { calls.fail -= 1; throw new Error('Network down') }
    return { events: calls.empty ? [] : ROWS, today: '2026-10-08' }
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

beforeEach(() => { calls.queries.length = 0; calls.fail = 0; calls.empty = false; calls.results = false })
afterEach(cleanup)

// A day is written without its year only in that year in Louisiana, so the clock is held on the day the feed answers
// as today, October 8, 2026.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-10-08T17:00:00Z'))
})
afterEach(() => { vi.useRealTimers() })

describe('the new Tournaments page', () => {
  it('opens in List view grouped by month, with the page band and the filter line in order', async () => {
    open()
    expect(await screen.findByRole('heading', { level: 2, name: /October 2026/ })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: /November 2026/ })).toBeTruthy()
    // Louisiana only until the State says otherwise: the Mississippi listing is not in the list.
    expect(screen.queryByRole('heading', { level: 2, name: /December 2026/ })).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Tournaments' })).toBeTruthy()
    // No Upcoming or Results buttons and no Sort menu: Upcoming is a choice in When, Results is off until Site settings turn it on.
    expect(screen.queryByRole('group', { name: 'Which tournaments' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Upcoming' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Results' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Sort/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'List' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getAllByRole('status').map((n) => n.textContent)).toContain('Showing 3 tournaments')
    // No note under the filters: the rows and the Calendar feed block say what the note used to.
    expect(screen.queryByText(/run by the LCA/)).toBeNull()
    // No Copy link control anywhere.
    expect(screen.queryByText(/copy link/i)).toBeNull()
    expect(calls.queries).toEqual([''])
  })

  it('says "23 of 60 registered" and a price on an LCA row, and who runs it with a Register link to the organizer\'s site and no count on a partner row (eventRow on)', async () => {
    open()
    const lcaRow = (await screen.findByText('Fall Open')).closest('[data-slot="event-row"]') as HTMLElement
    expect(within(lcaRow).getByText('23 of 60 registered')).toBeTruthy()
    expect(within(lcaRow).getByText(/From \$30, \$40 from/)).toBeTruthy()
    const partnerRow = screen.getByText('Lafayette Open').closest('[data-slot="event-row"]') as HTMLElement
    expect(within(partnerRow).getByText(/Run by Example Partner Club/)).toBeTruthy()
    const register = within(partnerRow).getByRole('link', { name: /^Register on organizer's site for Lafayette Open, opens the organizer's site in a new tab/ })
    expect(register.getAttribute('href')).toBe('https://partner.example.org/entry')
    expect(register.getAttribute('target')).toBe('_blank')
    expect(within(partnerRow).queryByText(/registered/)).toBeNull()
    expect(within(partnerRow).queryByText(/\$/)).toBeNull()
  })

  it('draws one gold button in the whole list, the first LCA event open for registration, and none in the rows while a row is picked', async () => {
    open('/tournaments?state=all')
    await screen.findByRole('heading', { level: 2, name: /October 2026/ })
    const gold = () => [...document.querySelectorAll('a')].filter((a) => a.classList.contains('bg-lca-gold')).map((a) => a.getAttribute('aria-label') ?? a.textContent)
    expect(gold()).toEqual(['Register for Fall Open'])
    // The announced LCA event has an outline Details link, not a second gold one.
    expect(screen.getByRole('link', { name: 'Details for Winter Quick' }).classList.contains('bg-lca-gold')).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: /Fall Open/ }))
    // The pane's own Register is the one gold button now.
    expect(gold()).toEqual(['Register · $30'])
  })

  it('opens the preview from a row, writes event= in the address, and Close and Esc bring the rail back', async () => {
    open()
    expect(await screen.findByRole('region', { name: 'New to tournaments?' })).toBeTruthy()
    fireEvent.click((await screen.findByText('Fall Open')).closest('button') as HTMLElement)
    expect(where()).toBe('/tournaments?event=fall-open')
    const pane = await screen.findByRole('complementary', { name: 'Fall Open, preview' })
    expect(screen.queryByRole('region', { name: 'New to tournaments?' })).toBeNull()
    expect(screen.getAllByRole('button', { current: true })).toHaveLength(1)
    // An open LCA event: Register, Add to calendar, Share, Full event page.
    expect(within(pane).getByRole('link', { name: /Register · \$30/ }).getAttribute('href')).toBe('/tournaments/fall-open')
    expect(within(pane).getByRole('button', { name: 'Add to calendar' })).toBeTruthy()
    expect(within(pane).getByRole('button', { name: 'Share' })).toBeTruthy()
    expect(within(pane).getByRole('link', { name: 'Full event page' }).getAttribute('href')).toBe('/tournaments/fall-open')
    fireEvent.click(within(pane).getByRole('button', { name: 'Close preview' }))
    expect(where()).toBe('/tournaments')
    expect(await screen.findByRole('region', { name: 'New to tournaments?' })).toBeTruthy()
    fireEvent.click((await screen.findByText('Winter Quick')).closest('button') as HTMLElement)
    await screen.findByRole('complementary', { name: 'Winter Quick, preview' })
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() => expect(where()).toBe('/tournaments'))
  })

  it('leads with "Remind me when it opens" for an event not yet open, and never shows Register for it', async () => {
    open('/tournaments?event=winter-quick')
    const pane = await screen.findByRole('complementary', { name: 'Winter Quick, preview' })
    expect(within(pane).getByRole('button', { name: 'Remind me when it opens' })).toBeTruthy()
    expect(within(pane).queryByRole('link', { name: /Register/ })).toBeNull()
    expect(within(pane).getByRole('button', { name: 'Add to calendar' })).toBeTruthy()
  })

  it('shows a partner event the navy "Register on organizer\'s site" button, never Register and never a count', async () => {
    open('/tournaments?event=lafayette-open-2026-11-07')
    const pane = await screen.findByRole('complementary', { name: 'Lafayette Open, preview' })
    const link = within(pane).getByRole('link', { name: /Register on organizer's site/ })
    expect(link.getAttribute('href')).toBe('https://partner.example.org/entry')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toContain('noopener')
    expect(link.textContent).toContain('(opens in a new tab)')
    expect(within(pane).queryByRole('link', { name: /^Register( ·|$)/ })).toBeNull()
    expect(within(pane).queryByText(/registered/)).toBeNull()
    expect(within(pane).getByRole('link', { name: 'Full event page' }).getAttribute('href')).toBe('/tournaments/p/lafayette-open-2026-11-07')
  })

  it('makes "Contact the organizer" the main action of a partner listing with no usable link', async () => {
    open('/tournaments?state=MS&event=gulfport-2026-12-05')
    const pane = await screen.findByRole('complementary', { name: 'Gulfport Open, preview' })
    expect(within(pane).getByRole('link', { name: 'Contact the organizer' })).toBeTruthy()
    expect(within(pane).queryByRole('link', { name: /Register on organizer's site/ })).toBeNull()
  })

  it('puts every view and filter in the address, sends only the filters to the API, and Clear all restores the list', async () => {
    open()
    await screen.findByText('Fall Open')
    fireEvent.click(screen.getByRole('button', { name: 'Table' }))
    expect(where()).toBe('/tournaments?view=table')
    expect(calls.queries.at(-1)).toBe('') // the view is never sent
    fireEvent.click(screen.getByRole('button', { name: 'When: Upcoming' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Next 30 days' }))
    fireEvent.click(screen.getByRole('button', { name: 'Type: All types' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Scholastic' }))
    // The Type words are the live page's, read here; only the days go to the server.
    await waitFor(() => expect(where()).toBe('/tournaments?view=table&when=30-days&type=scholastic'))
    await waitFor(() => expect(calls.queries.at(-1)).toBe('?when=30-days'))
    // A remove button on each filter in force (decision 120), the State of Louisiana among them; Clear all from two.
    expect(screen.getByRole('button', { name: 'Remove When filter: Next 30 days' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Remove Where filter: Louisiana' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Remove Type filter: Scholastic' }))
    await waitFor(() => expect(where()).toBe('/tournaments?view=table&when=30-days'))
    fireEvent.click(await screen.findByRole('button', { name: 'Clear all' }))
    await waitFor(() => expect(where()).toBe('/tournaments?view=table&state=all'))
  })

  it('draws the Table with Date and Event first, Entries as "23 of 60", partner rows with none, and no bell column', async () => {
    open('/tournaments?view=table')
    const table = await screen.findByRole('table')
    const headers = within(table).getAllByRole('columnheader').map((h) => h.textContent?.replace(/, sort.*$/, ''))
    expect(headers).toEqual(['Date', 'Event', 'Entries', 'Status'])
    const lcaRow = within(table).getByRole('rowheader', { name: /^Fall Open/ }).closest('tr') as HTMLElement
    expect(within(lcaRow).getByText('23 of 60')).toBeTruthy()
    expect(within(lcaRow).getByText('Registration open')).toBeTruthy()
    const partnerRow = within(table).getByRole('rowheader', { name: /^Lafayette Open/ }).closest('tr') as HTMLElement
    expect(within(partnerRow).getByText('Not counted')).toBeTruthy()
    // Place, type and who runs it sit under the name, so four columns fit beside the right-hand column.
    expect(within(partnerRow).getByText(/Lafayette · Classical ·/).textContent).toContain('Outside organizer')
    expect(within(lcaRow).getByText(/Kenner · Classical ·/).textContent).toContain('LCA event')
    expect(within(partnerRow).getByText('Registers on their site')).toBeTruthy()
    expect(within(table).queryByRole('button', { name: /remind/i })).toBeNull()
    fireEvent.click(within(table).getByRole('button', { name: 'Fall Open' }))
    expect(where()).toBe('/tournaments?view=table&event=fall-open')
    expect(within(table).getByRole('rowheader', { name: /^Fall Open/ }).closest('tr')?.getAttribute('aria-current')).toBe('true')
  })

  it('draws the Calendar as a Monday-first grid that moves with the arrow keys, LCA days and partner days apart, and picks a day into the list', async () => {
    open('/tournaments?view=calendar')
    const grid = await screen.findByRole('grid')
    expect(within(grid).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
    // The month opens on the first event's: October 2026, with Fall Open's two days marked.
    expect(screen.getByRole('heading', { level: 2, name: 'October 2026' })).toBeTruthy()
    const d24 = within(grid).getByRole('button', { name: /Sat, Oct 24, 1 tournament/ })
    expect(within(grid).getByRole('button', { name: /Sun, Oct 25, 1 tournament/ })).toBeTruthy()
    expect(within(grid).getByRole('button', { name: 'Thu, Oct 8, today' })).toBeTruthy()
    // One cell is in the tab order, and the arrow keys move it.
    expect(within(grid).getAllByRole('button').filter((b) => b.getAttribute('tabindex') === '0')).toHaveLength(1)
    d24.focus()
    fireEvent.keyDown(d24, { key: 'ArrowRight' })
    await waitFor(() => expect(document.activeElement?.getAttribute('data-day')).toBe('2026-10-25'))
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'PageDown' })
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'November 2026' })).toBeTruthy())
    // The list beside it is grouped by week.
    expect(screen.getAllByRole('heading', { level: 2, name: /^Week of / }).length).toBeGreaterThan(0)
    fireEvent.click(within(grid).getByRole('button', { name: /Sat, Nov 14, 1 tournament/ }))
    expect((document.activeElement as HTMLElement).closest('[data-event-row]')?.getAttribute('data-event-row')).toBe('winter-quick')
  })

  it('draws the Map with the same events and the preview where the map draws its details', async () => {
    open('/tournaments?view=map&event=fall-open')
    expect((await screen.findByTestId('map')).textContent).toContain('3 pins')
    expect(await screen.findByRole('complementary', { name: 'Fall Open, preview' })).toBeTruthy()
  })

  it('opens the Results tab on the list alone, whatever view the address names, and reaches back for past events', async () => {
    open('/tournaments?tab=results&view=map')
    await screen.findByText('Fall Open')
    expect(screen.queryByRole('group', { name: 'Display' })).toBeNull()
    expect(screen.queryByTestId('map')).toBeNull()
    expect(calls.queries.at(-1)).toMatch(/^\?to=\d{4}-\d{2}-\d{2}&from=1900-01-01$/)
  })

  it('searches name and town from the address, as the live page does', async () => {
    open('/tournaments?q=gulfport&state=all')
    await screen.findByText('Gulfport Open')
    expect(screen.queryByText('Fall Open')).toBeNull()
    expect((screen.getByLabelText(/Search tournaments/) as HTMLInputElement).value).toBe('gulfport')
  })
})

/** The rows the list draws, by key: each row is one element that carries its key (the shared event row, eventRow). */
const shown = () => [...document.querySelectorAll('[data-event-row]')].map((row) => row.getAttribute('data-event-row'))

describe('the live page\'s addresses on the new page', () => {
  it('a town from a homepage chip shows that town\'s events and names the filter, with a button that takes it off', async () => {
    open('/tournaments?city=Lafayette')
    await screen.findByText('Lafayette Open')
    expect(shown()).toEqual(['lafayette-open-2026-11-07'])
    expect(screen.getAllByRole('status').map((n) => n.textContent)).toContain('Showing 1 tournament')
    expect(screen.getByRole('button', { name: 'Remove Where filter: Louisiana' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Remove filter: Town: Lafayette' }))
    await waitFor(() => expect(where()).toBe('/tournaments'))
    expect(shown()).toHaveLength(3)
    expect(calls.queries.every((q) => q === '')).toBe(true)
  })

  it('a region, a type and US Chess rated narrow the list as they do on the live page, and each is named', async () => {
    open('/tournaments?region=new-orleans-metro')
    await screen.findByText('Fall Open')
    expect(shown()).toEqual(['fall-open', 'winter-quick'])
    expect(screen.getByRole('button', { name: 'Remove Where filter: New Orleans Metro' })).toBeTruthy()
    cleanup()
    open('/tournaments?type=blitz-rapid')
    await screen.findByText('Winter Quick')
    expect(shown()).toEqual(['winter-quick'])
    cleanup()
    open('/tournaments?rated=1')
    await screen.findByText('Fall Open')
    expect(shown()).toEqual(['fall-open', 'winter-quick', 'lafayette-open-2026-11-07'])
    // The menu switch for rated is off, yet a rated filter in the address is shown and can be taken off.
    expect(screen.getByRole('button', { name: 'Remove filter: Type: US Chess rated' })).toBeTruthy()
  })

  it('"This weekend" asks the server for the weekend, and Partner events only keeps the outside organizers', async () => {
    open('/tournaments?when=weekend')
    await screen.findByText('Fall Open')
    expect(calls.queries.at(-1)).toBe('?when=weekend')
    expect(screen.getByRole('button', { name: 'Remove When filter: This weekend' })).toBeTruthy()
    cleanup()
    open('/tournaments?partner=1')
    await screen.findByText('Lafayette Open')
    expect(shown()).toEqual(['lafayette-open-2026-11-07'])
    expect(screen.getByRole('button', { name: 'Remove filter: Outside organizers only' })).toBeTruthy()
  })

  it('the State choices: All and Out of State add the states the list\'s answer leaves out', async () => {
    open('/tournaments?state=all')
    await screen.findByText('Pensacola Open')
    expect(shown()).toContain('pensacola-open')
    expect(shown()).toContain('gulfport-2026-12-05')
    cleanup()
    open('/tournaments?state=out-of-state')
    await screen.findByText('Pensacola Open')
    expect(shown().sort()).toEqual(['gulfport-2026-12-05', 'pensacola-open'])
    cleanup()
    open('/tournaments?state=MS')
    await screen.findByText('Gulfport Open')
    expect(shown()).toEqual(['gulfport-2026-12-05'])
  })

  it('past tournaments from when=past open the Results tab', async () => {
    calls.results = true
    open('/tournaments?when=past')
    await screen.findByText('Fall Open')
    expect(calls.queries.at(-1)).toMatch(/^\?to=\d{4}-\d{2}-\d{2}&from=1900-01-01$/)
    expect(screen.getByRole('button', { name: 'Results' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'When: Past tournaments' })).toBeTruthy()
  })
})

describe('the view buttons, Upcoming and the Results button', () => {
  it('puts the view buttons in the same row as the filters, after them, and the list is soonest first with no sort in the address', async () => {
    open()
    await screen.findByText('Fall Open')
    const row = screen.getByRole('group', { name: 'Search and filter' })
    const display = within(row).getByRole('group', { name: 'Display' })
    expect(within(display).getAllByRole('button').map((b) => b.textContent)).toEqual(['List', 'Calendar', 'Map', 'Table'])
    const when = within(row).getByRole('button', { name: 'When: Upcoming' })
    expect(when.compareDocumentPosition(display) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(shown()).toEqual(['fall-open', 'winter-quick', 'lafayette-open-2026-11-07'])
    expect(calls.queries.at(-1)).toBe('')
  })

  it('offers Upcoming in When as the days from today on, and no Past tournaments while Results is hidden', async () => {
    open('/tournaments?when=30-days')
    await screen.findByText('Fall Open')
    fireEvent.click(screen.getByRole('button', { name: 'When: Next 30 days' }))
    expect(await screen.findByRole('button', { name: 'Upcoming' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Past tournaments' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Upcoming' }))
    await waitFor(() => expect(where()).toBe('/tournaments'))
    expect(calls.queries.at(-1)).toBe('')
  })

  it('shows the Results button, and Past tournaments in When, once Site settings turn it on; pressing it again goes back', async () => {
    calls.results = true
    open()
    await screen.findByText('Fall Open')
    const results = screen.getByRole('button', { name: 'Results' })
    expect(results.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(results)
    await waitFor(() => expect(where()).toBe('/tournaments?tab=results'))
    expect(screen.getByRole('button', { name: 'Results' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByRole('group', { name: 'Display' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Results' }))
    await waitFor(() => expect(where()).toBe('/tournaments'))
    fireEvent.click(screen.getByRole('button', { name: 'When: Upcoming' }))
    expect(await screen.findByRole('button', { name: 'Past tournaments' })).toBeTruthy()
  })

  it('keeps the rail pointing at State champions only, not the Results tab, while Results is hidden', async () => {
    open()
    expect(await screen.findByRole('region', { name: 'State champions' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'See the results' })).toBeNull()
  })
})

describe('what the page says when there is nothing to show', () => {
  it('holds the place of the list while the first answer loads, then draws the list', async () => {
    open()
    expect(screen.getByRole('status', { name: 'Loading tournaments' })).toBeTruthy()
    await screen.findByText('Fall Open')
    expect(screen.queryByRole('status', { name: 'Loading tournaments' })).toBeNull()
  })

  it('says so plainly when no tournament is listed, with no filter to blame', async () => {
    calls.empty = true
    open()
    expect(await screen.findByText('No upcoming tournaments are listed yet.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull()
  })

  it('says no tournament matches, and Clear filters shows every tournament', async () => {
    open('/tournaments?city=Nowhere')
    expect(await screen.findByText('No tournaments match these filters.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    await waitFor(() => expect(where()).toBe('/tournaments?state=all'))
    await screen.findByText('Fall Open')
  })

  it('says the list could not be loaded, and Try again asks once more', async () => {
    calls.fail = 1
    open()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('The tournaments could not be loaded.')
    expect(alert.textContent).not.toContain('Network down')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByText('Fall Open')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('draws a many-day event with both its days in the date block', async () => {
    open()
    const row = (await screen.findByText('Fall Open')).closest('button') as HTMLElement
    expect(row.textContent).toContain('Sat, Oct 24')
    expect(row.textContent).toContain('Sun, Oct 25')
  })

  it('tags every event in words: Run by LCA, or who runs it (eventRow on, no color alone)', async () => {
    open()
    const lcaRow = (await screen.findByText('Fall Open')).closest('[data-slot="event-row"]') as HTMLElement
    expect(within(lcaRow).getByText('Run by LCA')).toBeTruthy()
    const partnerRow = screen.getByText('Lafayette Open').closest('[data-slot="event-row"]') as HTMLElement
    expect(within(partnerRow).queryByText('Run by LCA')).toBeNull()
    expect(within(partnerRow).getByText(/Run by Example Partner Club/)).toBeTruthy()
  })
})

describe('the search and filter row, and the header', () => {
  it('holds the search box and the filters in one group, search first, with one Where menu for the State and the regions', async () => {
    open()
    await screen.findByText('Fall Open')
    const row = screen.getByRole('group', { name: 'Search and filter' })
    const controls = within(row).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)
    expect(within(row).getByRole('searchbox')).toBeTruthy()
    expect(row.children[1]?.querySelector('input')).toBeTruthy()
    expect(controls).toEqual(expect.arrayContaining(['Where: Louisiana', 'When: Upcoming', 'Type: All types']))
    expect(within(row).queryByRole('button', { name: /^Region/ })).toBeNull()
    expect(within(row).queryByRole('button', { name: /^State/ })).toBeNull()
  })

  it('Where picks a region (by town) or another state, and writes the same address words as before', async () => {
    open()
    await screen.findByText('Fall Open')
    fireEvent.click(screen.getByRole('button', { name: 'Where: Louisiana' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Louisiana: New Orleans Metro' }))
    await waitFor(() => expect(where()).toBe('/tournaments?region=new-orleans-metro'))
    expect(screen.getByRole('button', { name: 'Where: New Orleans Metro' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Where: New Orleans Metro' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Mississippi' }))
    await waitFor(() => expect(where()).toBe('/tournaments?state=MS'))
    await screen.findByText('Gulfport Open')
    fireEvent.click(screen.getByRole('button', { name: 'Remove Where filter: Mississippi' }))
    await waitFor(() => expect(where()).toBe('/tournaments?state=all'))
  })

  it('on a phone the filters are behind one Filters button that says whether it is open and how many are in force', async () => {
    open('/tournaments?city=Kenner')
    await screen.findByText('Fall Open')
    const button = screen.getByRole('button', { name: /^Filters/ })
    expect(button.textContent).toContain('Filters (2)')
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(document.getElementById('filter-menus')?.className).toContain('hidden')
    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(document.getElementById('filter-menus')?.className).not.toMatch(/(^| )hidden/)
  })

  it('keeps one short sentence under the title and no State champions button in the header', async () => {
    open()
    await screen.findByText('Fall Open')
    expect(screen.getByText('LCA events and Gulf South tournaments from outside organizers, in one list.')).toBeTruthy()
    expect(screen.queryByText(/Register for LCA events here/)).toBeNull()
    // The only State champions link left is the side card's, never the header's.
    for (const link of screen.getAllByRole('link', { name: 'State champions' })) expect(link.closest('section[aria-label="State champions"]')).not.toBeNull()
  })
})

describe('the right-hand column and the calendar feed', () => {
  const feeds = () => screen.queryAllByRole('region', { name: 'Calendar feed' })

  it('has no Subscribe line above the list; the feed is the last block of the List view\'s column, and once more below the list for phones and tablets', async () => {
    open()
    await screen.findByText('Fall Open')
    expect(screen.queryByText(/run by the LCA/)).toBeNull()
    const blocks = feeds()
    expect(blocks).toHaveLength(2)
    const column = blocks[0].parentElement?.parentElement as HTMLElement
    const order = [...column.querySelectorAll('section[aria-label]')].map((n) => n.getAttribute('aria-label'))
    expect(order).toEqual(['New to tournaments?', 'State champions', 'For organizers', 'Calendar feed'])
    expect(blocks[0].parentElement?.className).toContain('hidden xl:block')
    expect(blocks[1].parentElement?.className).toContain('xl:hidden')
    const link = within(blocks[0]).getByRole('link', { name: 'Subscribe to this list' })
    expect(link.getAttribute('href')).toMatch(/^webcal:\/\/.+\/api\/events\/feed\?state=LA$/)
    expect(blocks[0].textContent).toContain('updates itself')
  })

  it('draws the feed only with one state and nothing narrower', async () => {
    for (const address of ['/tournaments?city=Kenner', '/tournaments?state=all', '/tournaments?type=open', '/tournaments?q=open', '/tournaments?tab=results']) {
      open(address)
      await screen.findByText('Fall Open')
      expect(feeds(), address).toHaveLength(0)
      cleanup()
    }
    open('/tournaments?state=MS&when=30-days')
    await screen.findByText('Gulfport Open')
    expect(within(feeds()[0]).getByRole('link', { name: 'Subscribe to this list' }).getAttribute('href')).toMatch(/\?when=30-days&state=MS$/)
  })

  it('draws the column on the List and Table views: the cards, then the feed last; the Calendar and the Map keep the feed below, with no side cards', async () => {
    for (const view of ['list', 'table']) {
      open(`/tournaments?view=${view}`)
      await screen.findByText('Fall Open')
      expect(screen.getByRole('region', { name: 'New to tournaments?' }), view).toBeTruthy()
      expect(feeds(), view).toHaveLength(2)
      expect(feeds()[0].parentElement?.className).toContain('hidden xl:block')
      cleanup()
    }
    open('/tournaments?view=calendar')
    await screen.findByText('Fall Open')
    expect(screen.queryByRole('region', { name: 'New to tournaments?' })).toBeNull()
    expect(feeds()).toHaveLength(1)
    expect(feeds()[0].parentElement?.className).not.toContain('hidden')
    cleanup()
    open('/tournaments?view=map')
    await screen.findByTestId('map')
    expect(screen.queryByRole('region', { name: 'New to tournaments?' })).toBeNull()
    expect(feeds()).toHaveLength(1)
  })

  it('opens a picked event in the Table in the right-hand column, and in the Calendar as a panel over the page', async () => {
    open('/tournaments?view=table&event=fall-open')
    const inColumn = await screen.findByRole('complementary', { name: 'Fall Open, preview' })
    expect(inColumn.parentElement?.className).toContain('xl:static')
    cleanup()
    open('/tournaments?view=calendar&event=fall-open')
    const pane = await screen.findByRole('complementary', { name: 'Fall Open, preview' })
    // The panel starts under the site's header, never under its strip.
    expect(pane.parentElement?.className).toContain('fixed inset-x-0 top-[max(var(--header-h,0px),var(--page-top,0px))]')
    expect(within(pane).getByRole('button', { name: 'Close preview' }).parentElement?.className).toContain('max-xl:sticky')
    expect(pane.parentElement?.className).not.toContain('xl:static')
  })
})

describe('the calendar\'s list after a month is chosen', () => {
  it('J selects a row the list shows, never an earlier one', () => {
    open('/tournaments?view=calendar')
    return waitFor(() => expect(screen.getByRole('button', { name: 'Next month' })).toBeTruthy()).then(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
      fireEvent.keyDown(document.body, { key: 'j' })
      expect(where()).toContain('winter-quick')
    })
  })
})
