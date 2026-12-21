// @vitest-environment jsdom
// test/unit/tournaments-filter-chips.test.tsx
//
// The Tournaments page's active filters made plain (decision 120):
// - a chip for each filter in force, directly under the header's controls,
//   worded "State: Louisiana", "When: Next 30 days", "Type: Scholastic", each
//   with a button that takes off just that filter, named "Remove State filter:
//   Louisiana", and "Clear all" from two chips;
// - State's default, Louisiana, is a chip too; taking it off writes
//   state=all in the address, so a reload does not bring it back, and shows
//   every state; the other filters leave the address as they leave their
//   defaults;
// - the controls themselves show it: State, When and Type are marked when
//   narrowing, with a check as well as a tint, and State with Louisiana is
//   marked, which the first-option rule alone would not have said;
// - a status line says "Showing N tournaments" after a change;
// - the view switch keeps its colours and has no underline in any state.
// Every name is made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { RouterProvider, createMemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { DEFAULT_QUERY, activeFilters, allFiltersOff, parseTournamentQuery, tournamentQueryString, withoutFilter } from '@/areas/events/tournamentFilters'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
// The page these tests read is the older single list, which the app keeps behind newTournaments (on since its switch-on change): the
// switch is held off here so that page is still read, as it is with the switch off.
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, newTournaments: false } }
})
const { TournamentsPage } = await import('@/pages/TournamentsPage')

beforeAll(() => {
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  Element.prototype.scrollIntoView = () => {}
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const none = { end_date: null, organizer: null, venue: null, rating_system: null, eligibility: null, contact: null, link: null }
const FEED: UnifiedTournament[] = [
  { ...none, id: 'a', name: 'Fixture Youth Open', start_date: '2099-01-10', city: 'Baton Rouge, LA', state: 'LA', is_lca: 1, source: 'lca', registration_status: 'open', status: 'upcoming', club_id: null, sections: [{ name: 'K-8' }] as UnifiedTournament['sections'] },
  { ...none, id: 'b', name: 'Fixture Coast Open', start_date: '2099-01-12', city: 'Gulfport', state: 'MS', is_lca: 0, source: 'clearinghouse', sections: [], link: 'https://example.org/b' },
]

function draw(at = '/tournaments') {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ tournaments: FEED }), { headers: { 'Content-Type': 'application/json' } })))
  const router = createMemoryRouter([{ path: '/tournaments', element: <TournamentsPage /> }], { initialEntries: [at] })
  const value = { user: null, member: null, role: 'member', loading: false } as unknown as AuthContextValue
  render(<AuthContext.Provider value={value}><RouterProvider router={router} /></AuthContext.Provider>)
  return router
}

describe('the filters as data', () => {
  it('words one chip per filter in force, State\'s default among them, with the button that takes it off', () => {
    expect(activeFilters(DEFAULT_QUERY).map((f) => [f.label, f.removeLabel])).toEqual([['State: Louisiana', 'Remove State filter: Louisiana']])
    const all = { ...DEFAULT_QUERY, state: 'all' as const }
    expect(activeFilters(all)).toEqual([])
    expect(activeFilters({ ...all, when: '30-days', type: 'scholastic', lcaOnly: true, q: ' knights ' }).map((f) => f.label)).toEqual([
      'When: Next 30 days', 'Type: Scholastic', 'Type: Run by LCA only', 'Search: knights',
    ])
    expect(activeFilters({ ...all, rated: true, here: true }).length).toBe(0)
    expect(activeFilters({ ...all, rated: true, here: true }, true).map((f) => f.label)).toEqual(['Type: US Chess rated', 'Type: Register on this site'])
  })

  it('takes one filter off and leaves the rest, and State off is All in the address, not the default', () => {
    const q = { ...DEFAULT_QUERY, when: 'weekend' as const, type: 'open' as const, q: 'x' }
    expect(withoutFilter(q, 'when').when).toBe('any')
    expect(withoutFilter(q, 'type')).toEqual({ ...q, type: 'all' })
    expect(tournamentQueryString(withoutFilter(q, 'state'))).toBe('?q=x&state=all&when=weekend&type=open')
    // And that address reads back as State off, not as the default: it stays off on a reload.
    expect(parseTournamentQuery(new URLSearchParams('state=all')).state).toBe('all')
    expect(allFiltersOff({ ...q, view: 'map' })).toEqual({ ...DEFAULT_QUERY, state: 'all', view: 'map' })
  })
})

