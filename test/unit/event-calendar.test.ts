import { describe, expect, it } from 'vitest'
import { eventIcs } from '../../src/lib/eventCalendar'

const base = { name: 'Fall Open, Round Robin', date: '2026-12-19', endDate: '2026-12-20', place: 'Community Center, Baton Rouge, LA', url: 'https://example.org/tournaments/x' }

describe('eventIcs', () => {
  it('spans every day of a two day event, ending the day after the last', () => {
    const t = eventIcs(base)
    expect(t).toContain('DTSTART;VALUE=DATE:20261219\r\n')
    expect(t).toContain('DTEND;VALUE=DATE:20261221\r\n')
    expect(t).toContain('SUMMARY:Fall Open\\, Round Robin\r\n')
    expect(t).toContain('LOCATION:Community Center\\, Baton Rouge\\, LA\r\n')
  })
  it('makes a one day event of one with no end date, and crosses a month end', () => {
    expect(eventIcs({ ...base, endDate: null })).toContain('DTEND;VALUE=DATE:20261220\r\n')
    expect(eventIcs({ ...base, date: '2026-12-31', endDate: null })).toContain('DTEND;VALUE=DATE:20270101\r\n')
  })
  it('leaves out the location when there is no place', () => {
    expect(eventIcs({ ...base, place: '' })).not.toContain('LOCATION')
  })
})
