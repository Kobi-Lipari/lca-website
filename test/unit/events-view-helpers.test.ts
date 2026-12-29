// test/unit/events-view-helpers.test.ts
// What the events list's four views share (src/areas/events/components/discovery/eventsView.ts): months, weeks,
// places, the words for an entry count and a price, and the adapter to the feed's row the Map was drawn for.
// Every name is made up.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EventRow } from '@domain/contracts'
import {
  eventPath, fillPercent, groupByMonth, groupByWeek, monthLabel, placeOf, priceWords, rangeWords, registeredWords, statusWords, toUnified, unifiedKey, weekKey, weekLabel,
} from '@/areas/events/components/discovery/eventsView'

const lca = (over: Partial<Extract<EventRow, { source: 'lca' }>> = {}): EventRow => ({
  source: 'lca', id: 'fall-open', slug: 'fall-open', name: 'Fall Open', start_date: '2026-10-24', end_date: null, city: 'Kenner', state: 'LA', venue: null, type: 'classical',
  rating_system: null, eligibility: null, organizer: 'Example Chess Club', status: 'open', external_url: null, registered_count: 23, capacity: 60, price_now: 30, price_next: 40, next_price_change: '2026-10-20', ...over,
})
const partner = (over: Partial<Extract<EventRow, { source: 'partner' }>> = {}): EventRow => ({
  source: 'partner', id: 'p-1', slug: 'p-1', name: 'Partner Open', start_date: '2026-11-07', end_date: null, city: 'Gulfport', state: 'MS', venue: null, type: 'classical',
  rating_system: null, eligibility: null, organizer: null, status: 'listed', external_url: null, ...over,
})

// A day is written without its year only in that year in Louisiana, so the clock is held in October 2026, the year of
// these rows.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-10-08T17:00:00Z'))
})
afterEach(() => { vi.useRealTimers() })

describe('months and weeks', () => {
  it('groups consecutive rows under their month and names it', () => {
    const groups = groupByMonth([lca(), lca({ id: 'b', start_date: '2026-10-31' }), partner()])
    expect(groups.map((g) => [g.key, g.rows.length])).toEqual([['2026-10', 2], ['2026-11', 1]])
    expect(monthLabel('2026-10')).toBe('October 2026')
    expect(monthLabel('')).toBe('Date to be confirmed')
  })

  it('groups under the Monday of the week, Sunday with the week before it', () => {
    expect(weekKey({ start_date: '2026-10-24' })).toBe('2026-10-19') // a Saturday
    expect(weekKey({ start_date: '2026-10-25' })).toBe('2026-10-19') // a Sunday
    expect(weekKey({ start_date: '2026-10-26' })).toBe('2026-10-26') // a Monday
    expect(weekLabel('2026-10-19')).toBe('Week of Mon, Oct 19')
    expect(groupByWeek([lca(), lca({ id: 'b', start_date: '2026-10-25' }), lca({ id: 'c', start_date: '2026-10-26' })]).map((g) => g.rows.length)).toEqual([2, 1])
  })

  it('says the range of days shown, one day alone', () => {
    expect(rangeWords([lca(), partner()])).toBe('Showing Sat, Oct 24 to Sat, Nov 7')
    expect(rangeWords([lca()])).toBe('Showing Sat, Oct 24')
    expect(rangeWords([])).toBe('')
  })
})

describe('words', () => {
  it('names a place by its state only outside Louisiana', () => {
    expect(placeOf({ city: 'Kenner', state: 'LA' })).toBe('Kenner')
    expect(placeOf({ city: 'Gulfport', state: 'MS' })).toBe('Gulfport, MS')
    expect(placeOf({ city: 'Mobile, AL', state: 'AL' })).toBe('Mobile, AL')
    expect(placeOf({ city: null, state: 'TX' })).toBe('TX')
    expect(placeOf({ city: null, state: 'LA' })).toBe('')
  })

  it('gives an entry count and a bar for an LCA row, and nothing for a partner row', () => {
    expect(registeredWords(lca())).toBe('23 of 60 registered')
    expect(registeredWords(lca({ capacity: null }))).toBe('23 registered')
    expect(registeredWords(partner())).toBeNull()
    expect(fillPercent(lca())).toBe(38)
    expect(fillPercent(lca({ registered_count: 90 }))).toBe(100)
    expect(fillPercent(lca({ capacity: null }))).toBeNull()
    expect(fillPercent(partner())).toBeNull()
  })

  it('gives the price now and the step ahead for an LCA row, and no price for a partner row', () => {
    expect(priceWords(lca())).toBe('From $30, $40 from Tue, Oct 20')
    expect(priceWords(lca({ price_next: null, next_price_change: null }))).toBe('From $30')
    expect(priceWords(lca({ price_now: 0, price_next: null, next_price_change: null }))).toBe('Free')
    expect(priceWords(lca({ price_now: 0, price_top: 30, price_next: null, next_price_change: null }))).toBe('Free to $30')
    expect(priceWords(lca({ price_now: null }))).toBeNull()
    expect(priceWords(partner())).toBeNull()
  })

  it('says each status in words', () => {
    expect(statusWords(lca())).toBe('Registration open')
    expect(statusWords(lca({ status: 'announced' }))).toBe('Opens soon')
    expect(statusWords(lca({ status: 'full' }))).toBe('Event full')
    expect(statusWords(lca({ status: 'closed' }))).toBe('Registration closed')
    expect(statusWords(lca({ status: 'in_progress' }))).toBe('In progress')
    expect(statusWords(lca({ status: 'completed' }))).toBe('Completed')
    expect(statusWords(partner())).toBe('Outside organizer')
  })
})

describe('where an event lives and what the Map is given', () => {
  it('sends an LCA event to its page and a partner listing to its own', () => {
    expect(eventPath(lca())).toBe('/tournaments/fall-open')
    expect(eventPath(partner())).toBe('/tournaments/p/p-1')
  })

  it('hands the Map the feed\'s row: LCA rows with their count, partner rows with none', () => {
    expect(toUnified(lca())).toMatchObject({ source: 'lca', is_lca: 1, registered_count: 23, max_players: 60, registration_status: 'open' })
    expect(toUnified(partner())).toMatchObject({ source: 'clearinghouse', is_lca: 0, registered_count: null, max_players: null, registration_status: null, link: null })
    expect(unifiedKey(lca())).toBe('lca-fall-open')
    expect(unifiedKey(partner())).toBe('clearinghouse-p-1')
  })
})
