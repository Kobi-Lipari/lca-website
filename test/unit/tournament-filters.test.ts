// test/unit/tournament-filters.test.ts
//
// The Tournaments page's filters as plain data (decision 116,
// src/areas/events/tournamentFilters.ts):
// - When: every range is whole calendar days in Central time, from "today"
//   as a person in Louisiana reads it, whatever the device's zone; this
//   weekend is Friday to Sunday (the coming one from Monday to Thursday, the
//   rest of the one under way from Friday to Sunday), across a month's end
//   and a year's end; the next 30 days and the next 3 months, a short month
//   taking its last day; an event matches when it runs on any day of the
//   range.
// - Type: scholastic by the site's one rule, open as everything else, blitz
//   and rapid by the name or by under 60 minutes on each player's clock, and
//   "Run by LCA only" with any of them.
// - The address: defaults left out, a fixed order, unknown values read as
//   the default, and every query read back as written.
// Every name is made up.
import { describe, expect, it } from 'vitest'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import {
  DEFAULT_QUERY, activeFilters, addDays, addMonths, centralToday, clearedQuery, filterTournaments, hasActiveFilters, isBlitzOrRapid,
  matchesAllButState, matchesCity, matchesRegion, matchesType, matchesWhen, parseTournamentQuery, playerMinutes, tournamentQueryString, weekdayOf,
  whenRange, withoutFilter, type TournamentQuery,
} from '@/areas/events/tournamentFilters'

/** An instant: Central noon on the day, which is 18:00 UTC in winter. */
const noonOn = (day: string) => Date.parse(`${day}T18:00:00Z`)

function event(over: Partial<UnifiedTournament> = {}): UnifiedTournament {
  return {
    id: 'e1', name: 'Fixture Open', start_date: '2026-12-12', end_date: null, organizer: null, city: 'Baton Rouge', state: 'LA',
    venue: null, rating_system: null, eligibility: null, contact: null, link: null, is_lca: 1, source: 'lca', sections: [], ...over,
  }
}

describe('today, in Central time', () => {
  it('is the Louisiana date, not the UTC one, late in the evening and just after midnight', () => {
    // 9:00 PM CST on Monday, December 7, 2026 is already December 8 in UTC.
    expect(centralToday(Date.parse('2026-12-08T03:00:00Z'))).toBe('2026-12-07')
    // 12:30 AM CST on Tuesday, December 8.
    expect(centralToday(Date.parse('2026-12-08T06:30:00Z'))).toBe('2026-12-08')
    // Summer, CDT: 11:30 PM on Friday, July 2, 2027 is 04:30 UTC on July 3.
    expect(centralToday(Date.parse('2027-07-03T04:30:00Z'))).toBe('2027-07-02')
  })

  it('counts days and months on the calendar, a short month taking its last day', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28')
    expect(addMonths('2026-11-30', 3)).toBe('2027-02-28')
    expect(addMonths('2027-12-15', 3)).toBe('2028-03-15')
    expect(weekdayOf('2026-12-07')).toBe(1)
    expect(weekdayOf('2026-12-13')).toBe(0)
  })
})

