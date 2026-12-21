// @vitest-environment jsdom
// test/unit/tournaments-map-view.test.tsx
//
// The Tournaments page's header filters, its view switch and its Map view
// (decision 116), drawn in a browser-like document:
// - When and Type are menus beside search and State, each showing what is
//   chosen ("When: This weekend"); "Past tournaments" and "Run by LCA only"
//   sit after a line; Escape closes a menu and gives the focus back to its
//   button; "Clear filters" puts every filter back;
// - the filters and the view live in the address, so a link opens the view
//   it names and Back steps back through the filters, while the search box
//   replaces the address as it is typed;
// - Calendar is the default view and Map the other; the List view is gone;
// - on the map each town with events is a button named for its town and
//   count; it opens a popover listing the town's events (date with weekday,
//   name), each of which picks that event for the details; Escape closes it
//   and gives the focus back to the pin; the events are listed by town below
//   the map, those whose town is not known under "Not shown on the map", and
//   with nothing matching the map says so and offers to clear the filters;
// - pressing a town's pin zooms in on the town (never out) and then opens its
//   list; pressing a stack zooms to fit its towns, opens nothing, and gives
//   the focus to the biggest town's own pin; a stack that cannot come apart
//   even at the closest zoom opens its joined list; Enter on a pin does what
//   a click does.
// Every name is made up.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { RouterProvider, createMemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { addDays, centralToday, whenRange } from '@/areas/events/tournamentFilters'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
// The page these tests read is the older single list, which the app keeps behind newTournaments (on since its switch-on change): the
// switch is held off here so that page is still read, as it is with the switch off.
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, newTournaments: false } }
})

const { TournamentsPage } = await import('@/pages/TournamentsPage')
const { TournamentMap } = await import('@/areas/events/components/TournamentMap')

beforeAll(() => {
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  Element.prototype.scrollIntoView = () => {}
})
// The clock is held, so the year a date carries (only when it is not the current year) does not depend on the day the test runs.
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-01T15:00:00Z')) })
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const none = { end_date: null, organizer: null, venue: null, rating_system: null, eligibility: null, contact: null, link: null }

function lca(id: string, name: string, start_date: string, city: string, over: Partial<UnifiedTournament> = {}): UnifiedTournament {
  return { ...none, id, name, start_date, city, state: 'LA', is_lca: 1, source: 'lca', registration_status: 'open', status: 'upcoming', club_id: null, sections: [], ...over }
}
function partner(id: string, name: string, start_date: string, city: string | null, state: string): UnifiedTournament {
  return { ...none, id, name, start_date, city, state, is_lca: 0, source: 'clearinghouse', sections: [], link: `https://example.org/${id}` }
}

// ── The page ──────────────────────────────────────────────────────────────────

/** Events around today: one this weekend, one a few weeks out, one by a partner, and one in Mississippi. */
function feed(): UnifiedTournament[] {
  const weekend = whenRange('weekend')!
  const later = addDays(centralToday(), 40)
  return [
    lca('w1', 'Fixture Weekend Open', weekend.to, 'Baton Rouge, LA'),
    lca('l1', 'Fixture Youth Quads', later, 'Lafayette, LA', { sections: [{ name: 'K-8' }] as UnifiedTournament['sections'] }),
    partner('p1', 'Fixture Bayou Blitz', addDays(later, 2), 'New Orleans', 'LA'),
    partner('m1', 'Fixture Coast Open', addDays(later, 3), 'Gulfport', 'MS'),
  ]
}

function drawPage(at = '/tournaments') {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ tournaments: feed() }), { headers: { 'Content-Type': 'application/json' } })))
  const router = createMemoryRouter([{ path: '/tournaments', element: <TournamentsPage /> }], { initialEntries: [at] })
  // Signed out: no user and no member.
  const value = { user: null, member: null, role: 'member', loading: false } as unknown as AuthContextValue
  render(<AuthContext.Provider value={value}><RouterProvider router={router} /></AuthContext.Provider>)
  return router
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const pressed = (name: string | RegExp) => button(name).getAttribute('aria-pressed')

