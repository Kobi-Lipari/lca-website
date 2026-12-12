// test/unit/weekend-card.test.ts
//
// The This weekend card's days and events, and the Entries close soon card's pick and words.
import { describe, expect, it } from 'vitest'
import {
  addDays, centralDay, eventDaysWords, eventsOnWeekend, eventSpan, nextAfterWeekend, upcomingInLouisiana, weekdayOf, weekendDaysWords, weekendWindow,
  type WeekendEvent,
} from '@domain/events/weekendCard'
import { closeOf, closingSoonest, closingWords, type ClosingEvent } from '@domain/events/entriesClosing'

const at = (iso: string) => new Date(iso)
const ev = (id: string, start: string, end: string | null = null, extra: Partial<WeekendEvent> = {}): WeekendEvent =>
  ({ id, name: `Event ${id}`, start_date: start, end_date: end, city: 'New Orleans', state: 'LA', status: null, ...extra })

describe('weekendWindow', () => {
  it.each([
    ['Monday Dec 7', '2026-12-07T18:00:00Z', '2026-12-11'],
    ['Thursday Dec 10', '2026-12-10T18:00:00Z', '2026-12-11'],
    ['Friday Dec 11', '2026-12-11T18:00:00Z', '2026-12-11'],
    ['Saturday Dec 12', '2026-12-12T18:00:00Z', '2026-12-11'],
    ['Sunday Dec 13', '2026-12-13T18:00:00Z', '2026-12-11'],
    ['Monday Dec 14', '2026-12-14T18:00:00Z', '2026-12-18'],
  ])('on %s the weekend starts on Friday %s', (_name, iso, fri) => {
    const win = weekendWindow(at(iso))
    expect(win.fri).toBe(fri)
    expect(win.sat).toBe(addDays(fri, 1))
    expect(win.sun).toBe(addDays(fri, 2))
  })

  it('uses the Central day, so late Sunday evening is still Sunday and Monday 1 AM UTC is still Sunday night', () => {
    expect(weekendWindow(at('2026-12-14T05:00:00Z')).fri).toBe('2026-12-11') // Sunday 11 PM Central
    expect(weekendWindow(at('2026-12-14T06:00:00Z')).fri).toBe('2026-12-18') // Monday 12 AM Central
  })

  it('crosses months and years', () => {
    const win = weekendWindow(at('2026-12-30T18:00:00Z'))
    expect(win).toEqual({ fri: '2027-01-01', sat: '2027-01-02', sun: '2027-01-03' })
  })
})

describe('days in words', () => {
  it('names the Saturday and Sunday of the weekend', () => {
    expect(weekendDaysWords(weekendWindow(at('2026-12-11T18:00:00Z')))).toBe('Dec 12 and 13')
  })

  it('names both months when the weekend crosses a month', () => {
    expect(weekendDaysWords({ fri: '2026-07-31', sat: '2026-08-01', sun: '2026-08-02' })).toBe('Aug 1 and 2')
    expect(weekendDaysWords({ fri: '2026-07-30', sat: '2026-07-31', sun: '2026-08-01' })).toBe('Jul 31 and Aug 1')
  })

  it('says an event\'s days by weekday', () => {
    expect(eventDaysWords({ start_date: '2027-01-16', end_date: '2027-01-18' })).toBe('Sat to Mon')
    expect(eventDaysWords({ start_date: '2027-01-17', end_date: null })).toBe('Sun')
    expect(eventDaysWords({ start_date: '2027-01-17', end_date: '2027-01-17' })).toBe('Sun')
    expect(eventDaysWords({ start_date: '2027-01-17T09:00', end_date: '2027-01-16' })).toBe('Sun')
    expect(eventDaysWords({ start_date: 'soon', end_date: null })).toBe('')
  })

  it('reads the weekday and the Central day', () => {
    expect(weekdayOf('2026-12-12')).toBe(6)
    expect(centralDay(at('2026-12-12T05:59:00Z'))).toBe('2026-12-11')
    expect(eventSpan({ start_date: '2027-01-16T09:00', end_date: '2027-01-18' })).toEqual({ first: '2027-01-16', last: '2027-01-18' })
  })
})

describe('the weekend\'s events', () => {
  const win = weekendWindow(at('2027-01-14T18:00:00Z')) // Thu, weekend Jan 15 to 17
  const open = ev('open', '2027-01-16', '2027-01-18')
  const blitz = ev('blitz', '2027-01-17')
  const youth = ev('youth', '2027-01-17')
  const later = ev('later', '2027-01-23')

  it('the main event is the first to start, with the others after it', () => {
    const got = eventsOnWeekend([youth, later, blitz, open], win)
    expect(got.main?.id).toBe('open')
    expect(got.others.map((e) => e.id)).toEqual(['blitz', 'youth'])
  })

  it('a multi day event that began before the weekend counts, and one that ends before it does not', () => {
    expect(eventsOnWeekend([ev('a', '2027-01-14', '2027-01-15')], win).main?.id).toBe('a')
    expect(eventsOnWeekend([ev('b', '2027-01-13', '2027-01-14')], win).main).toBeNull()
  })

  it('leaves out events that are not in Louisiana or are completed', () => {
    expect(eventsOnWeekend([ev('tx', '2027-01-16', null, { state: 'TX' }), ev('done', '2027-01-16', null, { status: 'completed' })], win).main).toBeNull()
  })

  it('a longer event goes first when two start the same day', () => {
    expect(upcomingInLouisiana([ev('b', '2027-01-16'), ev('a', '2027-01-16', '2027-01-17')]).map((e) => e.id)).toEqual(['a', 'b'])
  })

  it('has no main event on a weekend with none', () => {
    expect(eventsOnWeekend([later], win)).toEqual({ main: null, others: [] })
    expect(eventsOnWeekend([], win)).toEqual({ main: null, others: [] })
  })

  it('finds the next tournament after the weekend', () => {
    expect(nextAfterWeekend([later, open, blitz], win)?.id).toBe('later')
    const dec = weekendWindow(at('2026-12-11T18:00:00Z'))
    expect(nextAfterWeekend([ev('jan16', '2027-01-16', '2027-01-18'), ev('jan17', '2027-01-17')], dec)?.id).toBe('jan16')
    expect(nextAfterWeekend([ev('past', '2026-12-01')], dec)).toBeNull()
    expect(nextAfterWeekend([], dec)).toBeNull()
  })
})