describe('When: this weekend', () => {
  it.each([
    ['Monday', '2026-12-07', '2026-12-11', '2026-12-13'],
    ['Thursday', '2026-12-10', '2026-12-11', '2026-12-13'],
    ['Friday', '2026-12-11', '2026-12-11', '2026-12-13'],
    ['Saturday', '2026-12-12', '2026-12-12', '2026-12-13'],
    ['Sunday', '2026-12-13', '2026-12-13', '2026-12-13'],
  ])('on a %s (%s) it is %s to %s', (_name, today, from, to) => {
    expect(whenRange('weekend', noonOn(today))).toEqual({ from, to })
  })

  it('runs across the end of a month and the end of a year', () => {
    // Wednesday, April 28, 2027: Friday, April 30 to Sunday, May 2.
    expect(whenRange('weekend', noonOn('2027-04-28'))).toEqual({ from: '2027-04-30', to: '2027-05-02' })
    // Thursday, December 30, 2027: Friday, December 31 to Sunday, January 2, 2028.
    expect(whenRange('weekend', noonOn('2027-12-30'))).toEqual({ from: '2027-12-31', to: '2028-01-02' })
  })

  it('turns over at midnight in Louisiana, not at midnight UTC', () => {
    // 11:30 PM CST on Thursday, December 10 (05:30 UTC on Friday): still the coming weekend from Friday.
    expect(whenRange('weekend', Date.parse('2026-12-11T05:30:00Z'))).toEqual({ from: '2026-12-11', to: '2026-12-13' })
    // 11:30 PM CST on Sunday, December 13 (05:30 UTC on Monday): still that Sunday.
    expect(whenRange('weekend', Date.parse('2026-12-14T05:30:00Z'))).toEqual({ from: '2026-12-13', to: '2026-12-13' })
    // 12:30 AM CST on Monday, December 14: the next weekend.
    expect(whenRange('weekend', Date.parse('2026-12-14T06:30:00Z'))).toEqual({ from: '2026-12-18', to: '2026-12-20' })
  })

  it('keeps an event on any day of the weekend, a Thursday to Saturday event included, and leaves out the rest', () => {
    const now = noonOn('2026-12-08')
    expect(matchesWhen(event({ start_date: '2026-12-12' }), 'weekend', now)).toBe(true)
    expect(matchesWhen(event({ start_date: '2026-12-10', end_date: '2026-12-12' }), 'weekend', now)).toBe(true)
    expect(matchesWhen(event({ start_date: '2026-12-10' }), 'weekend', now)).toBe(false)
    expect(matchesWhen(event({ start_date: '2026-12-14' }), 'weekend', now)).toBe(false)
    expect(matchesWhen(event({ start_date: 'soon' }), 'weekend', now)).toBe(false)
  })
})

describe('When: the next 30 days and the next 3 months', () => {
  it('counts 30 days on from today, across the end of the year', () => {
    expect(whenRange('30-days', noonOn('2026-12-15'))).toEqual({ from: '2026-12-15', to: '2027-01-14' })
    const now = noonOn('2026-12-15')
    expect(matchesWhen(event({ start_date: '2027-01-14' }), '30-days', now)).toBe(true)
    expect(matchesWhen(event({ start_date: '2027-01-15' }), '30-days', now)).toBe(false)
  })

  it('counts 3 months on from today, a short month taking its last day', () => {
    expect(whenRange('3-months', noonOn('2026-12-07'))).toEqual({ from: '2026-12-07', to: '2027-03-07' })
    expect(whenRange('3-months', noonOn('2026-11-30'))).toEqual({ from: '2026-11-30', to: '2027-02-28' })
    const now = noonOn('2026-11-30')
    expect(matchesWhen(event({ start_date: '2027-02-28' }), '3-months', now)).toBe(true)
    expect(matchesWhen(event({ start_date: '2027-03-01' }), '3-months', now)).toBe(false)
  })

  it('has no range for any date or for past tournaments', () => {
    expect(whenRange('any', noonOn('2026-12-07'))).toBeNull()
    expect(whenRange('past', noonOn('2026-12-07'))).toBeNull()
    expect(matchesWhen(event({ start_date: '2030-01-01' }), 'any')).toBe(true)
  })
})