describe('the header\'s filters', () => {
  it('shows search, State with its counts, When and Type, each with what is chosen, and Calendar as the view', async () => {
    drawPage()
    await screen.findByRole('button', { name: 'Louisiana (3)' })
    expect(screen.getByRole('searchbox', { name: 'Search tournaments' })).toBeTruthy()
    expect(button('When: Any date').getAttribute('aria-expanded')).toBe('false')
    expect(button('Type: All types')).toBeTruthy()
    expect([pressed('Calendar'), pressed('Map')]).toEqual(['true', 'false'])
    // No List view any more, and no row of chips under the header.
    expect(screen.queryByRole('button', { name: 'List' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Next 30 days' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Clear filters/ })).toBeNull()
  })

  it('offers the When choices with Past tournaments after a line, and narrows the list to the one chosen', async () => {
    const router = drawPage()
    await screen.findByRole('button', { name: /Fixture Weekend Open/ })
    fireEvent.click(button('When: Any date'))
    const menu = button('Any date').parentElement as HTMLElement
    expect([...menu.children].map((el) => (el.getAttribute('role') === 'separator' ? '(line)' : el.textContent))).toEqual([
      'Any date', 'This weekend', 'Next 30 days', 'Next 3 months', '(line)', 'Past tournaments',
    ])
    expect(pressed('Any date')).toBe('true')
    fireEvent.click(button('This weekend'))
    await waitFor(() => expect(router.state.location.search).toBe('?when=weekend'))
    expect(button('When: This weekend').getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(button('When: This weekend'))
    expect(screen.getByRole('button', { name: /Fixture Weekend Open/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Fixture Youth Quads/ })).toBeNull()
  })

  it('takes Run by LCA only with any type, says both on its button, and closes on Escape with the focus back on it', async () => {
    const router = drawPage()
    await screen.findByRole('button', { name: /Fixture Bayou Blitz/ })
    fireEvent.click(button('Type: All types'))
    expect(['All types', 'Scholastic', 'Open / adult', 'Blitz and rapid'].map((n) => pressed(n))).toEqual(['true', 'false', 'false', 'false'])
    expect(pressed('Run by LCA only')).toBe('false')
    fireEvent.click(button('Run by LCA only'))
    await waitFor(() => expect(router.state.location.search).toBe('?lca=1'))
    expect(pressed('Run by LCA only')).toBe('true')
    expect(screen.queryByRole('button', { name: /Fixture Bayou Blitz/ })).toBeNull()
    fireEvent.click(button('Scholastic'))
    await waitFor(() => expect(router.state.location.search).toBe('?type=scholastic&lca=1'))
    expect(button('Type: Scholastic, Run by LCA')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Fixture Youth Quads/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Fixture Weekend Open/ })).toBeNull()
    // Open it again and leave with Escape.
    const trigger = button('Type: Scholastic, Run by LCA')
    fireEvent.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    fireEvent.keyDown(button('Blitz and rapid'), { key: 'Escape' })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(trigger)
  })

  it('counts each state with the other filters as they are', async () => {
    drawPage('/tournaments?type=blitz-rapid')
    await screen.findByRole('button', { name: 'Louisiana (1)' })
    fireEvent.click(button('Louisiana (1)'))
    expect(button('Mississippi (0)')).toBeTruthy()
    expect(button('All (1)')).toBeTruthy()
  })

  it('clears every filter at once, State included, keeping the view', async () => {
    const router = drawPage('/tournaments?view=map&when=weekend&type=open&state=all&q=fixture')
    const clear = await screen.findByRole('button', { name: 'Clear all' })
    fireEvent.click(clear)
    // State goes to All in the address, so it stays off on a reload (decision 120).
    await waitFor(() => expect(router.state.location.search).toBe('?view=map&state=all'))
    expect(button('When: Any date')).toBeTruthy()
    expect(button('Type: All types')).toBeTruthy()
    expect((screen.getByRole('searchbox', { name: 'Search tournaments' }) as HTMLInputElement).value).toBe('')
  })
})

describe('the address', () => {
  it('opens the view and the filters a link names', async () => {
    drawPage('/tournaments?view=map&when=30-days&state=all')
    await screen.findByRole('heading', { name: 'Tournament map' })
    expect([pressed('Calendar'), pressed('Map')]).toEqual(['false', 'true'])
    expect(button('When: Next 30 days')).toBeTruthy()
    expect(button(/^All \(\d+\)$/)).toBeTruthy()
  })

  it('steps back through the filters and the views with Back', async () => {
    const router = drawPage()
    await screen.findByRole('button', { name: /Fixture Weekend Open/ })
    fireEvent.click(button('Map'))
    await screen.findByRole('heading', { name: 'Tournament map' })
    fireEvent.click(button('When: Any date'))
    fireEvent.click(button('Next 3 months'))
    await waitFor(() => expect(router.state.location.search).toBe('?view=map&when=3-months'))
    await act(async () => { await router.navigate(-1) })
    expect(router.state.location.search).toBe('?view=map')
    expect(button('When: Any date')).toBeTruthy()
    await act(async () => { await router.navigate(-1) })
    expect(router.state.location.search).toBe('')
    expect(pressed('Calendar')).toBe('true')
  })

  it('replaces the address as the search words are typed, so Back does not step through every letter', async () => {
    const router = drawPage()
    await screen.findByRole('button', { name: /Fixture Weekend Open/ })
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search tournaments' }), { target: { value: 'bayou' } })
    await waitFor(() => expect(router.state.location.search).toBe('?q=bayou'))
    expect(router.state.historyAction).toBe('REPLACE')
    expect(screen.getByRole('button', { name: /Fixture Bayou Blitz/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Fixture Weekend Open/ })).toBeNull()
  })
})

describe('the view switch', () => {
  it('switches between Calendar and Map, saying which is shown', async () => {
    const router = drawPage()
    await screen.findByRole('heading', { name: 'Upcoming tournaments' })
    fireEvent.click(button('Map'))
    await screen.findByRole('heading', { name: 'Tournament map' })
    expect(router.state.location.search).toBe('?view=map')
    expect([pressed('Calendar'), pressed('Map')]).toEqual(['false', 'true'])
    expect(screen.queryByRole('heading', { name: 'Upcoming tournaments' })).toBeNull()
    fireEvent.click(button('Calendar'))
    await screen.findByRole('heading', { name: 'Upcoming tournaments' })
    expect(router.state.location.search).toBe('')
  })
})

// ── The map ───────────────────────────────────────────────────────────────────

const EVENTS: UnifiedTournament[] = [
  lca('a', 'Fixture Riverfront Open', '2026-12-12', 'New Orleans, LA'),
  partner('b', 'Fixture Quarter Blitz', '2027-01-09', 'New Orleans', 'LA'),
  lca('c', 'Fixture Capital Quads', '2026-12-19', 'Baton Rouge, LA'),
  partner('d', 'Fixture Delta Swiss', '2026-12-20', 'Monroe', 'LA'),
  lca('e', 'Fixture Online Arena', '2026-12-15', 'Online'),
  partner('f', 'Fixture Venue Soon', '2027-01-02', null, 'LA'),
]

function drawMap(tournaments = EVENTS, onSelect = vi.fn(), onClearFilters = vi.fn()) {
  render(
    <TournamentMap
      tournaments={tournaments}
      frameState="LA"
      fitKey="test"
      selectedKey="lca-c"
      onSelect={onSelect}
      details={<p>Fixture details</p>}
      onClearFilters={onClearFilters}
    />,
  )
  return { onSelect, onClearFilters }
}

describe('the map\'s pins', () => {
  it('draws one pin for each town with events, a button named for its town and count, LCA hosted where any event is', () => {
    drawMap()
    const map = screen.getByRole('group', { name: 'Tournament map' })
    const pins = within(map).getAllByRole('button').filter((b) => b.hasAttribute('data-pin'))
    expect(pins.map((p) => [p.getAttribute('aria-label'), p.getAttribute('data-lca')])).toEqual([
      ['Baton Rouge, LA, 1 tournament', 'true'],
      ['Monroe, LA, 1 tournament', 'false'],
      ['New Orleans, LA, 2 tournaments', 'true'],
    ])
    expect(pins.every((p) => p.getAttribute('aria-expanded') === 'false' && p.getAttribute('aria-haspopup') === 'dialog')).toBe(true)
    // Every pin can be pressed in a 44 pixel box.
    expect(pins.every((p) => p.style.width === '44px' && p.style.height === '44px')).toBe(true)
    expect(screen.getByRole('heading', { name: 'Tournament map' })).toBeTruthy()
    expect(screen.getByText('4 tournaments in 3 towns')).toBeTruthy()
    for (const name of ['Zoom in', 'Zoom out', 'Fit to tournaments']) expect(button(name)).toBeTruthy()
    // The details are drawn beside the map.
    expect(screen.getByText('Fixture details')).toBeTruthy()
  })

  it('opens a popover of the town\'s events from its pin, each picking that event, and closes it on Escape with the focus back on the pin', async () => {
    const { onSelect } = drawMap()
    const pin = button('New Orleans, LA, 2 tournaments')
    fireEvent.click(pin)
    const dialog = screen.getByRole('dialog', { name: 'Tournaments in New Orleans, LA' })
    expect(pin.getAttribute('aria-expanded')).toBe('true')
    const rows = within(dialog).getAllByRole('listitem').map((li) => li.textContent)
    expect(rows).toEqual(['Sat, Dec 12Fixture Riverfront OpenLCA hosted', 'Sat, Jan 9, 2027Fixture Quarter Blitz'])
    await waitFor(() => expect(document.activeElement?.textContent).toContain('Fixture Riverfront Open'))
    fireEvent.click(within(dialog).getByRole('button', { name: /Fixture Quarter Blitz/ }))
    expect(onSelect).toHaveBeenCalledWith(EVENTS[1])
    fireEvent.keyDown(within(dialog).getByRole('button', { name: /Fixture Riverfront Open/ }), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(pin.getAttribute('aria-expanded')).toBe('false')
    await waitFor(() => expect(document.activeElement).toBe(pin))
  })

  it('closes the popover from its close button too, and a second press on the pin', async () => {
    drawMap()
    const pin = button('Monroe, LA, 1 tournament')
    fireEvent.click(pin)
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(pin)
    expect(screen.getByRole('dialog', { name: 'Tournaments in Monroe, LA' })).toBeTruthy()
    fireEvent.click(pin)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('lists every event by town below the map, and the ones it cannot place under "Not shown on the map"', () => {
    const { onSelect } = drawMap()
    const towns = screen.getByRole('heading', { name: 'By town' }).closest('section') as HTMLElement
    expect(within(towns).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Baton Rouge, LA1 tournament', 'Monroe, LA1 tournament', 'New Orleans, LA2 tournaments',
    ])
    // The details' event is the current row.
    expect(within(towns).getByRole('button', { name: /Fixture Capital Quads/ }).getAttribute('aria-current')).toBe('true')
    const note = screen.getByText('Not shown on the map').parentElement as HTMLElement
    expect(within(note).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Fixture Online Arena (Online)', 'Fixture Venue Soon (no town given)',
    ])
    fireEvent.click(within(note).getByRole('button', { name: /Fixture Venue Soon/ }))
    expect(onSelect).toHaveBeenCalledWith(EVENTS[5])
  })

  it('says when nothing matches, and offers to clear the filters', () => {
    const { onClearFilters } = drawMap([])
    expect(screen.getByText('No tournaments match these filters', { selector: 'p.text-sm' })).toBeTruthy()
    expect(button('Fit to tournaments').hasAttribute('disabled')).toBe(true)
    fireEvent.click(button('Clear filters'))
    expect(onClearFilters).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('heading', { name: 'By town' })).toBeNull()
  })
})

// ── Pressing a pin zooms in ───────────────────────────────────────────────────

/** Towns a few miles apart around New Orleans, one stack on the map of Louisiana, and Baton Rouge on its own. */
const CROWD: UnifiedTournament[] = [
  lca('n1', 'Fixture Crescent Open', '2026-12-12', 'New Orleans, LA'),
  partner('n2', 'Fixture Levee Blitz', '2027-01-09', 'New Orleans', 'LA'),
  partner('m1', 'Fixture Lakeside Swiss', '2026-12-13', 'Metairie', 'LA'),
  partner('k1', 'Fixture Airline Quads', '2026-12-14', 'Kenner', 'LA'),
  lca('c', 'Fixture Capital Quads', '2026-12-19', 'Baton Rouge, LA'),
]

const mapFrame = () => screen.getByRole('group', { name: 'Tournament map' })
const zoom = () => Number(mapFrame().getAttribute('data-view-k'))
const pinNames = () => within(mapFrame()).getAllByRole('button').filter((b) => b.hasAttribute('data-pin')).map((b) => b.getAttribute('aria-label'))

describe('pressing a pin', () => {
  it('zooms a stack to fit just its towns, each then its own pin, opening no popover and focusing the biggest town\'s pin', async () => {
    drawMap(CROWD)
    const stack = button('New Orleans, LA and 2 nearby towns, 4 tournaments')
    const before = zoom()
    fireEvent.click(stack)
    expect(zoom()).toBeGreaterThan(before)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(pinNames()).toEqual([
      'Baton Rouge, LA, 1 tournament', 'Kenner, LA, 1 tournament', 'Metairie, LA, 1 tournament', 'New Orleans, LA, 2 tournaments',
    ])
    await waitFor(() => expect(document.activeElement).toBe(button('New Orleans, LA, 2 tournaments')))
    expect(screen.getByText('Zoomed in on New Orleans, LA and 2 nearby towns')).toBeTruthy()
  })

  it('zooms in on a town\'s pin and then opens its list', async () => {
    drawMap(CROWD)
    const before = zoom()
    fireEvent.click(button('Baton Rouge, LA, 1 tournament'))
    expect(zoom()).toBeGreaterThan(before)
    const dialog = screen.getByRole('dialog', { name: 'Tournaments in Baton Rouge, LA' })
    expect(within(dialog).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Sat, Dec 19Fixture Capital QuadsLCA hosted'])
    await waitFor(() => expect(document.activeElement?.textContent).toContain('Fixture Capital Quads'))
  })

  it('never zooms out when the map is already closer than a town\'s zoom', () => {
    drawMap(CROWD)
    const zoomIn = button('Zoom in')
    while (!zoomIn.hasAttribute('disabled')) fireEvent.click(zoomIn)
    const closest = zoom()
    // At the closest zoom, the pins outside the frame are still in the document; press New Orleans.
    fireEvent.click(button('New Orleans, LA, 2 tournaments'))
    expect(zoom()).toBe(closest)
    expect(screen.getByRole('dialog', { name: 'Tournaments in New Orleans, LA' })).toBeTruthy()
  })

  it('opens the joined list of a stack that cannot come apart even at the closest zoom', () => {
    drawMap([partner('a1', 'Fixture Bayou Rapid', '2026-12-12', 'Arabi', 'LA'), partner('h1', 'Fixture Parish Open', '2026-12-13', 'Chalmette', 'LA')])
    fireEvent.click(button('Arabi, LA and 1 nearby town, 2 tournaments'))
    const dialog = screen.getByRole('dialog', { name: 'Tournaments in Arabi, LA and nearby' })
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(2)
  })

  it('does the same from the keyboard: Enter on a stack splits it and focuses a pin, Enter on that pin opens its list, Escape gives the focus back', async () => {
    drawMap(CROWD)
    const stack = button('New Orleans, LA and 2 nearby towns, 4 tournaments')
    stack.focus()
    // A button's Enter and Space press it: the browser sends the click, as here.
    fireEvent.keyDown(stack, { key: 'Enter' })
    fireEvent.click(stack)
    expect(screen.queryByRole('dialog')).toBeNull()
    const metairie = button('Metairie, LA, 1 tournament')
    await waitFor(() => expect(document.activeElement).toBe(button('New Orleans, LA, 2 tournaments')))
    metairie.focus()
    fireEvent.keyDown(metairie, { key: ' ' })
    fireEvent.click(metairie)
    const dialog = screen.getByRole('dialog', { name: 'Tournaments in Metairie, LA' })
    await waitFor(() => expect(document.activeElement?.textContent).toContain('Fixture Lakeside Swiss'))
    fireEvent.keyDown(within(dialog).getByRole('button', { name: /Fixture Lakeside Swiss/ }), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(button('Metairie, LA, 1 tournament')))
  })
})
