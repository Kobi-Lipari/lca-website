// test/unit/central-time-edges.test.ts
//
// Central time around its two daylight-saving changes, read in both
// directions (domain/format/centralTime.ts and domain/format/date.ts).
//
// - Sunday, March 14, 2027: the clocks go from 2:00 AM CST to 3:00 AM CDT, so
//   2:00 to 2:59 AM never happens. Such a wall-clock time is read the same
//   distance past 3:00 AM (2:30 AM is 3:30 AM CDT), never an hour early;
//   1:59 AM is still CST and 3:00 AM is CDT.
// - Sunday, November 1, 2026: the clocks go from 2:00 AM CDT back to 1:00 AM
//   CST, so 1:00 to 1:59 AM happens twice. Such a time means the first, in
//   CDT; 12:59 AM is CDT and 2:00 AM is CST.
// - Instants on both sides of each change are written back in Central with
//   the clock a person in Louisiana read at that moment, and a time that
//   exists reads back as typed.
import { describe, expect, it } from 'vitest'
import { hasPassed, lcaTimeToMs } from '../../domain/format/centralTime'
import { formatDate, formatTime } from '../../domain/format'
import { centralInstant } from '../../domain/mail/sendLater'

const iso = (wall: string) => new Date(lcaTimeToMs(wall)).toISOString()
const clock = (instant: string) => formatTime(Date.parse(instant))
const day = (instant: string) => formatDate(Date.parse(instant), { year: true })

describe('reading a Central wall-clock time when the clocks go forward (Sunday, March 14, 2027)', () => {
  it.each([
    ['2027-03-13 23:59', '2027-03-14T05:59:00.000Z', 'the night before, CST'],
    ['2027-03-14 01:00', '2027-03-14T07:00:00.000Z', 'an hour before the change, CST'],
    ['2027-03-14 01:59', '2027-03-14T07:59:00.000Z', 'the last minute of CST'],
    ['2027-03-14 03:00', '2027-03-14T08:00:00.000Z', 'the first minute of CDT'],
    ['2027-03-14 03:01', '2027-03-14T08:01:00.000Z', 'just after the change, CDT'],
    ['2027-03-14 04:00', '2027-03-14T09:00:00.000Z', 'an hour after the change, CDT'],
  ])('reads %s as %s, %s', (wall, instant) => {
    expect(iso(wall)).toBe(instant)
  })

  it.each([
    ['2027-03-14 02:00', '2027-03-14T08:00:00.000Z'],
    ['2027-03-14 02:30', '2027-03-14T08:30:00.000Z'],
    ['2027-03-14 02:59', '2027-03-14T08:59:00.000Z'],
    ['2027-03-14T02:30:15', '2027-03-14T08:30:15.000Z'],
  ])('reads %s, a time the clocks skip, the same distance past 3:00 AM CDT (%s), never an hour early', (wall, instant) => {
    expect(iso(wall)).toBe(instant)
    expect(lcaTimeToMs(wall)).toBeGreaterThan(lcaTimeToMs('2027-03-14 01:59'))
  })

  it('reads the same way in 2026 (Sunday, March 8)', () => {
    expect(iso('2026-03-08 01:59')).toBe('2026-03-08T07:59:00.000Z')
    expect(iso('2026-03-08 02:30')).toBe('2026-03-08T08:30:00.000Z')
    expect(iso('2026-03-08 03:00')).toBe('2026-03-08T08:00:00.000Z')
  })
})

describe('reading a Central wall-clock time when the clocks go back (Sunday, November 1, 2026)', () => {
  it.each([
    ['2026-10-31 23:59', '2026-11-01T04:59:00.000Z', 'the night before, CDT'],
    ['2026-11-01 00:59', '2026-11-01T05:59:00.000Z', 'the last minute before the hour that comes twice, CDT'],
    ['2026-11-01 02:00', '2026-11-01T08:00:00.000Z', 'the first minute after it, CST'],
    ['2026-11-01 02:01', '2026-11-01T08:01:00.000Z', 'just after it, CST'],
    ['2026-11-01 03:00', '2026-11-01T09:00:00.000Z', 'an hour after it, CST'],
  ])('reads %s as %s, %s', (wall, instant) => {
    expect(iso(wall)).toBe(instant)
  })

  it.each([
    ['2026-11-01 01:00', '2026-11-01T06:00:00.000Z'],
    ['2026-11-01 01:30', '2026-11-01T06:30:00.000Z'],
    ['2026-11-01 01:59', '2026-11-01T06:59:00.000Z'],
  ])('reads %s, a time that comes twice, as the first, in CDT (%s)', (wall, instant) => {
    expect(iso(wall)).toBe(instant)
  })

  it('reads the same way in 2027 (Sunday, November 7)', () => {
    expect(iso('2027-11-07 00:59')).toBe('2027-11-07T05:59:00.000Z')
    expect(iso('2027-11-07 01:30')).toBe('2027-11-07T06:30:00.000Z')
    expect(iso('2027-11-07 02:00')).toBe('2027-11-07T08:00:00.000Z')
  })
})