describe('Type', () => {
  it.each([
    ['G/30;d5', 35], ['G/90;d5', 95], ['G/90+30', 120], ['G/60;d5', 65], ['G/45 + 5', 50], ['G/5;d0', 5], ['G5 d2', 7],
    ['15+10', 25], ['3|2', 5], ['Game in 25', 25], ['SD/25 inc 5', 30], ['40/90, SD/30;d5', 125], ['25 minutes', 25],
  ])('reads %s as %i minutes a player', (control, minutes) => {
    expect(playerMinutes(control)).toBe(minutes)
  })

  it('reads text that is not a clock as nothing', () => {
    expect(playerMinutes('US Chess')).toBeNull()
    expect(playerMinutes('')).toBeNull()
    expect(playerMinutes(null)).toBeNull()
  })

  it('takes blitz and rapid from the name or a clock under 60 minutes', () => {
    expect(isBlitzOrRapid({ name: 'Fixture Friday Blitz', time_control: null })).toBe(true)
    expect(isBlitzOrRapid({ name: 'Fixture Rapid Swiss', time_control: 'G/90;d5' })).toBe(true)
    expect(isBlitzOrRapid({ name: 'Fixture Quads', time_control: 'G/30;d5' })).toBe(true)
    expect(isBlitzOrRapid({ name: 'Fixture Quads', time_control: 'G/45;d5' })).toBe(true)
    expect(isBlitzOrRapid({ name: 'Fixture Open', time_control: 'G/60;d5' })).toBe(false)
    expect(isBlitzOrRapid({ name: 'Fixture Open', time_control: null })).toBe(false)
    expect(isBlitzOrRapid({ name: 'Fixture Rapides Parish Open', time_control: null })).toBe(false)
  })

  it('sorts scholastic and open by the site\'s one rule, and Run by LCA only goes with any type', () => {
    const kids = event({ name: 'Fixture Youth Quads' })
    const bySection = event({ name: 'Fixture Fall Open', sections: [{ name: 'K-8' }] as UnifiedTournament['sections'] })
    const open = event({ name: 'Fixture Fall Open', time_control: 'G/90;d5' })
    const partner = event({ name: 'Fixture Partner Blitz', is_lca: 0, source: 'clearinghouse' })
    expect([kids, bySection, open].map((t) => matchesType(t, 'scholastic'))).toEqual([true, true, false])
    expect([kids, bySection, open].map((t) => matchesType(t, 'open'))).toEqual([false, false, true])
    expect([open, partner].map((t) => matchesType(t, 'blitz-rapid'))).toEqual([false, true])
    expect([open, partner].map((t) => matchesType(t, 'all', true))).toEqual([true, false])
    expect(matchesType(partner, 'blitz-rapid', true)).toBe(false)
    expect(matchesType(kids, 'scholastic', true)).toBe(true)
  })
})

describe('the filters together', () => {
  const now = noonOn('2026-12-08')
  const list = [
    event({ id: 'a', name: 'Fixture Weekend Open', start_date: '2026-12-12' }),
    event({ id: 'b', name: 'Fixture Coast Blitz', start_date: '2026-12-12', state: 'MS', city: 'Gulfport', is_lca: 0, source: 'clearinghouse' }),
    event({ id: 'c', name: 'Fixture Spring Open', start_date: '2027-03-20' }),
  ]

  it('keeps what every filter keeps, the state included', () => {
    const q = (over: Partial<TournamentQuery>) => filterTournaments(list, { ...DEFAULT_QUERY, ...over }, now).map((t) => t.id)
    expect(q({})).toEqual(['a', 'c'])
    expect(q({ state: 'all' })).toEqual(['a', 'b', 'c'])
    expect(q({ state: 'all', when: 'weekend' })).toEqual(['a', 'b'])
    expect(q({ state: 'MS', type: 'blitz-rapid' })).toEqual(['b'])
    expect(q({ state: 'all', q: 'gulfport' })).toEqual(['b'])
    expect(q({ state: 'all', lcaOnly: true, when: '3-months' })).toEqual(['a'])
  })

  it('does not narrow past tournaments by a date range', () => {
    const done = event({ start_date: '2026-10-01', status: 'completed' })
    expect(matchesAllButState(done, { ...DEFAULT_QUERY, when: 'past' }, now)).toBe(true)
  })
})

