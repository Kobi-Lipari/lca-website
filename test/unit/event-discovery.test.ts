// test/unit/event-discovery.test.ts
// The rules of the events list (domain/events/discovery.ts): the When ranges,
// an event's type, status and next price step, the URL round trip, and a
// partner's link. Every name is made up.
import { describe, expect, it } from 'vitest'
import {
  addDays, addMonths, apiQueryString, appliedChips, centralDay, clearedEventsQuery, DEFAULT_EVENTS_QUERY, eventPrices, eventsQueryString,
  eventStatus, eventType, inRegion, parseEventsQuery, playerMinutes, safeExternalUrl, touchesRange, whenRange, withoutChip,
} from '../../domain/events/discovery'

const parse = (q: string) => parseEventsQuery(new URLSearchParams(q))

describe('days and When', () => {
  it('reads today in Central time, not UTC', () => {
    // 03:00 UTC on Dec 10 is 21:00 on Dec 9 in Chicago.
    expect(centralDay(Date.UTC(2026, 11, 10, 3, 0))).toBe('2026-12-09')
    expect(centralDay(Date.UTC(2026, 11, 10, 7, 0))).toBe('2026-12-10')
  })

  it('adds days and months, ending a short month on its last day', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28')
  })

  it('makes This weekend the coming Friday to Sunday, today on Friday and Saturday, and only today on Sunday', () => {
    // 2026-12-09 is a Wednesday.
    expect(whenRange('weekend', '2026-12-09')).toEqual({ from: '2026-12-11', to: '2026-12-13' })
    expect(whenRange('weekend', '2026-12-11')).toEqual({ from: '2026-12-11', to: '2026-12-13' })
    expect(whenRange('weekend', '2026-12-12')).toEqual({ from: '2026-12-12', to: '2026-12-13' })
    expect(whenRange('weekend', '2026-12-13')).toEqual({ from: '2026-12-13', to: '2026-12-13' })
  })

  it('runs the 30 days and 3 months from today, Any time with no end, and Pick dates on its own days', () => {
    expect(whenRange('30-days', '2026-12-09')).toEqual({ from: '2026-12-09', to: '2027-01-08' })
    expect(whenRange('3-months', '2026-12-09')).toEqual({ from: '2026-12-09', to: '2027-03-09' })
    expect(whenRange('any', '2026-12-09')).toEqual({ from: '2026-12-09', to: null })
    expect(whenRange('dates', '2026-12-09', { from: '2027-02-01', to: '2027-02-28' })).toEqual({ from: '2027-02-01', to: '2027-02-28' })
  })

  it('keeps a multi-day event whose any day falls in the range', () => {
    const range = { from: '2026-12-12', to: '2026-12-13' }
    expect(touchesRange('2026-12-11', '2026-12-12', range)).toBe(true)
    expect(touchesRange('2026-12-13', null, range)).toBe(true)
    expect(touchesRange('2026-12-10', '2026-12-11', range)).toBe(false)
    expect(touchesRange('2026-12-14', null, range)).toBe(false)
  })
})

describe('an event\'s type', () => {
  it.each([
    ['G/90+30', 120], ['15+10', 25], ['G/30;d5', 35], ['40/90, SD/30', 120], ['soon', null], ['', null],
  ])('reads %s as %s minutes', (clock, minutes) => expect(playerMinutes(clock)).toBe(minutes))

  it('says FIDE, blitz, quick, scholastic or classical', () => {
    expect(eventType({ name: 'Bayou Open', ratingSystem: 'FIDE' })).toBe('fide')
    expect(eventType({ name: 'Zydeco Blitz' })).toBe('blitz')
    expect(eventType({ name: 'Evening Event', timeControl: '5+3' })).toBe('blitz')
    expect(eventType({ name: 'Spring Rapid' })).toBe('quick')
    expect(eventType({ name: 'Evening Event', timeControl: 'G/30;d5' })).toBe('quick')
    expect(eventType({ name: 'Spring Scholastic Championship' })).toBe('scholastic')
    expect(eventType({ name: 'Open', sectionNames: ['K-3', 'K-12'] })).toBe('scholastic')
    expect(eventType({ name: 'Bayou Open', timeControl: 'G/90+30', ratingSystem: 'US Chess' })).toBe('classical')
  })
})

