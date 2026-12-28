// @vitest-environment jsdom
//
// The homepage's new top section (HomeTopV2, behind homeTopV2): the status line, the headline, the search box, the
// chips and their addresses, and the Glass panel with its countdown, side events and links; and HomeHero's choice
// between it and the old hero by the switches. Every name is made up.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { selectHomeHero } from '@domain/events/homeHero'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { DEFAULT_QUERY, parseTournamentQuery } from '@/areas/events/tournamentFilters'

const flags = vi.hoisted(() => ({ homeLighter: false, homeTopV2: false, homeTrustLine: false, tournamentQuickFilters: true, siteSearch: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    // heroLook and heroPhoto ship on; these cases are the page's top as it was before them, so both are held off here.
    FEATURES: Object.defineProperties({ ...real.FEATURES, heroLook: false, heroPhoto: false }, {
      homeLighter: { get: () => flags.homeLighter, enumerable: true },
      homeTopV2: { get: () => flags.homeTopV2, enumerable: true },
      homeTrustLine: { get: () => flags.homeTrustLine, enumerable: true },
      tournamentQuickFilters: { get: () => flags.tournamentQuickFilters, enumerable: true },
      siteSearch: { get: () => flags.siteSearch, enumerable: true },
    }),
  }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/areas/events/api', () => ({ getChampions: () => Promise.resolve({ champions: [{ kind: 'state', year: 2025, champion: 'Ann Example' }, { kind: 'state', year: 2026, champion: 'Bo Example' }, { kind: 'scholastic', year: 2026, champion: 'Cy Example' }], upcoming: [] }) }))
vi.mock('@/areas/clubs/api', () => ({ getClubs: () => Promise.resolve(new Array(27).fill({})) }))
const { HomeHero, HomeTopV2 } = await import('@/components/home/HomeHero')
const { TOP_CHIPS, chipAddress } = await import('@/components/home/topChips')
const { navEntry } = await import('@/lib/nav')

/** Friday, Dec 11, 2026, noon in Louisiana. */
const NOW = Date.parse('2026-12-11T18:00:00Z')

function made(id: string, name: string, start: string, end: string | null, over: Partial<UnifiedTournament> = {}): UnifiedTournament {
  return {
    id, name, start_date: start, end_date: end, organizer: null, city: 'New Orleans', state: 'LA', venue: null, rating_system: null,
    eligibility: null, contact: null, link: 'https://example.org/x', is_lca: 0, source: 'clearinghouse', sections: [], ...over,
  }
}
const EVENTS = [
  made('open', 'Fixture Memorial Open', '2027-01-16', '2027-01-18'),
  made('kids', 'Fixture Scholastic', '2027-01-17', null),
  made('blitz', 'Fixture Blitz Night', '2027-01-17', null),
  made('far', 'Fixture Bayou Classic', '2027-01-23', null, { city: 'Lafayette' }),
  made('tx', 'Fixture Texas Open', '2027-01-16', null, { state: 'TX', city: 'Houston' }),
]

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname + l.search}</p>
}
const draw = (events: UnifiedTournament[] = EVENTS, now = NOW) =>
  render(
    <MemoryRouter>
      <Routes>
        <Route path="*" element={<><HomeTopV2 pick={selectHomeHero(events, now)} events={events} now={now} trust={<p>trust</p>} /><Where /></>} />
      </Routes>
    </MemoryRouter>,
  )

afterEach(() => {
  cleanup()
  flags.homeTopV2 = false
  flags.homeTrustLine = false
  flags.siteSearch = false
})

