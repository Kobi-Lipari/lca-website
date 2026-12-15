// The new Tournaments page reads the live page's address (src/areas/events/components/discovery/pageQuery.ts): every
// link the site writes today (the homepage's chips, the header's links, the search box) must open the new page on
// the same events the live page shows. Pure code, no browser. Every name here is made up.
import { describe, expect, it } from 'vitest'
import type { EventRow } from '@domain/contracts'
import { apiQueryString } from '@domain/events/discovery'
import { chipAddress, TOP_CHIPS } from '@/components/home/topChips'
import { heroSearchAddress } from '@/components/search/heroSearchAddress'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { filterTournaments, parseTournamentQuery } from '@/areas/events/tournamentFilters'
import { toUnified } from '@/areas/events/components/discovery/eventsView'
import { allPageFiltersOff, keepsRow, needsOutsideStates, pageQueryString, parsePageQuery } from '@/areas/events/components/discovery/pageQuery'
import { askedRange, mergeRows, outsideRows } from '@/areas/events/components/discovery/outsideRows'

const params = (address: string) => new URLSearchParams(address.includes('?') ? address.slice(address.indexOf('?') + 1) : '')
const page = (address: string) => parsePageQuery(params(address))

const lca = (over: Partial<Extract<EventRow, { source: 'lca' }>>): EventRow => ({
  source: 'lca', id: 'a', slug: 'a', name: 'Fixture Open', start_date: '2026-12-12', end_date: null, city: 'Baton Rouge', state: 'LA', venue: null,
  type: 'classical', rating_system: null, eligibility: null, organizer: 'Fixture Club', status: 'open', external_url: null,
  registered_count: 0, capacity: null, price_now: 20, price_next: null, next_price_change: null, ...over,
})
const partner = (over: Partial<Extract<EventRow, { source: 'partner' }>>): EventRow => ({
  source: 'partner', id: 'p', slug: 'p', name: 'Fixture Partner Open', start_date: '2026-12-13', end_date: null, city: 'Lafayette', state: 'LA', venue: null,
  type: 'classical', rating_system: null, eligibility: null, organizer: 'Fixture Partner', status: 'listed', external_url: null, ...over,
})

const ROWS: EventRow[] = [
  lca({ id: 'a', name: 'Fixture Fall Open', rating_system: 'US Chess' }),
  lca({ id: 'b', name: 'Fixture Youth Quads', city: 'Monroe', type: 'scholastic' }),
  lca({ id: 'c', name: 'Fixture Blitz Night', city: 'New Orleans', type: 'blitz', rating_system: 'US Chess', status: 'announced' }),
  lca({ id: 'd', name: 'Fixture Rapid Day', city: 'Kenner', type: 'quick' }),
  partner({ id: 'e', name: 'Fixture Lafayette Open', rating_system: 'USCF' }),
  partner({ id: 'f', name: 'Fixture Junior Classic', city: 'Shreveport', type: 'scholastic' }),
  partner({ id: 'g', name: 'Fixture Gulfport Open', city: 'Gulfport', state: 'MS' }),
  partner({ id: 'h', name: 'Fixture Pensacola Open', city: 'Pensacola', state: 'FL' }),
]

const names = (rows: EventRow[]) => rows.map((r) => r.name)

