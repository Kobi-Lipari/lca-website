// test/unit/site-dates.test.ts
//
// The date helpers the public pages share write every date with its weekday:
// an event's day in the calendar and on the home page
// (src/areas/events/clearinghouse.ts) and a News post's day
// (src/lib/posts.ts). A value that cannot be read is shown as given.
import { describe, expect, it } from 'vitest'
import { formatDate } from '@/areas/events/clearinghouse'
import { formatPostDate, formatPostDayDate } from '@/lib/posts'

describe('the public pages\' dates carry their weekday', () => {
  it('writes an event\'s day as "Sat, Oct 24, 2026"', () => {
    expect(formatDate('2026-10-24')).toBe('Sat, Oct 24, 2026')
    expect(formatDate('2027-01-01')).toBe('Fri, Jan 1, 2027')
    expect(formatDate('not a date')).toBe('not a date')
  })

  it('writes a News post\'s day as its list in Admin does', () => {
    expect(formatPostDate('2026-07-01')).toBe('Wed, Jul 1, 2026')
    expect(formatPostDate('2026-12-01 15:00:00')).toBe('Tue, Dec 1, 2026')
    expect(formatPostDate('2026-07-01')).toBe(formatPostDayDate('2026-07-01'))
    expect(formatPostDate(null)).toBe('')
  })
})
