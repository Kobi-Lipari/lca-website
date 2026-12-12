// test/unit/club-meeting-times.test.ts
//
// Reading a club's meeting schedule words for the This weekend card: the schedules the clubs list really holds,
// and the ones that must give nothing.
import { describe, expect, it } from 'vitest'
import { clubsMeeting, meetingWords, meetsOn, parseMeetings, timeWords } from '@domain/clubs/meetingTimes'

const m = (weekday: number, hour: number, minute = 0, nth: number[] = []) => ({ weekday, hour, minute, nth })

describe('parseMeetings', () => {
  it.each([
    ['Saturdays 10:00 AM', [m(6, 10)]],
    ['Fridays 7:00 PM', [m(5, 19)]],
    ['Tuesdays 6:00 PM', [m(2, 18)]],
    ['Mon 5:30 PM & Sat 10:00 AM', [m(1, 17, 30), m(6, 10)]],
    ['Mon & Thu 1:00-5:00 PM', [m(1, 13), m(4, 13)]],
    ['Mon & Thu 7:00 PM', [m(1, 19), m(4, 19)]],
    ['Fridays 5:30-7:00 PM', [m(5, 17, 30)]],
    ['Fridays, 6:00 PM – 8:30 PM', [m(5, 18)]],
    ['Saturdays, 2:00 PM – 5:00 PM', [m(6, 14)]],
    ['Tuesdays 4:00-6:00 PM', [m(2, 16)]],
    ['Mondays 6:00-8:30 PM', [m(1, 18)]],
    ['Saturdays, 10:00 AM – 12:30 PM', [m(6, 10)]],
    ['1st & 3rd Sundays 4:30 PM', [m(0, 16, 30, [1, 3])]],
    ['Last Friday 7 PM', [m(5, 19, 0, [0])]],
    ['Saturdays 12:00 PM', [m(6, 12)]],
    ['Wednesdays 12:00 AM', [m(3, 0)]],
    ['Thursday 9am', [m(4, 9)]],
    ['11:00-1:00 PM Saturdays', []],
  ])('%s', (words, want) => {
    expect(parseMeetings(words)).toEqual(want)
  })

  it('reads a time before its weekday only when the weekday comes first, as the lists write it', () => {
    expect(parseMeetings('Sat 11:00 AM-1:00 PM')).toEqual([m(6, 11)])
  })

  it.each([
    'See club for details',
    '',
    'Wednesdays 1:00 PM (summer)',
    'Meets bi-weekly on Saturdays 10:00 AM',
    'Every other Friday 7:00 PM',
    'Saturdays',
    'Saturdays at 10',
    'Monthly meetup 7:00 PM',
  ])('gives nothing for "%s"', (words) => {
    expect(parseMeetings(words)).toEqual([])
  })

  it('gives nothing for a missing schedule', () => {
    expect(parseMeetings(null)).toEqual([])
    expect(parseMeetings(undefined)).toEqual([])
  })
})

describe('meetsOn', () => {
  it('matches the weekday', () => {
    expect(meetsOn(m(6, 10), '2026-12-12')).toBe(true) // a Saturday
    expect(meetsOn(m(6, 10), '2026-12-11')).toBe(false)
  })

  it('matches the first and third Sunday of a month', () => {
    const w = m(0, 16, 30, [1, 3])
    expect(meetsOn(w, '2026-12-06')).toBe(true) // 1st Sunday
    expect(meetsOn(w, '2026-12-13')).toBe(false) // 2nd
    expect(meetsOn(w, '2026-12-20')).toBe(true) // 3rd
    expect(meetsOn(w, '2026-12-27')).toBe(false) // 4th
  })

  it('matches the last Friday of a month', () => {
    const w = m(5, 19, 0, [0])
    expect(meetsOn(w, '2026-12-25')).toBe(true)
    expect(meetsOn(w, '2026-12-18')).toBe(false)
    expect(meetsOn(w, '2026-02-27')).toBe(true)
  })

  it('does not match a day that cannot be read', () => {
    expect(meetsOn(m(6, 10), 'Dec 12')).toBe(false)
  })
})

