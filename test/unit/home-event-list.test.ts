// test/unit/home-event-list.test.ts
//
// The event list's rules (src/components/home/homeRows.ts, eventWords.ts) and the side cards' data
// (src/components/home/sideCardData.ts), as plain functions.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiChampion } from '@/areas/events/api'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { EVENT_FILTERS, LIST_COUNT, countWords, filterRows, listRows, listSummary, monthsWords } from '@/components/home/homeRows'
import { eventTags, rowDates } from '@/components/home/eventWords'
import { newestStateChampion, nextScholastic, scholasticHref, sideData, weekendHref } from '@/components/home/sideCardData'

// The clock is held, so the year a date carries (only when it is not the current year) does not depend on the day the test runs.
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2027-01-14T18:00:00Z')) })
afterEach(() => { vi.useRealTimers() })

const t = (id: string, start: string, extra: Partial<UnifiedTournament> = {}): UnifiedTournament => ({
  id, name: id, start_date: start, end_date: null, organizer: null, city: 'New Orleans', state: 'LA', venue: null, rating_system: null,
  eligibility: null, contact: null, link: null, is_lca: 1, source: 'lca', status: 'upcoming', sections: [], ...extra,
})
const partner = (id: string, start: string, extra: Partial<UnifiedTournament> = {}) => t(id, start, { is_lca: 0, source: 'clearinghouse', ...extra })
const champ = (id: string, year: number, extra: Partial<ApiChampion> = {}): ApiChampion =>
  ({ id, year, title: 'T', champion: `Name ${id}`, notes: null, tournament_id: null, tournament_name: null, kind: 'state', photo_url: null, ...extra })

describe('listRows', () => {
  it('keeps Louisiana events not yet over, soonest first, the hero\'s event included', () => {
    const rows = listRows([t('b', '2027-01-20'), t('a', '2027-01-10'), t('tx', '2027-01-05', { state: 'TX' }), t('done', '2027-01-06', { status: 'completed' }), t('old', '2026-12-01')], '2026-12-11')
    expect(rows.map((r) => r.id)).toEqual(['a', 'b'])
  })

  it('keeps an event that began before today and runs on', () => {
    expect(listRows([t('run', '2026-12-10', { end_date: '2026-12-12' })], '2026-12-11').map((r) => r.id)).toEqual(['run'])
    expect(listRows([t('over', '2026-12-09', { end_date: '2026-12-10' })], '2026-12-11')).toEqual([])
  })

  it('stops at LIST_COUNT', () => {
    const many = Array.from({ length: LIST_COUNT + 5 }, (_, i) => t(`e${String(i).padStart(2, '0')}`, '2027-01-10'))
    expect(listRows(many, '2026-12-11')).toHaveLength(LIST_COUNT)
  })
})

describe('filterRows', () => {
  const rows = [
    t('open', '2027-01-16'),
    t('blitz', '2027-01-17', { name: 'Blitz Night' }),
    t('youth', '2027-01-17', { name: 'Youth Chess Meet' }),
    partner('p1', '2027-01-23', { name: 'Scholastic Partner Meet', city: 'Lafayette' }),
    partner('p2', '2027-03-20', { name: 'Partner Open', city: 'Baton Rouge' }),
  ]
  const ids = (list: UnifiedTournament[]) => list.map((r) => r.id)

  it('the chips are All, Scholastic, LCA events, Partner events and Near me', () => {
    expect(EVENT_FILTERS.map((f) => f.label)).toEqual(['All', 'Scholastic', 'LCA events', 'Partner events', 'Near me'])
  })

  it('filters by chip', () => {
    expect(ids(filterRows(rows, 'all'))).toEqual(['open', 'blitz', 'youth', 'p1', 'p2'])
    expect(ids(filterRows(rows, 'scholastic'))).toEqual(['youth', 'p1'])
    expect(ids(filterRows(rows, 'lca'))).toEqual(['open', 'blitz', 'youth'])
    expect(ids(filterRows(rows, 'partner'))).toEqual(['p1', 'p2'])
  })

  it('Near me keeps the cities the matcher accepts, and with no place known keeps all', () => {
    expect(ids(filterRows(rows, 'near', { within: (city) => city === 'Lafayette' }))).toEqual(['p1'])
    expect(ids(filterRows(rows, 'near', null))).toHaveLength(5)
  })

  it('does not change the rows it is given', () => {
    const copy = [...rows]
    filterRows(rows, 'lca')
    expect(rows).toEqual(copy)
  })
})

describe('the heading words', () => {
  it('counts events', () => {
    expect(countWords(1)).toBe('1 event')
    expect(countWords(5)).toBe('5 events')
  })

  it('names the months the list spans', () => {
    expect(monthsWords([{ start_date: '2027-01-16' }, { start_date: '2027-03-20' }])).toBe('January to March 2027')
    expect(monthsWords([{ start_date: '2027-01-16' }, { start_date: '2027-01-30' }])).toBe('January 2027')
    expect(monthsWords([{ start_date: '2026-12-19' }, { start_date: '2027-02-06' }])).toBe('December 2026 to February 2027')
    expect(monthsWords([])).toBe('')
  })

  it('writes the small line', () => {
    expect(listSummary([{ start_date: '2027-01-16' }, { start_date: '2027-01-17' }, { start_date: '2027-01-17' }, { start_date: '2027-01-23' }, { start_date: '2027-03-20' }])).toBe('5 events · January to March 2027')
    expect(listSummary([])).toBe('')
  })
})

