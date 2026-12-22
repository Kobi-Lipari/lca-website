// domain/clubs/dayLabels.ts
//
// Short labels for when a club meets, read from the sentence the club wrote
// ("Saturdays 10:00 AM at Goodwood Library" gives "Sat 10 AM"), for a club's
// row in the directory and the facts card on its page. No meeting day is
// stored as a field of its own, so the labels go only as far as the words
// do: a sentence that names a range of days, a week that is skipped, or a
// time that varies gives no label, and the caller shows the club's own first
// sentence instead (firstSentence). The one season read is summer, and only
// where the words tie it to the meeting itself.
//
// saysNothingNew tells the page when a club's description only repeats its
// meeting sentence in other words, so the schedule is not said twice.
//
// Plain functions with no clock, tested without a browser.
import { parseMeetings, type Meeting } from './meetingTimes'

/** When a club meets, in labels: short for a row, long for a page, and whether it meets in summer alone. */
export interface MeetingLabels {
  /** "Sat 10 AM", "1st & 3rd Sun 4:30 PM". */
  short: string[]
  /** "Saturdays, 10 AM", "1st and 3rd Sundays, 4:30 PM". */
  long: string[]
  summerOnly: boolean
}

/** The label beside a club's days when it meets only in summer. */
export const SUMMER_ONLY = 'Summer only'

const NONE: MeetingLabels = { short: [], long: [], summerOnly: false }

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const LONG_DAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays']
const PLACES = ['last', '1st', '2nd', '3rd', '4th', '5th']

const DAY = '(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?s?'
/** Days from one to another ("Monday to Friday"), whose days between are not named. */
const DAY_RANGE = new RegExp(`\\b${DAY}\\s*(?:-|\\u2013|\\u2014|to|through|thru)\\s*${DAY}\\b`, 'i')
/** Words that take a day or a week back, or leave the time open. */
const NOT_SURE = /\b(closed|except|excluding|cancell?ed|varies|vary|seasonal|no (?:meetings?|chess|play))\b/i
/** Every other week, which only a named week of the month makes plain. */
const SOME_WEEKS = /\b(bi-?weekly|every other(?: week)?|alternat\w*(?: weeks?)?)\b/gi
/** Summer said of the meeting itself: between its day and its time, or in brackets after it. */
const SUMMER = new RegExp(`\\b${DAY}\\s+(?:only\\s+)?(?:during|in|for)\\s+(?:the\\s+)?summer(?:\\s+months)?\\b|\\((?:in\\s+|during\\s+)?(?:the\\s+)?summer(?:\\s+(?:only|months))?\\)`, 'i')

/** "10 AM", "5:30 PM". */
function clock({ hour, minute }: Meeting): string {
  const h12 = hour % 12 === 0 ? 12 : hour % 12
  return `${h12}${minute === 0 ? '' : `:${String(minute).padStart(2, '0')}`} ${hour >= 12 ? 'PM' : 'AM'}`
}

/** "1st", "1st and 3rd", "1st, 3rd and 5th", with the last joined by `and`. */
function listed(places: string[], and: string): string {
  return places.length < 2 ? places.join('') : `${places.slice(0, -1).join(', ')} ${and} ${places[places.length - 1]}`
}

/** The labels a club's meeting sentence gives, in the order written, or none where its words do not say a day and a time for certain. */
export function meetingLabels(statement: string | null | undefined): MeetingLabels {
  const words = (statement ?? '').trim()
  if (words === '' || NOT_SURE.test(words) || DAY_RANGE.test(words)) return NONE
  const summerOnly = SUMMER.test(words)
  // Any other word about summer ("5 PM in summer") may be about one meeting of several, or a break, so nothing is said.
  if (!summerOnly && /\bsummers?\b/i.test(words)) return NONE
  const someWeeks = words.search(SOME_WEEKS) !== -1
  const meetings = parseMeetings(words.replace(SOME_WEEKS, ' ').replace(/\bsummers?\b/gi, ' '))
  if (meetings.length === 0) return NONE
  if (someWeeks && meetings.some((m) => m.nth.length === 0)) return NONE
  if (summerOnly && meetings.length > 1) return NONE
  const short = meetings.map((m) => {
    const places = m.nth.map((n) => PLACES[n])
    const day = `${SHORT_DAYS[m.weekday]} ${clock(m)}`
    return places.length === 0 ? day : `${capital(listed(places, '&'))} ${day}`
  })
  const long = meetings.map((m) => {
    // The last such day of the month is one day, so it is said as one.
    if (m.nth.length === 1 && m.nth[0] === 0) return `Last ${LONG_DAYS[m.weekday].slice(0, -1)} of the month, ${clock(m)}`
    const places = m.nth.map((n) => PLACES[n])
    const day = `${LONG_DAYS[m.weekday]}, ${clock(m)}`
    return places.length === 0 ? day : `${capital(listed(places, 'and'))} ${day}`
  })
  return { short: [...new Set(short)], long: [...new Set(long)], summerOnly }
}

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

/** The short words a full stop follows inside a sentence, as a club writes them. */
const SHORT_WORD = /(?:^|[^\p{L}\p{N}.])(?:St|Dr|Mr|Mrs|Ms|Mt|Ave|Blvd|Rd|No|[aApP]\.[mM])$/u

/** The first sentence of a club's words, on one line, or an empty string where there are none. */
export function firstSentence(text: string | null | undefined): string {
  const line = (text ?? '').trim().split(/\n/)[0].trim()
  for (const end of line.matchAll(/[.!?]["'”)\]]?(?=\s+(\S))/gu)) {
    const stop = end.index
    if (line[stop] === '.' && (/\p{Ll}/u.test(end[1]) || SHORT_WORD.test(line.slice(0, stop)))) continue
    return line.slice(0, stop + end[0].length)
  }
  return line
}

/** Words that carry nothing of their own in a sentence about when and where a club meets. */
const FILLER = new Set([
  'a', 'an', 'and', 'at', 'on', 'in', 'of', 'to', 'the', 'for', 'from', 'by', 'we', 'our', 'is', 'are', 'held', 'every', 'each', 'week', 'weekly',
  'meet', 'meets', 'meeting', 'meetings', 'club', 'chess', 'time', 'times', 'control', 'am', 'pm',
])

/** The words of a text that say something, in one spelling: days as three letters, a time as its hour and half of the day ("10am" and "10:00 AM" alike), an increment as its number. */
function telling(text: string): Set<string> {
  const out = new Set<string>()
  const plain = text
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\b\.?/g, (_, h: string, m: string | undefined, half: string) => ` ${h}h${m ?? '00'}${half} `)
  for (const raw of plain.split(/[^\p{L}\p{N}]+/u)) {
    if (raw === '' || FILLER.has(raw)) continue
    const day = new RegExp(`^${DAY}$`).test(raw) ? raw.slice(0, 3) : raw
    out.add(/^\d+[id]$/.test(day) ? day.slice(0, -1) : day)
  }
  return out
}

/**
 * True when every telling word of a club's description is already in its
 * meeting sentence, so the description is the schedule again in other words.
 * One new word is enough for it to be shown.
 */
export function saysNothingNew(description: string | null | undefined, statement: string | null | undefined): boolean {
  if (!description?.trim() || !statement?.trim()) return false
  const known = telling(statement)
  return [...telling(description)].every((word) => known.has(word))
}
