// The home tests' frozen clock (test/integration/homeClock.ts): noon on the Louisiana day of whatever instant it is
// given, so a run that starts just before Central midnight stays on one day. Checked at the two instants either side of
// midnight in Louisiana in winter (06:00 UTC) and across the summer clock.
import { describe, expect, it } from 'vitest'
import { centralNoon, day, freezeClock, thawClock } from '../integration/homeClock'

const iso = (ms: number) => new Date(ms).toISOString()

describe('centralNoon', () => {
  it('is 18:00 UTC on the Central day in winter, whichever side of 06:00 UTC the real clock is', () => {
    expect(iso(centralNoon(Date.parse('2026-12-10T05:30:00Z')))).toBe('2026-12-09T18:00:00.000Z')
    expect(iso(centralNoon(Date.parse('2026-12-10T07:00:00Z')))).toBe('2026-12-10T18:00:00.000Z')
  })
  it('is 17:00 UTC in summer, across midnight at 05:00 UTC', () => {
    expect(iso(centralNoon(Date.parse('2026-07-10T04:30:00Z')))).toBe('2026-07-09T17:00:00.000Z')
    expect(iso(centralNoon(Date.parse('2026-07-10T06:00:00Z')))).toBe('2026-07-10T17:00:00.000Z')
  })
})

describe('freezeClock', () => {
  it('holds the instant still and names the same day throughout', () => {
    const noon = freezeClock()
    try {
      const today = day(0)
      expect(Date.now()).toBe(noon)
      expect(day(1) > today).toBe(true)
      expect(day(-1) < today).toBe(true)
    } finally {
      thawClock()
    }
  })
})
