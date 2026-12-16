// domain/news/dates.ts — how an event's days read on a card or a results row.
import { formatDate } from '../format'

/** "Sat, Jun 13, 2026", or "Sat, Jun 13 – Sun, Jun 14, 2026" for an event over two days. */
export function eventDates(date: string, end: string | null): string {
  const single = !end || end === date
  const first = formatDate(date, { year: single })
  return single ? first : `${first} – ${formatDate(end, { year: true })}`
}
