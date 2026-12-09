// src/lib/eventCalendar.ts
//
// An event as an iCalendar file (RFC 5545): one all-day event over every day of the tournament, with its place and
// the page's address. Pure, so it is tested without a browser.

export interface IcsEvent {
  name: string
  /** First day, YYYY-MM-DD (a longer date-time is cut to its day). */
  date: string
  /** Last day, YYYY-MM-DD, or null for a one-day event. */
  endDate: string | null
  place: string
  url: string
}

const day = (iso: string) => iso.slice(0, 10).replace(/-/g, '')

/** The day after a YYYY-MM-DD day, as YYYYMMDD (an all-day event ends the day after its last day). */
function nextDay(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10).replace(/-/g, '')
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/[;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n')

export function eventIcs(e: IcsEvent): string {
  const last = e.endDate && e.endDate.slice(0, 10) > e.date.slice(0, 10) ? e.endDate : e.date
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Louisiana Chess Association//Events//EN',
    'BEGIN:VEVENT',
    `UID:${day(e.date)}-${esc(e.name).replace(/[^A-Za-z0-9]+/g, '-').toLowerCase()}@louisianachess.org`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}`,
    `DTSTART;VALUE=DATE:${day(e.date)}`,
    `DTEND;VALUE=DATE:${nextDay(last)}`,
    `SUMMARY:${esc(e.name)}`,
    ...(e.place ? [`LOCATION:${esc(e.place)}`] : []),
    `URL:${e.url}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return `${lines.join('\r\n')}\r\n`
}