describe('Region', () => {
  const at = (state: string | null, louisianaRegion: string | null = null) => ({ state, louisianaRegion })
  it('is Louisiana and its neighbors by default', () => {
    for (const s of ['LA', 'MS', 'TX', 'AL']) expect(inRegion('nearby', at(s))).toBe(true)
    expect(inRegion('nearby', at('FL'))).toBe(false)
    expect(inRegion('nearby', at(null))).toBe(false)
  })
  it('narrows to a state or one of Louisiana\'s regions', () => {
    expect(inRegion('mississippi', at('MS'))).toBe(true)
    expect(inRegion('mississippi', at('LA'))).toBe(false)
    expect(inRegion('louisiana', at('la'))).toBe(true)
    expect(inRegion('north-louisiana', at('LA', 'north-louisiana'))).toBe(true)
    expect(inRegion('north-louisiana', at('LA', 'new-orleans-metro'))).toBe(false)
    expect(inRegion('north-louisiana', at('MS', 'north-louisiana'))).toBe(false)
  })
})

describe('status and price', () => {
  const lca = { source: 'lca' as const, status: 'upcoming', registrationStatus: 'open', registered: 10, capacity: 40, start: '2027-01-16', end: null }
  it('says open, full, closed, announced, in progress and completed in words', () => {
    expect(eventStatus(lca, '2026-12-09')).toBe('open')
    expect(eventStatus({ ...lca, registered: 40 }, '2026-12-09')).toBe('full')
    expect(eventStatus({ ...lca, capacity: null, registered: 400 }, '2026-12-09')).toBe('open')
    expect(eventStatus({ ...lca, registrationStatus: 'closed' }, '2026-12-09')).toBe('closed')
    expect(eventStatus({ ...lca, registrationStatus: 'draft' }, '2026-12-09')).toBe('announced')
    expect(eventStatus(lca, '2027-01-16')).toBe('in_progress')
    expect(eventStatus({ ...lca, end: '2027-01-17' }, '2027-01-17')).toBe('in_progress')
    expect(eventStatus(lca, '2027-01-17')).toBe('completed')
    expect(eventStatus({ ...lca, status: 'completed' }, '2026-12-09')).toBe('completed')
  })
  it('lists every partner listing as listed until its last day has gone', () => {
    const partner = { source: 'partner' as const, status: null, registrationStatus: null, registered: null, capacity: null, start: '2027-01-16', end: null }
    expect(eventStatus(partner, '2026-12-09')).toBe('listed')
    expect(eventStatus(partner, '2027-01-17')).toBe('completed')
  })

  const fees = [{ regular: 40, early: 30, late: 50 }, { regular: 25, early: 20, late: null }]
  it('shows the early price through its deadline and the regular price the day after', () => {
    expect(eventPrices({ fees, earlyDeadline: '2026-12-20', lateAfter: '2027-01-14' }, '2026-12-20')).toEqual({ price_now: 20, price_next: 25, next_price_change: '2026-12-21' })
  })
  it('shows the regular price with the late step ahead, then the late price', () => {
    expect(eventPrices({ fees, earlyDeadline: '2026-12-20', lateAfter: '2027-01-14' }, '2026-12-21')).toEqual({ price_now: 25, price_next: 50, next_price_change: '2027-01-14' })
    expect(eventPrices({ fees, earlyDeadline: '2026-12-20', lateAfter: '2027-01-14' }, '2027-01-14')).toEqual({ price_now: 50, price_next: null, next_price_change: null })
  })
  it('invents no step an event does not have', () => {
    expect(eventPrices({ fees: [{ regular: 25, early: null, late: null }], earlyDeadline: null, lateAfter: null }, '2026-12-09')).toEqual({ price_now: 25, price_next: null, next_price_change: null })
    expect(eventPrices({ fees: [], earlyDeadline: null, lateAfter: null }, '2026-12-09')).toEqual({ price_now: null, price_next: null, next_price_change: null })
    // An early price with no deadline set never counts as a step.
    // Some sections free and some not: the dearest price today comes too, so no page writes "Free" alone.
    const mixed = [{ regular: 30, early: 25, late: 40 }, { regular: 0, early: null, late: 0 }]
    expect(eventPrices({ fees: mixed, earlyDeadline: null, lateAfter: null }, '2026-12-09')).toEqual({ price_now: 0, price_next: null, next_price_change: null, price_top: 30 })
    expect(eventPrices({ fees: mixed, earlyDeadline: null, lateAfter: '2026-12-01' }, '2026-12-09').price_top).toBe(40)
    expect(eventPrices({ fees: [{ regular: 0, early: null, late: null }], earlyDeadline: null, lateAfter: null }, '2026-12-09').price_top).toBeUndefined()
    expect(eventPrices({ fees: [{ regular: 25, early: 20, late: null }], earlyDeadline: null, lateAfter: null }, '2026-12-09').price_now).toBe(25)
  })
})

