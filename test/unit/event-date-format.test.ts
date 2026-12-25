// test/unit/event-date-format.test.ts
//
// The one way the site writes an event's day for a visitor
// (domain/format/date.ts, formatEventDate and formatEventDates): weekday,
// month and day, with the year only when it is not the current year in
// Louisiana. The moment of "now" is given, so the rule is tried on any year.
import { describe, expect, it } from 'vitest'
import { formatEventDate, formatEventDates, zonedParts } from '../../domain/format/date'

const NOW_2026 = '2026-12-15T12:00:00Z'

describe('formatEventDate', () => {
  it('leaves the year off a day in the current year', () => {
    expect(formatEventDate('2026-12-19', { now: NOW_2026 })).toBe('Sat, Dec 19')
    expect(formatEventDate('2026-01-03', { now: NOW_2026 })).toBe('Sat, Jan 3')
  })

  it('adds the year to a day in another year, before or after', () => {
    expect(formatEventDate('2027-01-09', { now: NOW_2026 })).toBe('Sat, Jan 9, 2027')
    expect(formatEventDate('2025-10-25', { now: NOW_2026 })).toBe('Sat, Oct 25, 2025')
  })

  it('reads the current year in Central time, so New Year\'s Eve evening is still this year', () => {
    // 2027-01-01 03:00 UTC is 21:00 on December 31, 2026 in Louisiana.
    expect(formatEventDate('2026-12-31', { now: '2027-01-01T03:00:00Z' })).toBe('Thu, Dec 31')
    expect(formatEventDate('2027-01-01', { now: '2027-01-01T03:00:00Z' })).toBe('Fri, Jan 1, 2027')
  })

  it('reads a stored instant as the Louisiana day it falls on', () => {
    expect(formatEventDate('2026-12-20T03:30:00Z', { now: NOW_2026 })).toBe('Sat, Dec 19')
  })

  it('gives back text it cannot read, and nothing for nothing', () => {
    expect(formatEventDate('soon', { now: NOW_2026 })).toBe('soon')
    expect(formatEventDate(null)).toBe('')
    expect(formatEventDate(undefined)).toBe('')
  })

  it('uses today when no moment is given', () => {
    // This year in Louisiana, which on the evening of December 31 is a year behind UTC's.
    const year = zonedParts(Date.now())!.year
    expect(formatEventDate(`${year}-07-04`)).not.toMatch(/\d{4}/)
    expect(formatEventDate(`${year + 3}-07-04`)).toMatch(String(year + 3))
  })
})

describe('formatEventDates', () => {
  it('is one day for one day, and for an end that is not after the start', () => {
    expect(formatEventDates('2026-12-19', null, { now: NOW_2026 })).toBe('Sat, Dec 19')
    expect(formatEventDates('2026-12-19', '2026-12-19', { now: NOW_2026 })).toBe('Sat, Dec 19')
    expect(formatEventDates('2026-12-19', '2026-12-18', { now: NOW_2026 })).toBe('Sat, Dec 19')
  })

  it('joins two days with "to", and writes no year in the current year', () => {
    expect(formatEventDates('2026-12-19', '2026-12-20', { now: NOW_2026 })).toBe('Sat, Dec 19 to Sun, Dec 20')
  })

  it('writes the year once, after the last day, in another year', () => {
    expect(formatEventDates('2027-01-09', '2027-01-10', { now: NOW_2026 })).toBe('Sat, Jan 9 to Sun, Jan 10, 2027')
  })

  it('gives each day its year when the event runs over New Year\'s', () => {
    expect(formatEventDates('2026-12-31', '2027-01-01', { now: NOW_2026 })).toBe('Thu, Dec 31, 2026 to Fri, Jan 1, 2027')
  })
})