describe('the address', () => {
  it('leaves the defaults out, so the bare page is the default view', () => {
    expect(tournamentQueryString(DEFAULT_QUERY)).toBe('')
    expect(parseTournamentQuery(new URLSearchParams(''))).toEqual(DEFAULT_QUERY)
  })

  it('writes every filter in a fixed order and reads it back as written', () => {
    const query: TournamentQuery = { view: 'map', when: '3-months', type: 'blitz-rapid', lcaOnly: true, state: 'MS', q: 'bayou & co', rated: true, here: true, partnerOnly: false, city: 'Gulfport', region: 'North Louisiana' }
    const text = tournamentQueryString(query)
    expect(text).toBe('?view=map&q=bayou+%26+co&state=MS&when=3-months&type=blitz-rapid&lca=1&city=Gulfport&region=north-louisiana&rated=1&here=1')
    expect(parseTournamentQuery(new URLSearchParams(text))).toEqual(query)
  })

  it.each([
    { view: 'map' }, { when: 'weekend' }, { when: 'past' }, { type: 'scholastic', lcaOnly: true }, { state: 'out-of-state' },
    { state: 'all', when: '30-days', type: 'open' }, { q: 'Fixture Open' },
  ] as Array<Partial<TournamentQuery>>)('reads back %o', (over) => {
    const query = { ...DEFAULT_QUERY, ...over }
    expect(parseTournamentQuery(new URLSearchParams(tournamentQueryString(query)))).toEqual(query)
  })

  it('reads an unknown value as the default, and a state code whatever its case', () => {
    const query = parseTournamentQuery(new URLSearchParams('view=globe&when=someday&type=bullet&lca=yes&state=ms'))
    expect(query).toEqual({ ...DEFAULT_QUERY, state: 'MS' })
    expect(parseTournamentQuery(new URLSearchParams('state=nowhere')).state).toBe('LA')
  })

  it('says when a filter narrows the list, and clears them all keeping the view', () => {
    expect(hasActiveFilters(DEFAULT_QUERY)).toBe(false)
    expect(hasActiveFilters({ ...DEFAULT_QUERY, view: 'map' })).toBe(false)
    expect(hasActiveFilters({ ...DEFAULT_QUERY, q: '   ' })).toBe(false)
    for (const over of [{ q: 'x' }, { state: 'all' }, { when: 'past' }, { type: 'open' }, { lcaOnly: true }] as Array<Partial<TournamentQuery>>) {
      expect(hasActiveFilters({ ...DEFAULT_QUERY, ...over })).toBe(true)
    }
    expect(clearedQuery({ ...DEFAULT_QUERY, view: 'map', when: 'past', state: 'all' })).toEqual({ ...DEFAULT_QUERY, view: 'map' })
  })
})

