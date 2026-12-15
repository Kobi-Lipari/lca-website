// domain/settings/nextMeeting.ts
//
// The "Next annual meeting" setting on Admin's Site settings page (governanceTidy): a date, a time, and a place or a
// link, kept as one row of site_settings under "setting.nextMeeting". Pure and shared by the function that saves and
// serves it and by the admin form and the Annual meeting page, so a value the form accepts is one the server accepts.
//
// The date and time are Louisiana wall-clock time (Central), as a director types them anywhere else on the site.
// Nothing here holds a meeting: with no row the Annual meeting page says the meeting is held each year in early
// September and the date is announced.
import { lcaTimeToMs } from '../format/centralTime'

/** The setting as saved. An empty string means "not given". */
export interface NextMeeting {
  /** The day, "YYYY-MM-DD". */
  date: string
  /** The start, "HH:MM" on a 24-hour clock in Central time, or empty when the time is not set. */
  time: string
  /** Where it is held, plain words, or empty. */
  place: string
  /** An https link to join or to read more, or empty. */
  link: string
}

export const NEXT_MEETING_FIELDS = ['date', 'time', 'place', 'link'] as const
export type NextMeetingField = (typeof NEXT_MEETING_FIELDS)[number]

export const NEXT_MEETING_LIMITS: Record<NextMeetingField, number> = { date: 10, time: 5, place: 120, link: 300 }

export const NEXT_MEETING_LABEL = 'Next annual meeting'

export const EMPTY_NEXT_MEETING: NextMeeting = { date: '', time: '', place: '', link: '' }

const LABELS: Record<NextMeetingField, string> = { date: 'Date', time: 'Time', place: 'Place', link: 'Link' }

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/
const MARKUP = /[<>]/

function realDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (y < 2000 || y > 2100) return false
  const at = new Date(Date.UTC(y, mo - 1, d))
  return at.getUTCFullYear() === y && at.getUTCMonth() === mo - 1 && at.getUTCDate() === d
}

function realTime(value: string): boolean {
  const m = /^(\d{2}):(\d{2})$/.exec(value)
  return !!m && Number(m[1]) <= 23 && Number(m[2]) <= 59
}

function checkLink(value: string): string | null {
  if (value.length > NEXT_MEETING_LIMITS.link) return `Link must be ${NEXT_MEETING_LIMITS.link} characters or fewer.`
  if (CONTROL.test(value) || /\s/.test(value) || MARKUP.test(value) || /["'`\\]/.test(value)) {
    return 'Link must be a plain web address with no spaces or markup.'
  }
  let url: URL
  try { url = new URL(value) } catch { return 'Link must be a full web address starting with https://.' }
  if (url.protocol !== 'https:' || !/^https:\/\//i.test(value)) return 'Link must start with https://.'
  if (url.username || url.password) return 'Link must not contain a user name or password.'
  return null
}

/** One value cleaned: the saved value, or the first message to show. Date is required; the other three may be empty. */
export function cleanNextMeeting(raw: unknown): { value: NextMeeting; error: null } | { value: null; error: string } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { value: null, error: 'The meeting must have a date.' }
  const input = raw as Record<string, unknown>
  const out: NextMeeting = { ...EMPTY_NEXT_MEETING }
  for (const field of NEXT_MEETING_FIELDS) {
    const given = input[field]
    if (given === undefined || given === null) continue
    if (typeof given !== 'string') return { value: null, error: `${LABELS[field]} must be text.` }
    out[field] = given.trim()
  }
  for (const field of NEXT_MEETING_FIELDS) {
    if (out[field].length > NEXT_MEETING_LIMITS[field]) return { value: null, error: `${LABELS[field]} must be ${NEXT_MEETING_LIMITS[field]} characters or fewer.` }
  }
  if (!out.date) return { value: null, error: 'Give the date of the meeting, or use Clear.' }
  if (!realDate(out.date)) return { value: null, error: 'Date must be a real day, as year-month-day.' }
  if (out.time && !realTime(out.time)) return { value: null, error: 'Time must be a real time, such as 10:00 or 14:30.' }
  if (out.place && (CONTROL.test(out.place) || MARKUP.test(out.place))) return { value: null, error: 'Place must be plain words, with no markup or line breaks.' }
  if (out.link) {
    const error = checkLink(out.link)
    if (error) return { value: null, error }
  }
  return { value: out, error: null }
}

/** A stored value read back, or null when it is not one this setting can hold. */
export function parseNextMeeting(raw: string): NextMeeting | null {
  try {
    const clean = cleanNextMeeting(JSON.parse(raw))
    return clean.value
  } catch {
    return null
  }
}

/** The instant the meeting starts, a bare date meaning the end of that day, or NaN. */
export function nextMeetingMs(meeting: NextMeeting): number {
  return lcaTimeToMs(meeting.time ? `${meeting.date} ${meeting.time}` : meeting.date)
}

/** Whether the meeting's day (or start) is behind us; the page then treats the setting as not set. */
export function nextMeetingPassed(meeting: NextMeeting, nowMs: number = Date.now()): boolean {
  const ms = nextMeetingMs(meeting)
  return !Number.isFinite(ms) || ms < nowMs
}

/** The date in words, "Saturday, September 5, 2026". */
export function nextMeetingDateWords(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
}

/** The time in words, "10:00 AM Central". */
export function nextMeetingTimeWords(time: string): string {
  const [h, mi] = time.split(':').map(Number)
  return `${new Date(Date.UTC(2000, 0, 1, h, mi)).toLocaleTimeString('en-US', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' })} Central`
}

/** The value in one line, for the admin log: "Saturday, September 5, 2026, 10:00 AM Central, Place". */
export function nextMeetingWords(meeting: NextMeeting | null): string {
  if (!meeting) return 'Not set'
  return [nextMeetingDateWords(meeting.date), meeting.time ? nextMeetingTimeWords(meeting.time) : '', meeting.place, meeting.link ? 'with a link' : '']
    .filter(Boolean).join(', ')
}

/** What the Annual meeting page says while no meeting is set. */
export const NO_MEETING_WORDS = 'Held each year in early September. The date is announced here and by email.'
