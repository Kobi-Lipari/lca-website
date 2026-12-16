// test/unit/site-dates.test.ts
//
// The date helpers the public pages share write every date with its weekday,
// and the year only when it is not the current year: an event's day in the
// calendar and on the home page (formatEventDate, domain/format/date.ts) and
// a News post's day (src/lib/posts.ts). A value that cannot be read is shown
// as given. The clock is held, so the year rule never depends on the day the
// test runs.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { formatEventDate } from '@/lib/format'
import { formatPostDate, formatPostDayDate } from '@/lib/posts'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-01T15:00:00Z'))
})
afterEach(() => vi.useRealTimers())

describe('the public pages\' dates carry their weekday', () => {
  it('writes an event\'s day as "Sat, Oct 24", with the year when it is not this year', () => {
    expect(formatEventDate('2026-10-24')).toBe('Sat, Oct 24')
    expect(formatEventDate('2027-01-01')).toBe('Fri, Jan 1, 2027')
    expect(formatEventDate('2025-10-25')).toBe('Sat, Oct 25, 2025')
    expect(formatEventDate('not a date')).toBe('not a date')
  })

  it('writes a News post\'s day the same way', () => {
    expect(formatPostDate('2026-07-01')).toBe('Wed, Jul 1')
    expect(formatPostDate('2026-12-01 15:00:00')).toBe('Tue, Dec 1')
    expect(formatPostDate('2027-07-01')).toBe('Thu, Jul 1, 2027')
    expect(formatPostDate(null)).toBe('')
  })

  it('leaves Admin\'s list of posts with its year, as it was', () => {
    expect(formatPostDayDate('2026-07-01')).toBe('Wed, Jul 1, 2026')
  })
})
