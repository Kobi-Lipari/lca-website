// The Glass panel's pure words and picks (domain/events/homeHero.ts): the countdown, the day ranges,
// side events on the same weekend and the status line's facts. Every name is made up.
import { describe, expect, it } from 'vitest'
import {
  calendarSummary, countdownWords, dateRangeWords, daysAwayOf, nextUpcoming, shortDayWords, sideEventsOf, weekdayRangeWords, type PanelEvent,
} from '@domain/events/homeHero'

/** Friday, Dec 11, 2026, noon in Louisiana (CST, UTC-6). */
const NOW = Date.parse('2026-12-11T18:00:00Z')

function ev(id: string, start: string, end: string | null = null, o: Partial<PanelEvent> = {}): PanelEvent {
  return { id, source: 'lca', name: `Event ${id}`, start_date: start, end_date: end, state: 'LA', city: 'New Orleans', venue: null, ...o }
}

describe('countdownWords', () => {
  it.each([
    [36, 'In 5 weeks'],
    [14, 'In 2 weeks'],
    [20, 'In 2 weeks'],
    [13, 'In 13 days'],
    [3, 'In 3 days'],
    [2, 'In 2 days'],
    [1, 'Tomorrow'],
    [0, 'Today'],
    [-1, 'On now'],
    [-2, 'On now'],
  ])('%i days away reads %s', (days, words) => {
    expect(countdownWords(days)).toBe(words)
  })
  it('says nothing when the distance is not known', () => {
    expect(countdownWords(null)).toBeNull()
    expect(countdownWords(undefined)).toBeNull()
    expect(countdownWords(Number.NaN)).toBeNull()
  })
  it('has no dash and no hyphen in any sentence', () => {
    for (const d of [-3, 0, 1, 5, 14, 40]) expect(countdownWords(d)).not.toMatch(/[-–—]/)
  })
})

describe('day ranges', () => {
  it('writes a range inside a month with an en dash', () => {
    expect(dateRangeWords('2027-01-16', '2027-01-18')).toBe('Jan 16–18')
  })
  it('writes a range across months with both months', () => {
    expect(dateRangeWords('2027-01-31', '2027-02-01')).toBe('Jan 31–Feb 1')
  })
  it('writes one day alone, and ignores an end that is not after the start', () => {
    expect(dateRangeWords('2027-01-16')).toBe('Jan 16')
    expect(dateRangeWords('2027-01-16', '2027-01-16')).toBe('Jan 16')
    expect(dateRangeWords('2027-01-16', '2027-01-10')).toBe('Jan 16')
    expect(dateRangeWords('nonsense')).toBe('')
  })
  it('names the weekdays of an event', () => {
    expect(weekdayRangeWords('2027-01-16', '2027-01-18')).toBe('Saturday to Monday')
    expect(weekdayRangeWords('2027-01-16')).toBe('Saturday')
    expect(weekdayRangeWords('2027-01-16', null)).toBe('Saturday')
  })
  it('writes a side event\'s day with its weekday', () => {
    expect(shortDayWords('2027-01-17')).toBe('Sun, Jan 17')
    expect(shortDayWords('x')).toBe('')
  })
})

