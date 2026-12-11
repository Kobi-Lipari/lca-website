// @vitest-environment jsdom
//
// The new Tournaments page (WS04), drawn from the real components with the
// events call stubbed: one list with four views, the filter-and-sort line with
// a remove button on each filter in force, the info note, and the one preview
// whose button row differs for an open LCA event, one not yet open and a
// partner listing. Every state is in the address, so each case reads it back.
// No request leaves the test. Every name, city and organizer here is made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EventRow } from '@domain/contracts'

const calls = vi.hoisted(() => ({ queries: [] as string[] }))
vi.mock('@/areas/events/api', () => ({
  getEvents: vi.fn(async (query: string) => {
    calls.queries.push(query)
    return { events: ROWS, today: '2026-10-08' }
  }),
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

const { EventsDiscovery } = await import('@/areas/events/components/discovery/EventsDiscovery')

function Where() {
  const l = useLocation()
  return <output data-testid="where">{l.pathname}{l.search}</output>
}
const open = (entry = '/tournaments') => render(<MemoryRouter initialEntries={[entry]}><EventsDiscovery /><Where /></MemoryRouter>)
const where = () => screen.getByTestId('where').textContent

beforeEach(() => { calls.queries.length = 0 })
afterEach(cleanup)

describe('the new Tournaments page', () => {
  it('opens in List view grouped by month, with the page band and the filter line in order', async () => {
    open()
    expect(await screen.findByRole('heading', { level: 2, name: /October 2026/ })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: /November 2026/ })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: /December 2026/ })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Tournaments' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Which tournaments' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'List' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getAllByRole('status').map((n) => n.textContent)).toContain('Showing 4 tournaments')
    // The info note says what is showing and how each source registers.
    expect(screen.getByText(/2 register on LCA · 2 partner listings/)).toBeTruthy()
    expect(screen.getByText(/register on the organizer's site, which opens in a new tab/)).toBeTruthy()
    // No Copy link control anywhere.
    expect(screen.queryByText(/copy link/i)).toBeNull()
    expect(calls.queries).toEqual([''])
  })

  it('says "23 of 60 registered" and a price on an LCA row, and "Registers on the organizer\'s site" with no count on a partner row', async () => {
    open()
    const lcaRow = (await screen.findByText('Fall Open')).closest('button') as HTMLElement
    expect(within(lcaRow).getByText('23 of 60 registered')).toBeTruthy()
    expect(within(lcaRow).getByText(/From \$30, \$40 from/)).toBeTruthy()
    const partnerRow = screen.getByText('Lafayette Open').closest('button') as HTMLElement
    expect(within(partnerRow).getByText(/Registers on the organizer's site/)).toBeTruthy()
    expect(within(partnerRow).queryByText(/registered/)).toBeNull()
    expect(within(partnerRow).queryByText(/\$/)).toBeNull()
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

  it('shows a partner event the navy "Registers on the organizer\'s site" button, never Register and never a count', async () => {
    open('/tournaments?event=lafayette-open-2026-11-07')
    const pane = await screen.findByRole('complementary', { name: 'Lafayette Open, preview' })
    const link = within(pane).getByRole('link', { name: /Registers on the organizer's site/ })
    expect(link.getAttribute('href')).toBe('https://partner.example.org/entry')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toContain('noopener')
    expect(link.textContent).toContain('(opens in a new tab)')
    expect(within(pane).queryByRole('link', { name: /^Register( ·|$)/ })).toBeNull()
    expect(within(pane).queryByText(/registered/)).toBeNull()
    expect(within(pane).getByRole('link', { name: 'Full event page' }).getAttribute('href')).toBe('/tournaments/p/lafayette-open-2026-11-07')
  })

  it('makes "Contact the organizer" the main action of a partner listing with no usable link', async () => {
    open('/tournaments?event=gulfport-2026-12-05')
    const pane = await screen.findByRole('complementary', { name: 'Gulfport Open, preview' })
    expect(within(pane).getByRole('link', { name: 'Contact the organizer' })).toBeTruthy()
    expect(within(pane).queryByRole('link', { name: /Registers on the organizer's site/ })).toBeNull()
  })

  it('puts every view and filter in the address, sends only the filters to the API, and Clear all restores the list', async () => {
    open()
    await screen.findByText('Fall Open')
    fireEvent.click(screen.getByRole('button', { name: 'Table' }))
    expect(where()).toBe('/tournaments?view=table')
    expect(calls.queries.at(-1)).toBe('') // the view is never sent
    fireEvent.click(screen.getByRole('button', { name: 'When: Any time' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Next 30 days' }))
    fireEvent.click(screen.getByRole('button', { name: 'Type: Any type' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Quick' }))
    await waitFor(() => expect(where()).toBe('/tournaments?view=table&when=30-days&type=quick'))
    await waitFor(() => expect(calls.queries.at(-1)).toBe('?when=30-days&type=quick'))
    // A remove button on each filter in force (decision 120); Clear all from two.
    expect(screen.getByRole('button', { name: 'Remove When filter: Next 30 days' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Remove Type filter: Quick' }))
    await waitFor(() => expect(where()).toBe('/tournaments?view=table&when=30-days'))
    expect(screen.queryByRole('button', { name: 'Clear all' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Type: Any type' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Blitz' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Clear all' }))
    await waitFor(() => expect(where()).toBe('/tournaments?view=table'))
  })

  it('draws the Table with Date and Event first, Entries as "23 of 60", partner rows with none, and no bell column', async () => {
    open('/tournaments?view=table')
    const table = await screen.findByRole('table')
    const headers = within(table).getAllByRole('columnheader').map((h) => h.textContent?.replace(/, sort.*$/, ''))
    expect(headers).toEqual(['Date', 'Event', 'City', 'Type', 'Source', 'Entries', 'Status'])
    const lcaRow = within(table).getByRole('rowheader', { name: 'Fall Open' }).closest('tr') as HTMLElement
    expect(within(lcaRow).getByText('23 of 60')).toBeTruthy()
    expect(within(lcaRow).getByText('Registration open')).toBeTruthy()
    const partnerRow = within(table).getByRole('rowheader', { name: 'Lafayette Open' }).closest('tr') as HTMLElement
    expect(within(partnerRow).getByText("Organizer's site")).toBeTruthy()
    expect(within(table).queryByRole('button', { name: /remind/i })).toBeNull()
    fireEvent.click(within(table).getByRole('button', { name: 'Fall Open' }))
    expect(where()).toBe('/tournaments?view=table&event=fall-open')
    expect(within(table).getByRole('rowheader', { name: 'Fall Open' }).closest('tr')?.getAttribute('aria-current')).toBe('true')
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
    expect((document.activeElement as HTMLElement).getAttribute('data-event-row')).toBe('winter-quick')
  })

  it('draws the Map with the same events and the preview where the map draws its details', async () => {
    open('/tournaments?view=map&event=fall-open')
    expect((await screen.findByTestId('map')).textContent).toContain('4 pins')
    expect(await screen.findByRole('complementary', { name: 'Fall Open, preview' })).toBeTruthy()
  })

  it('opens the Results tab on the list alone, whatever view the address names, and reaches back for past events', async () => {
    open('/tournaments?tab=results&view=map')
    await screen.findByText('Fall Open')
    expect(screen.queryByRole('group', { name: 'Display' })).toBeNull()
    expect(screen.queryByTestId('map')).toBeNull()
    expect(calls.queries.at(-1)).toMatch(/^\?to=\d{4}-\d{2}-\d{2}&from=1900-01-01$/)
  })

  it('searches name, city and organizer from the address', async () => {
    open('/tournaments?q=gulfport')
    await screen.findByText('Gulfport Open')
    expect(screen.queryByText('Fall Open')).toBeNull()
    expect((screen.getByLabelText(/Search tournaments/) as HTMLInputElement).value).toBe('gulfport')
  })
})
