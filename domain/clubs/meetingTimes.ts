// domain/clubs/meetingTimes.ts
//
// A club's meeting times, read from the words of its meeting schedule
// ("Saturdays 10:00 AM", "Mon 5:30 PM & Sat 10:00 AM", "Mon & Thu 1:00-5:00 PM",
// "1st & 3rd Sundays 4:30 PM"). Only a schedule that names a weekday and a
// start time with AM or PM is read. A schedule that says "See club for
// details", names no time, runs only in the summer or meets every other week
// gives nothing, so a card never says a club meets when its words do not.
// Plain functions, tested without a browser.
import { zonedParts } from '@domain/format/date'

/** One regular meeting: the weekday (0 for Sunday), which Sundays-of-the-month it falls on (empty for every one) and the start time. */
export interface Meeting {
  weekday: number
  /** 1 to 5 for the first to fifth such weekday of the month, 0 for the last one; empty means every week. */
  nth: number[]
  hour: number
  minute: number
}

const WEEKDAY = '(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues|tue|wed|thurs|thur|thu|fri|sat)s?'
const ORDINAL = '(1st|2nd|3rd|4th|5th|first|second|third|fourth|fifth|last)'
const TIME = '(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)?(?:\\s*(?:-|\\u2013|\\u2014|to)\\s*(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm))?'
const TOKEN = new RegExp(`\\b${WEEKDAY}\\b|\\b${ORDINAL}\\b|\\b${TIME}(?![\\d:])`, 'gi')

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const ORDINALS: Record<string, number> = {
  '1st': 1, first: 1, '2nd': 2, second: 2, '3rd': 3, third: 3, '4th': 4, fourth: 4, '5th': 5, fifth: 5, last: 0,
}

/** Words that say the club does not meet every week of the year, or not at a time we can place. */
const NOT_REGULAR = /\b(summer|bi-?weekly|every other|alternat\w*|varies|seasonal)\b/i

/** The regular meetings a schedule's words name, in the order written; none when they do not say a weekday and a start time. */
export function parseMeetings(schedule: string | null | undefined): Meeting[] {
  if (!schedule || NOT_REGULAR.test(schedule)) return []
  const out: Meeting[] = []
  let days: number[] = []
  let nth: number[] = []
  for (const m of schedule.matchAll(TOKEN)) {
    if (m[1] !== undefined) {
      days.push(DAYS.indexOf(m[1].toLowerCase().slice(0, 3)))
    } else if (m[2] !== undefined) {
      nth.push(ORDINALS[m[2].toLowerCase()])
    } else {
      const [, , , h, min, rawMer, endH, , rawEndMer] = m
      const mer = rawMer?.toLowerCase()
      const endMer = rawEndMer?.toLowerCase()
      const meridiem = mer ?? endMer
      if (!meridiem || days.length === 0) {
        if (days.length > 0 && !meridiem) { days = []; nth = [] }
        continue
      }
      const to24 = (hh: number, half: string) => (half === 'pm' ? (hh % 12) + 12 : hh % 12)
      const minute = min ? Number(min) : 0
      if (Number(h) < 1 || Number(h) > 12 || minute > 59) { days = []; nth = []; continue }
      let hour = to24(Number(h), meridiem)
      // "10:00-12:00 PM": a start with no AM or PM takes the end's, and goes to the other half of the day when that would put it after the end.
      if (!mer && endMer && endH !== undefined && hour > to24(Number(endH), endMer)) hour = to24(Number(h), endMer === 'pm' ? 'am' : 'pm')
      for (const weekday of days) out.push({ weekday, nth: [...nth], hour, minute })
      days = []
      nth = []
    }
  }
  return out
}

const daysInMonth = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate()

/** True when a meeting happens on a day (YYYY-MM-DD): its weekday, and its place in the month when it names one. */
export function meetsOn(meeting: Meeting, day: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (new Date(Date.UTC(y, mo - 1, d)).getUTCDay() !== meeting.weekday) return false
  if (meeting.nth.length === 0) return true
  const place = Math.ceil(d / 7)
  const last = d + 7 > daysInMonth(y, mo)
  return meeting.nth.some((n) => (n === 0 ? last : n === place))
}

/** "7:00 PM", "10:00 AM", "12:30 PM". */
export function timeWords(hour: number, minute: number): string {
  const h12 = hour % 12 === 0 ? 12 : hour % 12
  return `${h12}:${String(minute).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`
}

/** The calendar day and clock time in Central time of an instant. */
export function centralNow(now: Date): { day: string; hour: number; minute: number } {
  const p = zonedParts(now)
  if (!p) return { day: '1970-01-01', hour: 0, minute: 0 }
  const two = (n: number) => String(n).padStart(2, '0')
  return { day: `${String(p.year).padStart(4, '0')}-${two(p.month)}-${two(p.day)}`, hour: p.hour ?? 0, minute: p.minute ?? 0 }
}

/** A club that meets in a window of days: when, and the words for that time. */
export interface ClubMeeting {
  id: string
  name: string
  /** The day it meets, YYYY-MM-DD. */
  day: string
  hour: number
  minute: number
  /** "Tonight, 7:00 PM", "Today, 10:00 AM" or "Sat, 10:00 AM". */
  when: string
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** The words for a meeting's time: Tonight (from 5:00 PM) or Today for today's, the weekday for another day. */
export function meetingWords(day: string, hour: number, minute: number, today: string): string {
  const time = timeWords(hour, minute)
  if (day === today) return `${hour >= 17 ? 'Tonight' : 'Today'}, ${time}`
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  const weekday = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay() : 0
  return `${WEEKDAY_SHORT[weekday]}, ${time}`
}

/**
 * The clubs that meet on the given days (YYYY-MM-DD, in order) from the moment given on: one row per club, its
 * first meeting in the window, soonest first and by name after that. A meeting earlier today is left out, since it
 * is over. Clubs whose words name no time give nothing.
 */
export function clubsMeeting(
  clubs: ReadonlyArray<{ id: string; name: string; meeting_schedule?: string | null }>,
  days: readonly string[],
  now: Date,
  limit = 3,
): ClubMeeting[] {
  const at = centralNow(now)
  const rows: ClubMeeting[] = []
  for (const club of clubs) {
    const meetings = parseMeetings(club.meeting_schedule)
    const key = (r: ClubMeeting) => r.day + String(r.hour * 60 + r.minute).padStart(4, '0')
    let first: ClubMeeting | null = null
    for (const day of days) {
      if (day < at.day) continue
      for (const m of meetings) {
        if (!meetsOn(m, day)) continue
        if (day === at.day && (m.hour < at.hour || (m.hour === at.hour && m.minute < at.minute))) continue
        const row: ClubMeeting = { id: club.id, name: club.name, day, hour: m.hour, minute: m.minute, when: meetingWords(day, m.hour, m.minute, at.day) }
        if (!first || key(row) < key(first)) first = row
      }
    }
    if (first) rows.push(first)
  }
  const order = (r: ClubMeeting) => r.day + String(r.hour * 60 + r.minute).padStart(4, '0')
  return rows.sort((a, b) => order(a).localeCompare(order(b)) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)).slice(0, limit)
}