describe('the x on each active filter', () => {
  const remove = (name: string) => screen.getByRole('button', { name })

  it('shows an x on State while Louisiana is chosen, and no row of chips and no Clear all', async () => {
    draw()
    await screen.findByRole('button', { name: 'Louisiana (1)' })
    expect(remove('Remove State filter: Louisiana')).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'Active filters' })).toBeNull()
    expect(screen.queryByText('State: Louisiana')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Clear all' })).toBeNull()
  })

  it('removes only the filter whose x is pressed, and the address follows', async () => {
    const router = draw('/tournaments?when=30-days&type=scholastic')
    await screen.findByRole('button', { name: 'Remove When filter: Next 30 days' })
    fireEvent.click(remove('Remove Type filter: Scholastic'))
    await waitFor(() => expect(router.state.location.search).toBe('?when=30-days'))
    expect(screen.queryByRole('button', { name: 'Remove Type filter: Scholastic' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Remove When filter: Next 30 days' })).toBeTruthy()
  })

  it('shows every state once State is taken off, writes state=all, and keeps it off on a reload', async () => {
    const router = draw()
    await screen.findByRole('button', { name: 'Louisiana (1)' })
    fireEvent.click(remove('Remove State filter: Louisiana'))
    await waitFor(() => expect(router.state.location.search).toBe('?state=all'))
    expect(screen.queryByRole('button', { name: /^Remove State filter/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'All (2)' })).toBeTruthy()
    cleanup()
    // A reload opens at the address: still every state, no x.
    draw('/tournaments?state=all')
    await screen.findByRole('button', { name: 'All (2)' })
    expect(screen.queryByRole('button', { name: /^Remove State filter/ })).toBeNull()
  })

  it('offers Clear all from two filters, in the same row as the controls, which takes every one off, State too, keeping the view', async () => {
    const router = draw('/tournaments?view=map&when=weekend')
    fireEvent.click(await screen.findByRole('button', { name: 'Clear all' }))
    await waitFor(() => expect(router.state.location.search).toBe('?view=map&state=all'))
    expect(screen.queryByRole('button', { name: 'Clear all' })).toBeNull()
  })

  it('takes the Type menu\'s whole choice off with its one x, the switches too', async () => {
    const router = draw('/tournaments?state=all&type=scholastic&lca=1')
    const x = await screen.findByRole('button', { name: /^Remove Type filter/ })
    fireEvent.click(x)
    await waitFor(() => expect(router.state.location.search).toBe('?state=all'))
  })

  it('makes each x a 44 pixel tall target by its class, joined to its filter button', async () => {
    draw('/tournaments?when=weekend')
    const x = await screen.findByRole('button', { name: 'Remove When filter: This weekend' })
    expect(x.className).toMatch(/\bmin-h-11\b/)
    expect(x.previousElementSibling?.getAttribute('aria-label')).toBe('When: This weekend')
  })

  it('says how many tournaments show, in a polite status, after the events are in', async () => {
    draw('/tournaments?state=all')
    await screen.findByRole('button', { name: 'All (2)' })
    expect(screen.getByRole('status').textContent).toBe('Showing 2 tournaments')
    fireEvent.click(screen.getByRole('button', { name: 'All (2)' }))
    fireEvent.click(screen.getByRole('button', { name: 'Louisiana (1)' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Showing 1 tournament'))
  })

  it('works in the Map view as in the Calendar', async () => {
    const router = draw('/tournaments?view=map&type=scholastic')
    await screen.findByRole('button', { name: 'Remove Type filter: Scholastic' })
    fireEvent.click(remove('Remove State filter: Louisiana'))
    await waitFor(() => expect(router.state.location.search).toBe('?view=map&state=all&type=scholastic'))
  })
})

describe('the controls and the view switch', () => {
  it('marks State as active with Louisiana, with a check beside its value, and not with All', async () => {
    draw()
    const state = await screen.findByRole('button', { name: 'Louisiana (1)' })
    expect(state.querySelector('svg.lucide-check')).not.toBeNull()
    expect(state.className).toMatch(/ring-1/)
    fireEvent.click(state)
    fireEvent.click(screen.getByRole('button', { name: 'All (2)' }))
    const all = await screen.findByRole('button', { name: 'All (2)', expanded: false })
    expect(all.querySelector('svg.lucide-check')).toBeNull()
  })

  it('marks When and Type when they narrow, and not when they do not', async () => {
    draw('/tournaments?when=weekend')
    const when = await screen.findByRole('button', { name: 'When: This weekend' })
    expect(when.querySelector('svg.lucide-check')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Type: All types' }).querySelector('svg.lucide-check')).toBeNull()
  })

  it('draws the view switch with its colours and no underline on either side, selected or not', async () => {
    draw()
    await screen.findByRole('button', { name: 'Louisiana (1)' })
    const group = screen.getByRole('group', { name: 'View' })
    const [calendar, map] = within(group).getAllByRole('button')
    expect([calendar.getAttribute('aria-pressed'), map.getAttribute('aria-pressed')]).toEqual(['true', 'false'])
    expect(calendar.className).toContain('bg-card')
    expect(calendar.className).toContain('text-ink')
    expect(calendar.className).not.toContain('bg-lca-gold')
    expect(map.className).toContain('text-white/70')
    for (const b of [calendar, map]) expect(b.className).not.toMatch(/underline|decoration/)
    const source = readFileSync(join(process.cwd(), 'src/pages/TournamentsPage.tsx'), 'utf8')
    expect(source.match(/const VIEW_(?:BUTTON|ON|OFF) = [^\n]*/g)!.join('\n')).not.toMatch(/underline|decoration/)
  })
})