describe('words for a time', () => {
  it('writes 12 hour times with minutes', () => {
    expect(timeWords(19, 0)).toBe('7:00 PM')
    expect(timeWords(10, 0)).toBe('10:00 AM')
    expect(timeWords(12, 30)).toBe('12:30 PM')
    expect(timeWords(0, 5)).toBe('12:05 AM')
  })

  it('says Tonight from 5 PM today, Today before, and the weekday for another day', () => {
    expect(meetingWords('2026-12-11', 19, 0, '2026-12-11')).toBe('Tonight, 7:00 PM')
    expect(meetingWords('2026-12-12', 10, 0, '2026-12-12')).toBe('Today, 10:00 AM')
    expect(meetingWords('2026-12-12', 10, 0, '2026-12-11')).toBe('Sat, 10:00 AM')
    expect(meetingWords('2026-12-11', 16, 59, '2026-12-11')).toBe('Today, 4:59 PM')
    expect(meetingWords('2026-12-11', 17, 0, '2026-12-11')).toBe('Tonight, 5:00 PM')
  })
})

describe('clubsMeeting', () => {
  const clubs = [
    { id: 'slidell', name: 'Slidell Chess Club', meeting_schedule: 'Fridays 7:00 PM' },
    { id: 'baton-rouge', name: 'Baton Rouge Chess Club', meeting_schedule: 'Saturdays 10:00 AM' },
    { id: 'monroe', name: 'Monroe Chess Club', meeting_schedule: 'Mon 5:30 PM & Sat 10:00 AM' },
    { id: 'ruston', name: 'Ruston Knights Chess Club', meeting_schedule: 'Tuesdays 6:00 PM' },
    { id: 'metairie', name: 'Metairie Chess Academy', meeting_schedule: 'See club for details' },
  ]
  const days = ['2026-12-11', '2026-12-12', '2026-12-13']

  it('on Friday morning lists Slidell tonight, then the two Saturday clubs by name', () => {
    const rows = clubsMeeting(clubs, days, new Date('2026-12-11T15:00:00Z')) // 9 AM CST Friday
    expect(rows.map((r) => [r.name, r.when])).toEqual([
      ['Slidell Chess Club', 'Tonight, 7:00 PM'],
      ['Baton Rouge Chess Club', 'Sat, 10:00 AM'],
      ['Monroe Chess Club', 'Sat, 10:00 AM'],
    ])
  })

  it('on Saturday morning says Today for the Saturday clubs and leaves out Friday', () => {
    const rows = clubsMeeting(clubs, days, new Date('2026-12-12T13:00:00Z')) // 7 AM CST Saturday
    expect(rows.map((r) => [r.name, r.when])).toEqual([
      ['Baton Rouge Chess Club', 'Today, 10:00 AM'],
      ['Monroe Chess Club', 'Today, 10:00 AM'],
    ])
  })

  it('leaves out a meeting whose time has passed today', () => {
    const rows = clubsMeeting(clubs, days, new Date('2026-12-12T18:00:00Z')) // noon Saturday
    expect(rows).toEqual([])
  })

  it('keeps a meeting that is at this very minute', () => {
    const rows = clubsMeeting(clubs, days, new Date('2026-12-12T16:00:00Z')) // 10:00 AM Saturday
    expect(rows.map((r) => r.id)).toEqual(['baton-rouge', 'monroe'])
  })

  it('gives each club once, at its first meeting in the days', () => {
    const twice = [{ id: 'x', name: 'X', meeting_schedule: 'Fri 7:00 PM & Sat 10:00 AM' }]
    expect(clubsMeeting(twice, days, new Date('2026-12-11T15:00:00Z'))).toHaveLength(1)
  })

  it('stops at the limit and gives the sooner ones', () => {
    const many = Array.from({ length: 6 }, (_, i) => ({ id: `c${i}`, name: `Club ${i}`, meeting_schedule: 'Saturdays 10:00 AM' }))
    expect(clubsMeeting(many, days, new Date('2026-12-11T15:00:00Z'))).toHaveLength(3)
    expect(clubsMeeting(many, days, new Date('2026-12-11T15:00:00Z'), 5)).toHaveLength(5)
  })

  it('gives nothing when no club names a meeting in the days', () => {
    expect(clubsMeeting(clubs, ['2026-12-16'], new Date('2026-12-11T15:00:00Z'))).toEqual([])
    expect(clubsMeeting([], days, new Date('2026-12-11T15:00:00Z'))).toEqual([])
  })
})
