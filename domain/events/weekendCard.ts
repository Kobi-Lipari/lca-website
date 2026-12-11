// domain/events/weekendCard.ts
//
// What the homepage's This weekend card says (build spec 5.4), as plain
// functions: which Friday to Sunday it means, which events fall on it, the
// words for its days and for each event's days, and the next tournament after
// it. All days are Louisiana calendar days (Central time), written
// YYYY-MM-DD. Events are the homepage's own rows, and only the fields read
// here are asked for.
import { zonedParts } from '@domain/format/date'

/** The fields of an event this card reads. */
export interface WeekendEvent {
  id: string
  name: string
  start_date: string
  end_date: string | null
  city: string | null
  state: string | null
  status?: string | null
}

/** The Friday, Saturday and Sunday of one weekend. */
export interface WeekendWindow {
  fri: string
  sat: string
  sun: string
}

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const LONG_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

const two = (n: number) => String(n).padStart(2, '0')

/** The Central calendar day of an instant, YYYY-MM-DD. */
export function centralDay(date: Date): string {
  const p = zonedParts(date)
  return p ? `${String(p.year).padStart(4, '0')}-${two(p.month)}-${two(p.day)}` : '1970-01-01'
}

/** A day shifted by whole days. */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return `${String(t.getUTCFullYear()).padStart(4, '0')}-${two(t.getUTCMonth() + 1)}-${two(t.getUTCDate())}`
}

/** The weekday of a day, 0 for Sunday. */
export function weekdayOf(day: string): number {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

/**
 * The weekend the card means on a given moment: from Monday to Thursday the
 * coming one, and from Friday to Sunday the one that is on.
 */
export function weekendWindow(now: Date): WeekendWindow {
  const today = centralDay(now)
  const dow = weekdayOf(today)
  const toFriday = dow === 6 ? -1 : dow === 0 ? -2 : 5 - dow
  const fri = addDays(today, toFriday)
  return { fri, sat: addDays(fri, 1), sun: addDays(fri, 2) }
}

/** "Dec 12 and 13", or "Jul 31 and Aug 1" when the two days are in different months. */
export function weekendDaysWords(win: WeekendWindow): string {
  const [, sm, sd] = win.sat.split('-').map(Number)
  const [, um, ud] = win.sun.split('-').map(Number)
  return sm === um ? `${SHORT_MONTHS[sm - 1]} ${sd} and ${ud}` : `${SHORT_MONTHS[sm - 1]} ${sd} and ${SHORT_MONTHS[um - 1]} ${ud}`
}

/** An event's first and last day: the date part of its start, and of its end when that is not before the start. */
export function eventSpan(e: Pick<WeekendEvent, 'start_date' | 'end_date'>): { first: string; last: string } {
  const first = e.start_date.slice(0, 10)
  const end = e.end_date?.slice(0, 10)
  return { first, last: end && end >= first ? end : first }
}

/** "Sat" for one day, "Sat to Mon" for an event of more than one. */
export function eventDaysWords(e: Pick<WeekendEvent, 'start_date' | 'end_date'>): string {
  const { first, last } = eventSpan(e)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(first)) return ''
  return last === first ? SHORT_WEEKDAYS[weekdayOf(first)] : `${SHORT_WEEKDAYS[weekdayOf(first)]} to ${SHORT_WEEKDAYS[weekdayOf(last)]}`
}

/** "Sunday" for the day an event falls on, for words such as "Also on Sunday". */
export function longWeekday(day: string): string {
  return LONG_WEEKDAYS[weekdayOf(day)]
}

/** The Louisiana events still to come, soonest first, longer events first on a tie. */
export function upcomingInLouisiana<T extends WeekendEvent>(events: readonly T[]): T[] {
  return events
    .filter((e) => e.state === 'LA' && e.status !== 'completed')
    .sort((a, b) => {
      const sa = eventSpan(a)
      const sb = eventSpan(b)
      return sa.first.localeCompare(sb.first) || sb.last.localeCompare(sa.last) || a.id.localeCompare(b.id)
    })
}

/** The weekend's events: the main one (the first to start, the longer on a tie) and the others. Empty main when none. */
export function eventsOnWeekend<T extends WeekendEvent>(events: readonly T[], win: WeekendWindow): { main: T | null; others: T[] } {
  const on = upcomingInLouisiana(events).filter((e) => {
    const { first, last } = eventSpan(e)
    return first <= win.sun && last >= win.fri
  })
  return { main: on[0] ?? null, others: on.slice(1) }
}

/** The first Louisiana event that starts after the weekend, or null. */
export function nextAfterWeekend<T extends WeekendEvent>(events: readonly T[], win: WeekendWindow): T | null {
  return upcomingInLouisiana(events).find((e) => eventSpan(e).first > win.sun) ?? null
}
