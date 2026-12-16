// test/unit/scan-day.test.ts
//
// The scanner's day is Louisiana's calendar day (WS15): the day's 20 scans
// reset at midnight Louisiana time, which is 05:00 UTC in summer (CDT) and
// 06:00 UTC in winter (CST), never at midnight UTC.
import { describe, expect, it } from 'vitest'
import { addDays, scanDay, scanDayOfStored } from '../../domain/scanner/scanDay'

describe('scanDay', () => {
  it('in summer, keeps the day until 11:59 PM CDT and turns at midnight, 05:00 UTC', () => {
    expect(scanDay(Date.parse('2026-07-15T04:59:00Z'))).toBe('2026-07-14')
    expect(scanDay(Date.parse('2026-07-15T05:00:00Z'))).toBe('2026-07-15')
    // Midnight UTC is 7:00 PM the evening before in Louisiana: the day has not turned.
    expect(scanDay(Date.parse('2026-07-15T00:30:00Z'))).toBe('2026-07-14')
  })

  it('in winter, keeps the day until 11:59 PM CST and turns at midnight, 06:00 UTC', () => {
    expect(scanDay(Date.parse('2026-12-10T05:59:00Z'))).toBe('2026-12-09')
    expect(scanDay(Date.parse('2026-12-10T06:00:00Z'))).toBe('2026-12-10')
    expect(scanDay(new Date('2026-12-31T23:30:00Z'))).toBe('2026-12-31')
    expect(scanDay(Date.parse('2027-01-01T06:00:00Z'))).toBe('2027-01-01')
  })

  it('reads a time stored by datetime(\'now\') as the UTC instant it is', () => {
    expect(scanDayOfStored('2026-07-15 04:59:00')).toBe('2026-07-14')
    expect(scanDayOfStored('2026-12-10 06:00:00')).toBe('2026-12-10')
    expect(scanDayOfStored('not a time')).toBeNull()
  })

  it('adds days across months and years', () => {
    expect(addDays('2026-12-10', 30)).toBe('2027-01-09')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29')
  })
})
