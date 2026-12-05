// test/unit/feed-saved-day.test.ts
//
// The day a home page feed's saved posts are from (domain/feeds/savedDay.ts).
// The saved time is the database's datetime('now'): UTC, written with no zone
// mark. It must be read as UTC and shown on Louisiana's calendar, so a copy
// saved just after midnight UTC belongs to the evening before in Central
// time, in winter (CST, UTC-6) and in summer (CDT, UTC-5) alike.
import { describe, expect, it } from 'vitest'
import { savedAtMs, savedDay, staleNoteWords } from '@domain/feeds/savedDay'

describe('savedDay', () => {
  it('reads a time saved at 00:13:46 UTC on November 28 as Friday, November 27 in Louisiana', () => {
    expect(savedDay('2026-11-28 00:13:46')).toBe('Friday, November 27')
  })

  it('turns to the next day at midnight Central, which is 06:00 UTC in winter', () => {
    expect(savedDay('2026-11-28 05:59:59')).toBe('Friday, November 27')
    expect(savedDay('2026-11-28 06:00:00')).toBe('Saturday, November 28')
    expect(savedDay('2026-11-28 06:05:00')).toBe('Saturday, November 28')
  })

  it('turns at 05:00 UTC in summer', () => {
    expect(savedDay('2026-07-04 04:59:59')).toBe('Friday, July 3')
    expect(savedDay('2026-07-04 05:00:00')).toBe('Saturday, July 4')
  })

  it('takes a time that carries its own zone as written', () => {
    expect(savedDay('2026-11-28T00:13:46Z')).toBe('Friday, November 27')
    expect(savedDay('2026-11-28T12:00:00-06:00')).toBe('Saturday, November 28')
  })

  it('gives null for a time it cannot read', () => {
    expect(savedDay('')).toBeNull()
    expect(savedDay('yesterday')).toBeNull()
    expect(savedDay('2026-13-45 99:00:00')).toBeNull()
    expect(savedAtMs('2026-11-28')).toBeNull()
  })
})

describe('staleNoteWords', () => {
  it('names the day in the note, and leaves it out when the time cannot be read', () => {
    expect(staleNoteWords('2026-11-28 00:13:46')).toBe("Showing saved posts from Friday, November 27. The live feed isn't updating.")
    expect(staleNoteWords('not a time')).toBe("Showing saved posts. The live feed isn't updating.")
  })
})