describe('the addresses the site writes today open the new page on the same filters', () => {
  it('reads each homepage chip as the live page does, and asks the server for nothing a chip does not say', () => {
    for (const chip of TOP_CHIPS) {
      const address = chipAddress(chip.filters)
      const old = parseTournamentQuery(params(address))
      const next = page(address)
      expect(next.filters.city, chip.label).toBe(old.city)
      expect(next.filters.region, chip.label).toBe(old.region)
      expect(next.filters.type, chip.label).toBe(old.type)
      expect(next.filters.rated, chip.label).toBe(old.rated)
      expect(next.filters.state, chip.label).toBe('LA')
      expect(next.events.q).toBe('')
    }
    expect(page(chipAddress({ when: 'weekend' })).events.when).toBe('weekend')
    expect(apiQueryString(page(chipAddress({ when: 'weekend' })).events, '2026-12-14')).toBe('?when=weekend')
    // Town, region, type and rated are applied on the page, never sent as a word the server would read differently.
    for (const filters of [{ city: 'Baton Rouge' }, { type: 'scholastic' as const }, { rated: true }, { region: 'North Louisiana' as const }]) {
      expect(apiQueryString(page(chipAddress(filters)).events, '2026-12-14')).toBe('')
    }
  })

  it('reads the header\'s links and the search box\'s address', () => {
    expect(page('/tournaments?when=weekend').events.when).toBe('weekend')
    expect(page('/tournaments?view=calendar').events.view).toBe('calendar')
    expect(page('/tournaments?view=map').events.view).toBe('map')
    expect(page('/tournaments?type=scholastic').filters.type).toBe('scholastic')
    // The box goes to the site's search page while that is open, and to this page's own search words until then.
    const sent = heroSearchAddress('baton rouge')
    const search = page(sent.startsWith('/tournaments') ? sent : '/tournaments?state=all&q=baton+rouge')
    expect(search.filters.state).toBe('all')
    expect(search.events.q).toBe('baton rouge')
    expect(needsOutsideStates(search.filters.state)).toBe(true)
  })

  it('reads the live page\'s other words: past, state, partner events, hosted-only, quick filters', () => {
    const past = page('/tournaments?when=past')
    expect(past.events.tab).toBe('results')
    expect(past.events.when).toBe('any')
    expect(page('/tournaments?state=ms').filters.state).toBe('MS')
    expect(page('/tournaments?state=out-of-state').filters.state).toBe('out-of-state')
    expect(page('/tournaments?state=nonsense').filters.state).toBe('LA')
    expect(page('/tournaments?lca=1').filters.lcaOnly).toBe(true)
    expect(page('/tournaments?partner=1').filters.partnerOnly).toBe(true)
    expect(page('/tournaments?lca=0').filters.partnerOnly).toBe(true)
    expect(page('/tournaments?lca=1&partner=1').filters.partnerOnly).toBe(false)
    expect(page('/tournaments?rated=1&here=1').filters).toMatchObject({ rated: true, here: true })
    expect(page('/tournaments?region=north-louisiana').filters.region).toBe('North Louisiana')
    expect(page('/tournaments?type=open').filters.type).toBe('open')
    expect(page('/tournaments?type=blitz-rapid').filters.type).toBe('blitz-rapid')
  })

  it('keeps the new list\'s own words, and reads its state words as the State', () => {
    expect(page('/tournaments?tab=results').events.tab).toBe('results')
    expect(page('/tournaments?view=table&sort=name').events).toMatchObject({ view: 'table', sort: 'name' })
    expect(page('/tournaments?type=classical').events.type).toBe('classical')
    expect(page('/tournaments?type=classical').filters.type).toBe('all')
    expect(page('/tournaments?region=mississippi').filters.state).toBe('MS')
    expect(page('/tournaments?region=louisiana').filters.state).toBe('LA')
    expect(page('/tournaments?region=mississippi&state=TX').filters.state).toBe('TX')
    expect(page('/tournaments?region=nearby').filters.state).toBe('LA')
    expect(page('/tournaments?event=fx-t-open').events.event).toBe('fx-t-open')
  })

  it('writes an address that reads back as itself', () => {
    for (const address of [
      '/tournaments', '/tournaments?city=Baton+Rouge', '/tournaments?when=weekend&type=scholastic', '/tournaments?state=all&q=chess',
      '/tournaments?region=north-louisiana&rated=1', '/tournaments?partner=1&state=MS', '/tournaments?tab=results', '/tournaments?view=table&sort=name&event=x',
      '/tournaments?type=classical&lca=1',
    ]) {
      const first = page(address)
      const written = pageQueryString(first)
      expect(page(`/tournaments${written}`), address).toEqual(first)
    }
    expect(pageQueryString(page('/tournaments'))).toBe('')
  })

  it('Clear all turns every filter off, the State included, and keeps the tab and the display', () => {
    const cleared = allPageFiltersOff(page('/tournaments?view=table&city=Kenner&when=weekend&rated=1&q=x'))
    expect(pageQueryString(cleared)).toBe('?view=table&state=all')
  })
})