describe('sideEventsOf', () => {
  const hero = ev('hero', '2027-01-16', '2027-01-18')
  const NOW_JAN = Date.parse('2027-01-10T18:00:00Z')

  it('keeps same weekend, same city events, earliest first', () => {
    const blitz = ev('b', '2027-01-17')
    const scholastic = ev('a', '2027-01-17')
    const friday = ev('c', '2027-01-15')
    const out = sideEventsOf(hero, [blitz, hero, scholastic, friday], NOW_JAN)
    expect(out.map((e) => e.id)).toEqual(['c', 'a', 'b'])
  })
  it('never includes the hero itself', () => {
    expect(sideEventsOf(hero, [hero], NOW_JAN)).toEqual([])
  })
  it('leaves out another weekend, another city and completed events', () => {
    const later = ev('later', '2027-01-23')
    const elsewhere = ev('far', '2027-01-17', null, { city: 'Shreveport' })
    const done = ev('done', '2027-01-17', null, { status: 'completed' })
    expect(sideEventsOf(hero, [later, elsewhere, done], NOW_JAN)).toEqual([])
  })
  it('takes the same venue in another spelling of the city, and the city in another case', () => {
    const venue = ev('v', '2027-01-17', null, { city: 'Metairie', venue: 'Hall One' })
    const heroVenue = ev('h', '2027-01-16', '2027-01-17', { city: 'Kenner', venue: ' hall one ' })
    expect(sideEventsOf(heroVenue, [venue], NOW_JAN).map((e) => e.id)).toEqual(['v'])
    const shout = ev('s', '2027-01-17', null, { city: 'NEW ORLEANS ' })
    expect(sideEventsOf(hero, [shout], NOW_JAN).map((e) => e.id)).toEqual(['s'])
  })
  it('does not match two events that both lack a city and a venue', () => {
    const a = ev('a', '2027-01-16', null, { city: null })
    const b = ev('b', '2027-01-17', null, { city: '' })
    expect(sideEventsOf(a, [b], NOW_JAN)).toEqual([])
  })
  it('counts the Monday of a long weekend as part of it, but not Tuesday', () => {
    const monday = ev('m', '2027-01-18')
    const tuesday = ev('t', '2027-01-19')
    expect(sideEventsOf(hero, [monday, tuesday], NOW_JAN).map((e) => e.id)).toEqual(['m'])
  })
  it('treats a weekday event with no weekend day as having no side events', () => {
    const midweek = ev('mid', '2027-01-12', '2027-01-13')
    expect(sideEventsOf(midweek, [ev('x', '2027-01-12')], NOW_JAN)).toEqual([])
  })
  it('catches an event that runs into the weekend from earlier in the week', () => {
    const long = ev('long', '2027-01-13', '2027-01-17')
    expect(sideEventsOf(hero, [long], NOW_JAN).map((e) => e.id)).toEqual(['long'])
  })
  it('does not depend on the order of the feed, and handles no hero or no list', () => {
    const a = ev('a', '2027-01-17')
    const b = ev('b', '2027-01-17')
    expect(sideEventsOf(hero, [a, b], NOW_JAN)).toEqual(sideEventsOf(hero, [b, a], NOW_JAN))
    expect(sideEventsOf(null, [a], NOW_JAN)).toEqual([])
    expect(sideEventsOf(hero, null, NOW_JAN)).toEqual([])
  })
  it('leaves out events whose last day has gone', () => {
    const over = ev('over', '2027-01-16', '2027-01-17')
    expect(sideEventsOf(hero, [over], Date.parse('2027-01-19T18:00:00Z'))).toEqual([])
  })
})

describe('calendarSummary', () => {
  it('counts Louisiana events not yet over and finds the next day', () => {
    const list = [
      ev('a', '2027-01-16', '2027-01-18'),
      ev('b', '2027-01-17'),
      ev('old', '2026-11-01', null),
      ev('done', '2026-12-20', null, { status: 'completed' }),
      ev('tx', '2026-12-19', null, { state: 'TX' }),
    ]
    expect(calendarSummary(list, NOW)).toEqual({ count: 2, nextDay: '2027-01-16' })
  })
  it('reads today as the next day while an event is under way', () => {
    expect(calendarSummary([ev('a', '2026-12-10', '2026-12-12')], NOW)).toEqual({ count: 1, nextDay: '2026-12-11' })
  })
  it('is empty with nothing listed', () => {
    expect(calendarSummary([], NOW)).toEqual({ count: 0, nextDay: null })
    expect(calendarSummary(null, NOW)).toEqual({ count: 0, nextDay: null })
  })
})

describe('daysAwayOf and nextUpcoming', () => {
  it('counts whole Central days, negative once started', () => {
    expect(daysAwayOf({ start_date: '2027-01-16' }, NOW)).toBe(36)
    expect(daysAwayOf({ start_date: '2026-12-11' }, NOW)).toBe(0)
    expect(daysAwayOf({ start_date: '2026-12-09' }, NOW)).toBe(-2)
    expect(daysAwayOf({ start_date: 'soon' }, NOW)).toBeNull()
  })
  it('finds the first Louisiana event not over, ties to the lower id', () => {
    const list = [ev('z', '2027-01-16'), ev('b', '2027-01-16'), ev('late', '2027-03-01'), ev('tx', '2026-12-20', null, { state: 'TX' }), ev('done', '2026-12-12', null, { status: 'completed' }), ev('old', '2026-12-01')]
    expect(nextUpcoming(list, NOW)?.id).toBe('b')
    expect(nextUpcoming([], NOW)).toBeNull()
    expect(nextUpcoming(null, NOW)).toBeNull()
  })
  it('keeps an event under way as the next one', () => {
    expect(nextUpcoming([ev('now', '2026-12-10', '2026-12-12'), ev('later', '2027-01-16')], NOW)?.id).toBe('now')
  })
})
