// src/components/home/eventWords.ts
//
// An event as the homepage says it: its days with their weekdays, where its
// page is, and how full it is. Every date comes from formatDate, so each has
// its weekday.
import { formatDate } from '@/lib/format'
import { registrationSummary, type UnifiedTournament } from '@/areas/events/clearinghouse'
import { isScholasticTournament } from '@/areas/events/scholastic'

/** "Sat, Oct 24, 2026", or "Sat, Oct 24 to Sun, Oct 25, 2026" for an event of more than one day. */
export function eventDates(e: Pick<UnifiedTournament, 'start_date' | 'end_date'>): string {
  const start = e.start_date.slice(0, 10)
  const end = e.end_date?.slice(0, 10)
  if (!end || end <= start) return formatDate(start, { year: true })
  return `${formatDate(start)} to ${formatDate(end, { year: true })}`
}

/** Where an event opens: its page on this site, or a partner's own page in a new tab. */
export function eventLink(e: UnifiedTournament): { href: string; external: boolean } | null {
  if (e.source === 'lca') return { href: `/tournaments/${e.id}`, external: false }
  return e.link ? { href: e.link, external: true } : null
}

/** "12 of 40 spots filled", LCA events only, and only when the count is known. */
export function spotsLine(e: UnifiedTournament): string | null {
  return e.source === 'lca' ? registrationSummary(e) : null
}

/** The place line: "Baton Rouge" or "Baton Rouge, TX" outside Louisiana. */
export function placeLine(e: UnifiedTournament): string {
  if (!e.city) return ''
  return e.state && e.state !== 'LA' ? `${e.city}, ${e.state}` : e.city
}

/** "Sun, Jan 17", or "Sat, Jan 16 to Mon, Jan 18" for an event of more than one day: the row's dates, with no year. */
export function rowDates(e: Pick<UnifiedTournament, 'start_date' | 'end_date'>): string {
  const start = e.start_date.slice(0, 10)
  const end = e.end_date?.slice(0, 10)
  if (!end || end <= start) return formatDate(start)
  return `${formatDate(start)} to ${formatDate(end)}`
}

/** The tags a row shows on a desktop, in this order: Blitz, Rapid and Scholastic, from the event's name and sections. */
export function eventTags(e: Pick<UnifiedTournament, 'name' | 'sections'>): string[] {
  const tags: string[] = []
  if (/\b(blitz|bullet)\b/i.test(e.name)) tags.push('Blitz')
  else if (/\brapid\b/i.test(e.name)) tags.push('Rapid')
  if (isScholasticTournament(e.name, e.sections)) tags.push('Scholastic')
  return tags
}