describe('writing an instant in Central on both sides of each change', () => {
  it.each([
    ['2027-03-14T07:59:00Z', 'Sun, Mar 14, 2027', '1:59 AM'],
    ['2027-03-14T08:00:00Z', 'Sun, Mar 14, 2027', '3:00 AM'],
    ['2027-03-14T08:30:00Z', 'Sun, Mar 14, 2027', '3:30 AM'],
    ['2027-03-14T05:59:00Z', 'Sat, Mar 13, 2027', '11:59 PM'],
    ['2026-11-01T05:59:00Z', 'Sun, Nov 1, 2026', '12:59 AM'],
    ['2026-11-01T06:30:00Z', 'Sun, Nov 1, 2026', '1:30 AM'],
    ['2026-11-01T07:30:00Z', 'Sun, Nov 1, 2026', '1:30 AM'],
    ['2026-11-01T08:00:00Z', 'Sun, Nov 1, 2026', '2:00 AM'],
    ['2026-11-01T04:59:00Z', 'Sat, Oct 31, 2026', '11:59 PM'],
  ])('writes %s as %s, %s', (instant, date, time) => {
    expect(day(instant)).toBe(date)
    expect(clock(instant)).toBe(time)
  })

  it('writes a UTC time the database stored the same way', () => {
    expect(formatTime('2027-03-14 07:59:00', { stored: 'utc' })).toBe('1:59 AM')
    expect(formatTime('2027-03-14 08:00:00', { stored: 'utc' })).toBe('3:00 AM')
    expect(formatTime('2026-11-01 06:30:00', { stored: 'utc' })).toBe('1:30 AM')
    expect(formatTime('2026-11-01 08:00:00', { stored: 'utc' })).toBe('2:00 AM')
    expect(formatDate('2026-11-01 04:59:00', { stored: 'utc', year: true })).toBe('Sat, Oct 31, 2026')
  })

  it('reads every existing minute of both change days back as it was typed', () => {
    for (const date of ['2027-03-14', '2026-11-01']) {
      for (let minutes = 0; minutes < 24 * 60; minutes++) {
        const hh = String(Math.floor(minutes / 60)).padStart(2, '0')
        const mm = String(minutes % 60).padStart(2, '0')
        if (date === '2027-03-14' && hh === '02') continue
        const ms = lcaTimeToMs(`${date} ${hh}:${mm}`)
        const back = formatTime(ms)
        const hour = Number(hh) % 12 === 0 ? 12 : Number(hh) % 12
        expect(back, `${date} ${hh}:${mm}`).toBe(`${hour}:${mm} ${Number(hh) < 12 ? 'AM' : 'PM'}`)
        expect(formatDate(ms, { year: true }), `${date} ${hh}:${mm}`).toBe(date === '2027-03-14' ? 'Sun, Mar 14, 2027' : 'Sun, Nov 1, 2026')
      }
    }
  })
})

describe('closing times and scheduled sends across the changes', () => {
  it('closes a 2:30 AM deadline on the night the clocks go forward at 3:30 AM CDT, not at 1:30 AM CST', () => {
    const deadline = '2027-03-14T02:30'
    expect(hasPassed(deadline, Date.parse('2027-03-14T07:30:00Z'))).toBe(false)
    expect(hasPassed(deadline, Date.parse('2027-03-14T08:29:00Z'))).toBe(false)
    expect(hasPassed(deadline, Date.parse('2027-03-14T08:30:00Z'))).toBe(true)
  })

  it('closes a 1:30 AM deadline on the night the clocks go back at the first 1:30 AM', () => {
    const deadline = '2026-11-01T01:30'
    expect(hasPassed(deadline, Date.parse('2026-11-01T06:29:00Z'))).toBe(false)
    expect(hasPassed(deadline, Date.parse('2026-11-01T06:30:00Z'))).toBe(true)
  })

  it('still refuses to schedule a send at a time the clocks skip, and takes the times either side', () => {
    const now = Date.parse('2027-01-01T00:00:00Z')
    expect(centralInstant('2027-03-14', '02:30', now)).toMatchObject({ ok: false, refusal: { reason: 'no-such-hour' } })
    expect(centralInstant('2027-03-14', '01:59', now)).toMatchObject({ ok: true, sendAt: '2027-03-14 07:59:00' })
    expect(centralInstant('2027-03-14', '03:00', now)).toMatchObject({ ok: true, sendAt: '2027-03-14 08:00:00' })
    expect(centralInstant('2027-11-07', '01:30', now)).toMatchObject({ ok: true, sendAt: '2027-11-07 06:30:00' })
  })
})