describe('closeOf', () => {
  it('reads a time, a bare day as the end of it, and prefers the closing time to the deadline', () => {
    expect(closeOf({ registration_closes_at: '2026-12-17 18:00', registration_deadline: '2026-12-20' })).toEqual({ day: '2026-12-17', hour: 18, minute: 0, endOfDay: false })
    expect(closeOf({ registration_closes_at: null, registration_deadline: '2026-12-20' })).toEqual({ day: '2026-12-20', hour: 23, minute: 59, endOfDay: true })
    expect(closeOf({ registration_closes_at: '2026-12-17T23:59' })).toMatchObject({ endOfDay: true })
  })

  it('gives null for nothing or for words that are not a date', () => {
    expect(closeOf({})).toBeNull()
    expect(closeOf({ registration_closes_at: '', registration_deadline: '' })).toBeNull()
    expect(closeOf({ registration_closes_at: 'Thursday' })).toBeNull()
  })
})

describe('closingSoonest', () => {
  const now = at('2026-12-14T18:00:00Z') // Monday noon Central
  const lca = (id: string, closes: string | null, extra: Partial<ClosingEvent> = {}): ClosingEvent =>
    ({ id, name: id, source: 'lca', registration_status: 'open', registration_closes_at: closes, ...extra })

  it('picks the event whose entries close soonest within 7 days', () => {
    const got = closingSoonest([lca('b', '2026-12-18 23:59'), lca('a', '2026-12-17 23:59'), lca('c', '2026-12-30 23:59')], now)
    expect(got?.event.id).toBe('a')
  })

  it('does not pick events that closed, that close after 7 days or that have no close time', () => {
    expect(closingSoonest([lca('past', '2026-12-14 09:00'), lca('far', '2026-12-22 12:01'), lca('none', null)], now)).toBeNull()
  })

  it('counts a close at the same moment next week as within 7 days', () => {
    expect(closingSoonest([lca('edge', '2026-12-21 12:00')], now)?.event.id).toBe('edge')
  })

  it('ignores partner events, events not open for entry, full events and completed ones', () => {
    const list = [
      lca('partner', '2026-12-16 12:00', { source: 'clearinghouse' }),
      lca('closed', '2026-12-16 12:00', { registration_status: 'closed' }),
      lca('draft', '2026-12-16 12:00', { registration_status: 'draft' }),
      lca('full', '2026-12-16 12:00', { max_players: 20, registered_count: 20 }),
      lca('done', '2026-12-16 12:00', { status: 'completed' }),
    ]
    expect(closingSoonest(list, now)).toBeNull()
  })

  it('an event with room left still counts', () => {
    expect(closingSoonest([lca('room', '2026-12-16 12:00', { max_players: 20, registered_count: 19 })], now)?.event.id).toBe('room')
  })

  it('falls back to the deadline when there is no closing time', () => {
    expect(closingSoonest([lca('d', null, { registration_deadline: '2026-12-17' })], now)?.event.id).toBe('d')
  })

  it('breaks a tie by id so the answer does not depend on the order given', () => {
    const a = lca('a', '2026-12-17 12:00')
    const b = lca('b', '2026-12-17 12:00')
    expect(closingSoonest([b, a], now)?.event.id).toBe('a')
    expect(closingSoonest([a, b], now)?.event.id).toBe('a')
  })

  it('gives null for no events', () => {
    expect(closingSoonest([], now)).toBeNull()
  })
})

describe('closingWords', () => {
  const now = at('2026-12-14T18:00:00Z') // Monday Dec 14, noon Central
  const words = (closes: string) => closingWords(closeOf({ registration_closes_at: closes })!, now)

  it('says midnight for the end of a day', () => {
    expect(words('2026-12-17 23:59')).toBe('Entries close Thursday at midnight')
  })

  it('says today and tomorrow', () => {
    expect(words('2026-12-14 18:00')).toBe('Entries close today at 6:00 PM')
    expect(words('2026-12-15 09:30')).toBe('Entries close tomorrow at 9:30 AM')
  })

  it('names the weekday for the days between and the date for a week away', () => {
    expect(words('2026-12-20 20:00')).toBe('Entries close Sunday at 8:00 PM')
    expect(words('2026-12-21 12:00')).toBe('Entries close Mon, Dec 21 at 12:00 PM')
  })
})