describe('Where: a town or a region, and partner events only', () => {
  const now = noonOn('2026-12-08')
  const list = [
    event({ id: 'no', city: 'New Orleans' }),
    event({ id: 'br', city: 'Baton Rouge', is_lca: 0, source: 'clearinghouse' }),
    event({ id: 'sh', city: 'Shreveport' }),
    event({ id: 'mo', city: ' monroe ', is_lca: 0, source: 'clearinghouse' }),
    event({ id: 'xx', city: 'Nowhereville' }),
    event({ id: 'nc', city: null }),
  ]
  const ids = (over: Partial<TournamentQuery>) => filterTournaments(list, { ...DEFAULT_QUERY, ...over }, now).map((t) => t.id)

  it('keeps one town, whatever its case and spacing', () => {
    expect(ids({ city: 'new orleans' })).toEqual(['no'])
    expect(ids({ city: 'Monroe' })).toEqual(['mo'])
    expect(ids({ city: 'Lafayette' })).toEqual([])
    expect(matchesCity({ city: null }, '')).toBe(true)
    expect(matchesCity({ city: null }, 'Monroe')).toBe(false)
  })

  it('keeps one region, by the town\'s region', () => {
    expect(ids({ region: 'North Louisiana' })).toEqual(['sh', 'mo'])
    expect(ids({ region: 'Baton Rouge / East Central' })).toEqual(['br'])
    expect(ids({ region: 'Lafayette / South Central' })).toEqual([])
    expect(matchesRegion({ city: 'Nowhereville' }, null)).toBe(true)
    expect(matchesRegion({ city: 'Nowhereville' }, 'North Louisiana')).toBe(false)
  })

  it('keeps partner events only, the opposite of Run by LCA only', () => {
    expect(ids({ partnerOnly: true })).toEqual(['br', 'mo'])
    expect(ids({ lcaOnly: true })).toEqual(['no', 'sh', 'xx', 'nc'])
    expect(ids({ partnerOnly: true, region: 'North Louisiana' })).toEqual(['mo'])
    expect(matchesType(list[0], 'all', false, true)).toBe(false)
    expect(matchesType(list[1], 'all', false, true)).toBe(true)
  })

  it('writes and reads them in the address, with defaults left out', () => {
    expect(tournamentQueryString({ ...DEFAULT_QUERY, city: 'New Orleans' })).toBe('?city=New+Orleans')
    expect(tournamentQueryString({ ...DEFAULT_QUERY, region: 'North Louisiana' })).toBe('?region=north-louisiana')
    expect(tournamentQueryString({ ...DEFAULT_QUERY, partnerOnly: true })).toBe('?partner=1')
    for (const over of [{ city: 'Baton Rouge' }, { region: 'Lake Charles / Southwestern' }, { partnerOnly: true }] as Array<Partial<TournamentQuery>>) {
      const query = { ...DEFAULT_QUERY, ...over }
      expect(parseTournamentQuery(new URLSearchParams(tournamentQueryString(query)))).toEqual(query)
    }
  })

  it('reads lca=0 as partner events only, and lca=1 with partner=1 as LCA only', () => {
    expect(parseTournamentQuery(new URLSearchParams('lca=0')).partnerOnly).toBe(true)
    const both = parseTournamentQuery(new URLSearchParams('lca=1&partner=1'))
    expect(both.lcaOnly).toBe(true)
    expect(both.partnerOnly).toBe(false)
  })

  it('reads every address that worked before exactly as before', () => {
    const old = parseTournamentQuery(new URLSearchParams('when=weekend&type=scholastic&rated=1&lca=1&here=1&state=all&q=open'))
    expect(old).toEqual({ ...DEFAULT_QUERY, when: 'weekend', type: 'scholastic', rated: true, lcaOnly: true, here: true, state: 'all', q: 'open' })
  })

  it('reads an unknown region and a spaced or oversized town as safe values', () => {
    expect(parseTournamentQuery(new URLSearchParams('region=mars')).region).toBeNull()
    expect(parseTournamentQuery(new URLSearchParams('city=%20%20New%20%20Orleans%20')).city).toBe('New Orleans')
    expect(parseTournamentQuery(new URLSearchParams(`city=${'x'.repeat(200)}`)).city).toHaveLength(80)
  })

  it('says they narrow the list, shows them as chips and takes them off', () => {
    for (const over of [{ city: 'Lafayette' }, { region: 'North Louisiana' }, { partnerOnly: true }] as Array<Partial<TournamentQuery>>) {
      expect(hasActiveFilters({ ...DEFAULT_QUERY, ...over })).toBe(true)
    }
    const all = { ...DEFAULT_QUERY, state: 'all' as const, city: 'Lafayette', region: 'North Louisiana' as const, partnerOnly: true }
    expect(activeFilters(all).map((f) => f.label)).toEqual(['Type: Run by another group only', 'Town: Lafayette', 'Region: North Louisiana'])
    expect(withoutFilter(withoutFilter(withoutFilter(all, 'city'), 'region'), 'partnerOnly')).toEqual({ ...DEFAULT_QUERY, state: 'all' })
  })
})