describe('a row\'s words', () => {
  it('says its dates with weekdays and no year or dash', () => {
    expect(rowDates({ start_date: '2027-01-17', end_date: null })).toBe('Sun, Jan 17')
    expect(rowDates({ start_date: '2027-01-16', end_date: '2027-01-18' })).toBe('Sat, Jan 16 to Mon, Jan 18')
    expect(rowDates({ start_date: '2027-01-16T09:00', end_date: '2027-01-16' })).toBe('Sat, Jan 16')
  })

  it('tags blitz, rapid and scholastic events', () => {
    expect(eventTags({ name: 'Blitz at the Memorial', sections: [] })).toEqual(['Blitz'])
    expect(eventTags({ name: 'Rapid Open', sections: [] })).toEqual(['Rapid'])
    expect(eventTags({ name: 'Youth Blitz Cup', sections: [] })).toEqual(['Blitz', 'Scholastic'])
    expect(eventTags({ name: 'Memorial Open', sections: [{ name: 'K-12' }] as never })).toEqual(['Scholastic'])
    expect(eventTags({ name: 'Memorial Open', sections: [] })).toEqual([])
  })
})

describe('newestStateChampion', () => {
  it('is the latest year of the state list, never a scholastic title', () => {
    expect(newestStateChampion([champ('a', 2024), champ('b', 2026), champ('c', 2027, { kind: 'scholastic' })])?.id).toBe('b')
  })

  it('takes the later entry of a year with two', () => {
    expect(newestStateChampion([champ('a', 2026, { created_at: '2026-09-01 10:00:00' }), champ('b', 2026, { created_at: '2026-09-02 10:00:00' })])?.id).toBe('b')
  })

  it('is null for none, or for a row with no name', () => {
    expect(newestStateChampion([])).toBeNull()
    expect(newestStateChampion([champ('a', 2026, { champion: '  ' })])).toBeNull()
  })
})

describe('nextScholastic', () => {
  const now = new Date('2026-12-11T15:00:00Z')
  it('is the next scholastic event and the one after it', () => {
    const got = nextScholastic([t('later', '2027-01-23', { name: 'Youth Meet' }), t('open', '2027-01-16'), t('first', '2027-01-17', { name: 'Scholastic Day' })], now)
    expect(got?.event.id).toBe('first')
    expect(got?.then?.id).toBe('later')
  })

  it('has no second one when there is only one, and none when there is none', () => {
    expect(nextScholastic([t('one', '2027-01-17', { name: 'Scholastic Day' })], now)?.then).toBeNull()
    expect(nextScholastic([t('open', '2027-01-16')], now)).toBeNull()
  })

  it('skips a scholastic event that is over', () => {
    expect(nextScholastic([t('past', '2026-12-01', { name: 'Scholastic Day' })], now)).toBeNull()
  })
})

describe('sideData', () => {
  const now = new Date('2026-12-11T15:00:00Z') // Friday morning, Central
  const events = [t('open', '2027-01-16', { end_date: '2027-01-18' }), t('youth', '2027-01-17', { name: 'Scholastic Day' })]
  const clubs = [{ id: 'x', name: 'Slidell Chess Club', meeting_schedule: 'Fridays 7:00 PM' }]

  it('a weekend with no tournament has the clubs and the next tournament, and no main event', () => {
    const d = sideData(events, clubs, [champ('c', 2026)], now)
    expect(d.weekend.main).toBeNull()
    expect(d.weekend.daysWords).toBe('Dec 12 and 13')
    expect(d.weekend.clubs.map((c) => [c.name, c.when])).toEqual([['Slidell Chess Club', 'Tonight, 7:00 PM']])
    expect(d.weekend.next?.id).toBe('open')
  })

  it('a weekend with a tournament has no club rows', () => {
    const d = sideData(events, clubs, [], new Date('2027-01-14T18:00:00Z'))
    expect(d.weekend.main?.id).toBe('open')
    expect(d.weekend.others.map((e) => e.id)).toEqual(['youth'])
    expect(d.weekend.clubs).toEqual([])
  })

  it('says what is available', () => {
    expect(sideData(events, clubs, [champ('c', 2026)], now).available).toEqual({ closing: false, scholastic: true, champion: true })
    expect(sideData([], [], [], now).available).toEqual({ closing: false, scholastic: false, champion: false })
  })

  it('has the closing card only for an open LCA event closing within 7 days', () => {
    const closing = t('win', '2026-12-19', { registration_status: 'open', registration_closes_at: '2026-12-15 23:59' })
    const d = sideData([closing, ...events], clubs, [], now)
    expect(d.closing?.event.id).toBe('win')
    expect(d.closing?.words).toBe('Entries close Tuesday at midnight')
    expect(d.available.closing).toBe(true)
  })

  it('takes its links from the navigation model', () => {
    expect(weekendHref()).toBe('/tournaments?when=weekend')
    expect(scholasticHref()).toBe('/tournaments?type=scholastic')
  })
})