describe('the address bar', () => {
  it('opens the unfiltered list from a bare address, and writes it back bare', () => {
    expect(parse('')).toEqual(DEFAULT_EVENTS_QUERY)
    expect(eventsQueryString(DEFAULT_EVENTS_QUERY)).toBe('')
  })

  it('round-trips every filter, the sort, the view and the open preview, in one fixed order', () => {
    const q = parse('event=bayou-open&sort=name&region=mississippi&type=quick&when=30-days&view=map')
    expect(q).toMatchObject({ view: 'map', when: '30-days', type: 'quick', region: 'mississippi', sort: 'name', event: 'bayou-open' })
    const text = eventsQueryString(q)
    expect(text).toBe('?view=map&when=30-days&type=quick&region=mississippi&sort=name&event=bayou-open')
    expect(parse(text)).toEqual(q)
  })

  it('omits list from the address, and holds picked dates', () => {
    expect(eventsQueryString({ ...DEFAULT_EVENTS_QUERY, view: 'list' })).toBe('')
    const q = parse('when=dates&from=2027-02-01&to=2027-02-28')
    expect(eventsQueryString(q)).toBe('?when=dates&from=2027-02-01&to=2027-02-28')
    expect(parse('when=dates&from=2027-02-28&to=2027-02-01')).toMatchObject({ from: '2027-02-01', to: '2027-02-28' })
  })

  it('drops what it does not know, so an old or hand-typed link opens the default', () => {
    expect(parse('view=globe&when=sometime&type=chess960&region=mars&sort=luck&from=tomorrow')).toEqual(DEFAULT_EVENTS_QUERY)
    expect(parse('when=dates')).toMatchObject({ when: 'any' })
    expect(parse('from=2027-02-30&when=dates')).toMatchObject({ when: 'any', from: null })
  })

  it('keeps the results tab on the list, since the other views do not apply to past results', () => {
    expect(parse('tab=results&view=map')).toMatchObject({ tab: 'results', view: 'list' })
    expect(eventsQueryString(parse('tab=results'))).toBe('?tab=results')
  })

  it('never sends the view or the open preview to the API, and reaches back for the Results tab', () => {
    const q = parse('view=table&event=x&type=blitz&sort=name')
    expect(apiQueryString(q, '2026-12-09')).toBe('?type=blitz&sort=name')
    expect(apiQueryString(parse('tab=results'), '2026-12-09')).toBe('?to=2026-12-08&from=1900-01-01')
    expect(apiQueryString(parse('when=weekend'), '2026-12-09')).toBe('?when=weekend')
  })

  it('draws a chip for each applied filter, removes one at a time and clears all', () => {
    const q = parse('when=weekend&type=fide&region=texas&q=bayou&sort=name&view=table')
    expect(appliedChips(q).map((c) => [c.key, c.label])).toEqual([['when', 'This weekend'], ['type', 'FIDE'], ['region', 'Texas'], ['q', '"bayou"']])
    expect(appliedChips(withoutChip(q, 'type')).map((c) => c.key)).toEqual(['when', 'region', 'q'])
    // Clear all restores the full list and keeps the view and the sort.
    expect(appliedChips(clearedEventsQuery(q))).toEqual([])
    expect(clearedEventsQuery(q)).toMatchObject({ view: 'table', sort: 'name' })
    expect(clearedEventsQuery(parse('sort=distance&type=blitz')).sort).toBe('soonest')
  })
})

describe('a partner\'s link', () => {
  it('gives a bare address https:// and keeps a full one', () => {
    expect(safeExternalUrl('chess.example.org/entry')).toBe('https://chess.example.org/entry')
    expect(safeExternalUrl(' http://chess.example.org ')).toBe('http://chess.example.org/')
  })
  it('refuses what cannot be opened', () => {
    for (const bad of [null, undefined, '', 'javascript:alert(1)', 'mailto:td@example.org', 'not a link', 'localhost', 'https://', 'ftp://example.org']) {
      expect(safeExternalUrl(bad), String(bad)).toBeNull()
    }
  })
})