describe('HomeTopV2', () => {
  it('says the status line, the headline and the line under it as the spec has them', () => {
    draw()
    expect(screen.getByText('4 events on the calendar · next one Sat, Jan 16')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Find your next game in Louisiana.' })).toBeTruthy()
    expect(screen.getByText('Tournaments, clubs and scholastic chess across Louisiana.')).toBeTruthy()
  })

  it('draws the Glass panel for the next event with its countdown, days, line and side events', () => {
    draw()
    const panel = document.querySelector('[data-slot="glass-panel"]') as HTMLElement
    expect(within(panel).getByText('Next up')).toBeTruthy()
    expect(within(panel).getByText('In 5 weeks')).toBeTruthy()
    expect(within(panel).getByText('Jan 16–18')).toBeTruthy()
    expect(within(panel).getByRole('heading', { level: 2, name: 'Fixture Memorial Open' })).toBeTruthy()
    expect(within(panel).getByText('Saturday to Monday · New Orleans · Outside organizer')).toBeTruthy()
    expect(within(panel).getByText('Also that weekend')).toBeTruthy()
    const rows = within(within(panel).getByRole('list')).getAllByRole('listitem').map((li) => li.textContent)
    expect(rows).toEqual(['Fixture Blitz NightSun, Jan 17', 'Fixture ScholasticSun, Jan 17'])
    expect(within(panel).getByRole('link', { name: /See the event/ }).getAttribute('href')).toBe('https://example.org/x')
    expect(within(panel).getByRole('link', { name: 'All 4 events →' }).getAttribute('href')).toBe(navEntry('tournaments').href)
  })

  it('leaves the side events block out when there are none', () => {
    const lone = [made('open', 'Fixture Memorial Open', '2027-01-16', '2027-01-18')]
    draw(lone)
    expect(screen.queryByText('Also that weekend')).toBeNull()
    expect(screen.getByText('1 event on the calendar · next one Sat, Jan 16')).toBeTruthy()
  })

  it('links an LCA event to its own page in the same tab, and says LCA event', () => {
    draw([made('own', 'Fixture Home Open', '2026-12-12', null, { is_lca: 1, source: 'lca', registration_status: 'open' })])
    const panel = document.querySelector('[data-slot="glass-panel"]') as HTMLElement
    const link = within(panel).getByRole('link', { name: 'See the event' })
    expect(link.getAttribute('href')).toBe('/tournaments/own')
    expect(link.getAttribute('target')).toBeNull()
    expect(within(panel).getByText('Saturday · New Orleans · LCA event')).toBeTruthy()
    expect(within(panel).getByText('Tomorrow')).toBeTruthy()
  })

  it('says On now while an event is under way, and Today on its first day', () => {
    draw([made('now', 'Fixture Long Open', '2026-12-10', '2026-12-13', { is_lca: 1, source: 'lca' })])
    expect(screen.getByText('On now')).toBeTruthy()
    cleanup()
    draw([made('today', 'Fixture Today Open', '2026-12-11', null, { is_lca: 1, source: 'lca' })])
    expect(screen.getByText('Today')).toBeTruthy()
  })

  it('falls back on the next listed event when the ladder is quiet, and on a plain line with nothing listed', () => {
    draw([made('late', 'Fixture Spring Open', '2027-03-20', null)])
    expect(screen.getByRole('heading', { level: 2, name: 'Fixture Spring Open' })).toBeTruthy()
    expect(screen.getByText('In 14 weeks')).toBeTruthy()
    cleanup()
    draw([])
    expect(screen.getByText('Nothing on the calendar right now.')).toBeTruthy()
    expect(screen.queryByText(/events on the calendar/)).toBeNull()
    expect(screen.getByRole('link', { name: 'Find a club' }).getAttribute('href')).toBe(navEntry('clubs').href)
  })

  it('without the feed leaves out the count and the side events, never a made-up number', () => {
    const e = made('own', 'Fixture Home Open', '2026-12-20', null, { is_lca: 1, source: 'lca', registration_status: 'open' })
    render(<MemoryRouter><HomeTopV2 pick={selectHomeHero([e], NOW)} now={NOW} /></MemoryRouter>)
    expect(screen.queryByText(/on the calendar/)).toBeNull()
    expect(screen.getByRole('link', { name: 'All events →' })).toBeTruthy()
  })

  it('leaves the Rated chip out while the Tournaments page cannot show that filter, and draws the other six', () => {
    flags.tournamentQuickFilters = false
    draw()
    const nav = screen.getByRole('navigation', { name: 'Find tournaments' })
    expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual(['This weekend', 'Scholastic', 'New Orleans', 'Baton Rouge', 'Lafayette', 'North Louisiana'])
    flags.tournamentQuickFilters = true
  })

  it('has the seven chips, each opening Tournaments with the right filters, from the nav table', () => {
    draw()
    const nav = screen.getByRole('navigation', { name: 'Find tournaments' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((a) => a.textContent)).toEqual(['This weekend', 'Scholastic', 'Rated', 'New Orleans', 'Baton Rouge', 'Lafayette', 'North Louisiana'])
    const base = navEntry('tournaments').href as string
    const queryOf = (a: HTMLElement) => {
      const href = a.getAttribute('href') as string
      expect(href.startsWith(`${base}?`)).toBe(true)
      return parseTournamentQuery(new URLSearchParams(href.slice(href.indexOf('?'))))
    }
    expect(queryOf(links[0])).toEqual({ ...DEFAULT_QUERY, when: 'weekend' })
    expect(queryOf(links[1])).toEqual({ ...DEFAULT_QUERY, type: 'scholastic' })
    expect(queryOf(links[2])).toEqual({ ...DEFAULT_QUERY, rated: true })
    expect(queryOf(links[3])).toEqual({ ...DEFAULT_QUERY, city: 'New Orleans' })
    expect(queryOf(links[4])).toEqual({ ...DEFAULT_QUERY, city: 'Baton Rouge' })
    expect(queryOf(links[5])).toEqual({ ...DEFAULT_QUERY, city: 'Lafayette' })
    expect(queryOf(links[6])).toEqual({ ...DEFAULT_QUERY, region: 'North Louisiana' })
    expect(links[0].getAttribute('href')).toBe(`${base}?when=weekend`)
    expect(links[2].getAttribute('href')).toBe(`${base}?rated=1`)
    expect(TOP_CHIPS).toHaveLength(7)
    expect(chipAddress({})).toBe(base)
  })

  it('sends the search words to the Tournaments page with its q filter while site search is off', () => {
    draw()
    const box = screen.getByRole('searchbox', { name: 'Search tournaments' })
    fireEvent.change(box, { target: { value: 'blitz night' } })
    fireEvent.submit(box.closest('form') as HTMLFormElement)
    expect(screen.getByTestId('where').textContent).toBe(`${navEntry('tournaments').href}?q=blitz+night&state=all`)
  })

  it('says "Search tournaments and clubs" and sends the words to the site search page while site search is on', () => {
    flags.siteSearch = true
    draw()
    expect(screen.queryByRole('searchbox', { name: 'Search tournaments' })).toBeNull()
    const box = screen.getByRole('searchbox', { name: 'Search tournaments and clubs' })
    expect(box.getAttribute('placeholder')).toBe('Search tournaments and clubs')
    fireEvent.change(box, { target: { value: 'baton rouge' } })
    fireEvent.submit(box.closest('form') as HTMLFormElement)
    expect(screen.getByTestId('where').textContent).toBe(`${navEntry('search').href}?q=baton%20rouge`)
  })

  it('sends an empty search to the site search page itself while site search is on', () => {
    flags.siteSearch = true
    draw()
    const box = screen.getByRole('searchbox', { name: 'Search tournaments and clubs' })
    fireEvent.submit(box.closest('form') as HTMLFormElement)
    expect(screen.getByTestId('where').textContent).toBe(navEntry('search').href)
  })

  it('has the trust slot on the photo, the photo decorative, and no card, dash in a sentence or monospace', () => {
    draw()
    expect(screen.getByText('trust')).toBeTruthy()
    const img = document.querySelector('[data-slot="home-top"] img') as HTMLImageElement
    expect(img.getAttribute('alt')).toBe('')
    const text = document.querySelector('[data-slot="home-top"]')!.textContent ?? ''
    expect(text).not.toMatch(/\bcard\b|print|mailed/i)
    expect(text.replace(/Jan 16–18/, '')).not.toMatch(/[–—]/)
    expect(document.body.innerHTML).not.toMatch(/font-mono|Geist Mono/i)
  })
})

describe('HomeHero and the switches', () => {
  const pick = selectHomeHero(EVENTS, NOW)
  const hero = () => render(<MemoryRouter><HomeHero pick={pick} events={EVENTS} /></MemoryRouter>)

  it('keeps the old hero with homeTopV2 off, even with homeTrustLine on', () => {
    flags.homeTrustLine = true
    hero()
    expect(document.querySelector('[data-slot="home-top"]')).toBeNull()
    expect(document.querySelector('[data-slot="home-trust-line"]')).toBeNull()
    expect(screen.getByRole('region', { name: 'Next at LCA' })).toBeTruthy()
  })

  it('draws the new top without the trust line with only homeTopV2 on', () => {
    flags.homeTopV2 = true
    hero()
    expect(document.querySelector('[data-slot="home-top"]')).toBeTruthy()
    expect(document.querySelector('[data-slot="home-trust-line"]')).toBeNull()
    expect(screen.queryByRole('region', { name: 'Next at LCA' })).toBeNull()
  })

  it('adds the trust line with both on, reading the live figures', async () => {
    flags.homeTopV2 = true
    flags.homeTrustLine = true
    hero()
    expect(document.querySelector('[data-slot="home-trust-line"]')).toBeTruthy()
    expect(await screen.findByText('25+')).toBeTruthy()
    expect(screen.getByText('2')).toBeTruthy()
  })
})