describe('the same events as the live page, for every filter the live page has', () => {
  // The live page filters the older feed's rows with filterTournaments; the new page filters its own rows with keepsRow.
  // The fixture is written once as list rows and read back as feed rows, so any difference is a difference of rules.
  const feed: UnifiedTournament[] = ROWS.map((r) => ({ ...toUnified(r), is_rated: r.source === 'lca' && r.rating_system === 'US Chess' ? 1 : 0, sections: [] }))
  const NOW = Date.parse('2026-12-10T18:00:00Z')

  const ADDRESSES = [
    '/tournaments', '/tournaments?state=all', '/tournaments?state=out-of-state', '/tournaments?state=MS', '/tournaments?state=FL',
    '/tournaments?city=Baton+Rouge', '/tournaments?city=new+orleans', '/tournaments?city=Lafayette', '/tournaments?region=north-louisiana',
    '/tournaments?region=new-orleans-metro', '/tournaments?type=scholastic', '/tournaments?type=open', '/tournaments?type=blitz-rapid',
    '/tournaments?lca=1', '/tournaments?partner=1', '/tournaments?rated=1', '/tournaments?here=1', '/tournaments?q=open', '/tournaments?state=all&q=fixture+gulf',
    '/tournaments?type=scholastic&lca=1', '/tournaments?state=all&partner=1&rated=1', '/tournaments?q=blitz&type=blitz-rapid',
  ]

  for (const address of ADDRESSES) {
    it(`${address} keeps the events the live page keeps`, () => {
      const old = parseTournamentQuery(params(address))
      const live = filterTournaments(feed, old, NOW).map((t) => t.name).sort()
      const next = page(address)
      const mine = names(ROWS.filter((r) => keepsRow(r, next.filters, next.events.q))).sort()
      expect(mine).toEqual(live)
    })
  }
})

describe('the states the list\'s own answer leaves out', () => {
  const feed: UnifiedTournament[] = [
    { id: 'fl', name: 'Pensacola Open', start_date: '2026-12-20', end_date: '2026-12-21', organizer: null, city: 'Pensacola', state: 'FL', venue: null, rating_system: 'USCF', eligibility: null, contact: null, link: 'florida.example.org/x', is_lca: 0, source: 'clearinghouse' },
    { id: 'ms', name: 'Gulfport Open', start_date: '2026-12-20', end_date: null, organizer: null, city: 'Gulfport', state: 'MS', venue: null, rating_system: null, eligibility: null, contact: null, link: null, is_lca: 0, source: 'clearinghouse' },
    { id: 'old', name: 'Old Florida Open', start_date: '2026-06-01', end_date: null, organizer: null, city: 'Tampa', state: 'FL', venue: null, rating_system: null, eligibility: null, contact: null, link: null, is_lca: 0, source: 'clearinghouse' },
    { id: 'mine', name: 'Hosted Open', start_date: '2026-12-20', end_date: null, organizer: null, city: 'Kenner', state: 'LA', venue: null, rating_system: null, eligibility: null, contact: null, link: null, is_lca: 1, source: 'lca' },
  ]

  it('asks for them only for Florida, Out of State and All', () => {
    expect(['FL', 'out-of-state', 'all'].map((s) => needsOutsideStates(s as never))).toEqual([true, true, true])
    expect(['LA', 'MS', 'TX', 'AL'].map((s) => needsOutsideStates(s as never))).toEqual([false, false, false, false])
  })

  it('draws the feed\'s partner rows outside Louisiana and its neighbors as list rows, for the days asked', () => {
    const upcoming = outsideRows(feed, page('/tournaments?state=all').events, '2026-12-14')
    expect(names(upcoming)).toEqual(['Pensacola Open'])
    expect(upcoming[0]).toMatchObject({ source: 'partner', end_date: '2026-12-21', state: 'FL', external_url: 'https://florida.example.org/x' })
    expect(names(outsideRows(feed, page('/tournaments?state=all&tab=results').events, '2026-12-14'))).toEqual(['Old Florida Open'])
    expect(names(outsideRows(feed, page('/tournaments?state=all&when=weekend').events, '2026-12-07'))).toEqual([])
    expect(askedRange(page('/tournaments?tab=results').events, '2026-12-14')).toEqual({ from: '1900-01-01', to: '2026-12-13' })
  })

  it('puts them in order with the list\'s own rows', () => {
    const merged = mergeRows([partner({ id: 'x', name: 'B', start_date: '2026-12-22' })], outsideRows(feed, page('/tournaments?state=all').events, '2026-12-14'), 'soonest')
    expect(names(merged)).toEqual(['Pensacola Open', 'B'])
  })
})
