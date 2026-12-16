// domain/feeds/eventsIcs.ts
//
// The events list as an iCalendar feed (RFC 5545), the file behind "Subscribe
// to this list" (webcal://, WS04). One all-day event for each day-span in the
// list, with its place and its page's address. The caller hands in the rows
// the list shows, which come through the one listing condition, so a hidden
// draft and a member-created event are never in it. Every line ends in CRLF
// and is folded at 75 octets, text is escaped, and each event's UID is its id
// at the site's own name, so a subscriber's calendar updates an event instead
// of adding it again. Pure code: no clock but the one handed in.
import { addDays, isDay } from '../events/discovery'

export interface FeedEvent {
  id: string
  source: 'lca' | 'partner'
  name: string
  start_date: string
  end_date: string | null
  venue: string | null
  city: string | null
  state: string | null
  organizer: string | null
  /** The event's page, absolute. */
  url: string
}

const CRLF = '\r\n'

/** Text a value may hold: backslash, semicolon, comma and line breaks escaped. */
export function icsText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** A content line folded to at most 75 octets, each continuation starting with a space, never inside a character. */
export function foldLine(line: string): string {
  const encoder = new TextEncoder()
  if (encoder.encode(line).length <= 75) return line
  const parts: string[] = []
  let current = ''
  let size = 0
  for (const char of line) {
    const bytes = encoder.encode(char).length
    // The first line holds 75 octets; each folded one 74, since it starts with the space.
    const limit = parts.length === 0 ? 75 : 74
    if (size + bytes > limit) {
      parts.push(current)
      current = ''
      size = 0
    }
    current += char
    size += bytes
  }
  parts.push(current)
  return parts.join(`${CRLF} `)
}

const compact = (day: string) => day.replace(/-/g, '')

/** "20261024T153000Z" for an instant. */
function stamp(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
}

/**
 * The calendar text. An event whose first day is not a real day is left out
 * (a calendar cannot hold "date to be confirmed"); an end day that is not a
 * real day no earlier than the first is ignored, so the event is one day.
 */
export function eventsCalendar(events: readonly FeedEvent[], options: { name: string; nowMs: number }): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Louisiana Chess Association//Tournaments//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsText(options.name)}`,
  ]
  for (const e of events) {
    if (!isDay(e.start_date)) continue
    const last = e.end_date && isDay(e.end_date) && e.end_date >= e.start_date ? e.end_date : e.start_date
    const where = [e.venue, [e.city, e.state].filter(Boolean).join(', ')].filter(Boolean).join(', ')
    const words = [e.source === 'lca' ? 'LCA event' : 'Partner event', e.organizer ? `Organized by ${e.organizer}` : null, e.url].filter(Boolean).join('\n')
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.source}-${icsText(e.id).replace(/[^A-Za-z0-9._-]/g, '-')}@louisianachess.org`,
      `DTSTAMP:${stamp(options.nowMs)}`,
      `DTSTART;VALUE=DATE:${compact(e.start_date)}`,
      // An all-day event ends the day after its last day.
      `DTEND;VALUE=DATE:${compact(addDays(last, 1))}`,
      `SUMMARY:${icsText(e.name)}`,
      ...(where ? [`LOCATION:${icsText(where)}`] : []),
      `DESCRIPTION:${icsText(words)}`,
      `URL:${e.url}`,
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return lines.map(foldLine).join(CRLF) + CRLF
}
