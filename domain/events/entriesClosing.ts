// domain/events/entriesClosing.ts
//
// The Entries close soon card (build spec 5.4): the LCA event with online
// entry that closes soonest within the next 7 days, and the words for when.
// A close time is a Louisiana wall-clock time as the director set it, "2026-12-17 23:59",
// or a bare day, which means the end of that day. An event that is full, that is not open
// for entry, that is not the LCA's own or that has no close time is never picked.
import { zonedParts } from '@domain/format/date'
import { timeWords } from '@domain/clubs/meetingTimes'
import { addDays, centralDay, longWeekday } from '@domain/events/weekendCard'

/** The fields of an event this card reads. */
export interface ClosingEvent {
  id: string
  name: string
  source: string
  registration_status?: string | null
  registration_closes_at?: string | null
  registration_deadline?: string | null
  max_players?: number | null
  registered_count?: number | null
  status?: string | null
}

/** How far ahead a close counts as soon. */
export const CLOSING_DAYS = 7

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const
const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

/** The close of an event as a day and a time, a bare day meaning the end of it; null when it has none that can be read. */
export function closeOf(e: Pick<ClosingEvent, 'registration_closes_at' | 'registration_deadline'>): { day: string; hour: number; minute: number; endOfDay: boolean } | null {
  const text = (e.registration_closes_at || e.registration_deadline || '').trim()
  if (!text) return null
  const p = zonedParts(text)
  if (!p) return null
  const day = `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
  if (p.hour === undefined) return { day, hour: 23, minute: 59, endOfDay: true }
  return { day, hour: p.hour, minute: p.minute ?? 0, endOfDay: p.hour === 23 && (p.minute ?? 0) >= 55 }
}

const wall = (day: string, hour: number, minute: number): number => {
  const [y, m, d] = day.split('-').map(Number)
  return Date.UTC(y, m - 1, d, hour, minute)
}

/** The event whose entries close soonest within 7 days of now (and not yet), with when. Null when none does. */
export function closingSoonest<T extends ClosingEvent>(events: readonly T[], now: Date): { event: T; day: string; hour: number; minute: number; endOfDay: boolean } | null {
  const p = zonedParts(now)
  if (!p) return null
  const nowWall = wall(centralDay(now), p.hour ?? 0, p.minute ?? 0)
  const limit = wall(addDays(centralDay(now), CLOSING_DAYS), p.hour ?? 0, p.minute ?? 0)
  let best: { event: T; day: string; hour: number; minute: number; endOfDay: boolean } | null = null
  for (const event of events) {
    if (event.source !== 'lca' || event.registration_status !== 'open' || event.status === 'completed') continue
    if (event.max_players != null && event.registered_count != null && event.registered_count >= event.max_players) continue
    const close = closeOf(event)
    if (!close) continue
    const at = wall(close.day, close.hour, close.minute)
    if (at < nowWall || at > limit) continue
    if (!best || at < wall(best.day, best.hour, best.minute) || (at === wall(best.day, best.hour, best.minute) && event.id < best.event.id)) best = { event, ...close }
  }
  return best
}

/**
 * "Entries close today at 6:00 PM", "Entries close tomorrow at midnight", "Entries close Thursday at midnight",
 * and for a day a week away "Entries close Fri, Dec 18 at 6:00 PM". A close at the end of a day is midnight.
 */
export function closingWords(close: { day: string; hour: number; minute: number; endOfDay: boolean }, now: Date): string {
  const today = centralDay(now)
  const time = close.endOfDay ? 'midnight' : timeWords(close.hour, close.minute)
  let when: string
  if (close.day === today) when = 'today'
  else if (close.day === addDays(today, 1)) when = 'tomorrow'
  else if (close.day < addDays(today, 7)) when = longWeekday(close.day)
  else {
    const [y, m, d] = close.day.split('-').map(Number)
    when = `${SHORT_WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${SHORT_MONTHS[m - 1]} ${d}`
  }
  return `Entries close ${when} at ${time}`
}
