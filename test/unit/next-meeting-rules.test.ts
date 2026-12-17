// test/unit/next-meeting-rules.test.ts
//
// The "Next annual meeting" setting's rules (domain/settings/nextMeeting.ts): what may be saved, how it is read back,
// when it counts as past, and the words for it. Every value here is made up.
import { describe, expect, it } from 'vitest'
import {
  NO_MEETING_WORDS,
  cleanNextMeeting,
  nextMeetingDateWords,
  nextMeetingPassed,
  nextMeetingTimeWords,
  nextMeetingWords,
  parseNextMeeting,
} from '../../domain/settings/nextMeeting'

const ok = { date: '2027-09-04', time: '10:00', place: 'A sample hall, Baton Rouge', link: 'https://example.org/join' }

describe('cleanNextMeeting', () => {
  it('keeps a full value, trimmed', () => {
    expect(cleanNextMeeting({ ...ok, place: '  A sample hall  ' })).toEqual({ value: { ...ok, place: 'A sample hall' }, error: null })
  })

  it('needs only a date', () => {
    expect(cleanNextMeeting({ date: '2027-09-04' })).toEqual({ value: { date: '2027-09-04', time: '', place: '', link: '' }, error: null })
  })

  it.each([
    [{}, 'date'],
    [{ date: '2027-02-30' }, 'real day'],
    [{ date: '04/09/2027' }, 'real day'],
    [{ date: '1999-09-04' }, 'real day'],
    [{ ...ok, time: '25:00' }, 'real time'],
    [{ ...ok, time: '10am' }, 'real time'],
    [{ ...ok, place: 'A <b>hall</b>' }, 'markup'],
    [{ ...ok, place: 'Line\nbreak' }, 'markup'],
    [{ ...ok, place: 'x'.repeat(121) }, '120'],
    [{ ...ok, link: 'http://example.org/join' }, 'https'],
    [{ ...ok, link: 'javascript:alert(1)' }, 'https'],
    [{ ...ok, link: 'https://user:pw@example.org/' }, 'user name'],
    [{ ...ok, link: 'https://example.org/a b' }, 'no spaces'],
    [{ ...ok, link: 'https://example.org/<x>' }, 'no spaces'],
    [{ ...ok, link: `https://example.org/${'a'.repeat(300)}` }, '300'],
    [{ ...ok, place: 5 }, 'text'],
    [null, 'date'],
    [['2027-09-04'], 'date'],
  ])('refuses %j', (value, words) => {
    const result = cleanNextMeeting(value)
    expect(result.value).toBeNull()
    expect(result.error).toContain(words)
  })
})

describe('reading back', () => {
  it('parses what was saved and refuses what is not a meeting', () => {
    expect(parseNextMeeting(JSON.stringify(ok))).toEqual(ok)
    expect(parseNextMeeting('not json')).toBeNull()
    expect(parseNextMeeting(JSON.stringify({ date: 'soon' }))).toBeNull()
  })
})

describe('past and words', () => {
  const noon = Date.UTC(2027, 8, 4, 17, 0) // 12:00 Central on the day (CDT)
  it('counts a bare date as ending at the end of that day in Central time', () => {
    expect(nextMeetingPassed({ ...ok, time: '' }, noon)).toBe(false)
    expect(nextMeetingPassed({ ...ok, time: '' }, Date.UTC(2027, 8, 5, 6, 0))).toBe(true)
  })
  it('counts a dated time as passed once it has begun', () => {
    expect(nextMeetingPassed(ok, noon)).toBe(true)
    expect(nextMeetingPassed({ ...ok, time: '14:30' }, noon)).toBe(false)
  })
  it('writes the date and time in words, in Central time', () => {
    expect(nextMeetingDateWords('2027-09-04')).toBe('Saturday, September 4, 2027')
    expect(nextMeetingTimeWords('14:30')).toBe('2:30 PM Central')
    expect(nextMeetingTimeWords('00:05')).toBe('12:05 AM Central')
  })
  it('writes the whole value in one line for the log, with no link address', () => {
    expect(nextMeetingWords(ok)).toBe('Saturday, September 4, 2027, 10:00 AM Central, A sample hall, Baton Rouge, with a link')
    expect(nextMeetingWords(null)).toBe('Not set')
  })
  it('says what the page says with none set', () => {
    expect(NO_MEETING_WORDS).toBe('Held each year in early September. The date is announced here and by email.')
  })
})
