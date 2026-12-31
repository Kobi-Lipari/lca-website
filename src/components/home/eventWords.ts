// src/components/home/eventWords.ts
//
// An event as the homepage says it: its days with their weekdays, where its
// page is, and how full it is. Every date comes from formatDate, so each has
// its weekday.
import { isLcaOrganizer } from '@domain/events/lcaListing'
import { formatEventDates } from '@/lib/format'
import { registrationSummary, type UnifiedTournament } from '@/areas/events/clearinghouse'
import { isScholasticTournament } from '@/areas/events/scholastic'
import { FEATURES } from '@/lib/features'

/** "Sat, Oct 24", or "Sat, Oct 24 to Sun, Oct 25" for an event of more than one day; the year follows only when it is not this year. */
export function eventDates(e: Pick<UnifiedTournament, 'start_date' | 'end_date'>): string {
  const start = e.start_date.slice(0, 10)
  const end = e.end_date?.slice(0, 10)
  return formatEventDates(start, end)
}

/** Where an event opens: its page on this site, or a partner's own page in a new tab. */
export function eventLink(e: UnifiedTournament): { href: string; external: boolean } | null {
  if (e.source === 'lca') return { href: `/tournaments/${e.id}`, external: false }
  if (e.link) return { href: e.link, external: true }
  // LCA's own listing with no link: its page here says how to register.
  return isLcaOrganizer(e.organizer) ? { href: `/tournaments/p/${e.id}`, external: false } : null
}

/** "12 of 40 spots filled", LCA events only, and only when the count is known. */
export function spotsLine(e: UnifiedTournament): string | null {
  return e.source === 'lca' ? registrationSummary(e) : null
}

/**
 * An event's page on this site, an outside event's too where there are partner pages (newTournaments), which carry the
 * organizer's link; otherwise where eventLink goes.
 */
export function eventPageLink(e: UnifiedTournament): { href: string; external: boolean } | null {
  if (e.source !== 'lca' && FEATURES.newTournaments) return { href: `/tournaments/p/${e.id}`, external: false }
  return eventLink(e)
}

/** The place line: "Baton Rouge" or "Baton Rouge, TX" outside Louisiana. */
export function placeLine(e: UnifiedTournament): string {
  if (!e.city) return ''
  return e.state && e.state !== 'LA' ? `${e.city}, ${e.state}` : e.city
}

/** The row's dates, written as eventDates writes them. */
export function rowDates(e: Pick<UnifiedTournament, 'start_date' | 'end_date'>): string {
  const start = e.start_date.slice(0, 10)
  const end = e.end_date?.slice(0, 10)
  return formatEventDates(start, end)
}

/** The tags a row shows on a desktop, in this order: Blitz, Rapid and Scholastic, from the event's name, sections and eligibility. */
export function eventTags(e: Pick<UnifiedTournament, 'name' | 'sections'> & Partial<Pick<UnifiedTournament, 'eligibility'>>): string[] {
  const tags: string[] = []
  if (/\b(blitz|bullet)\b/i.test(e.name)) tags.push('Blitz')
  else if (/\brapid\b/i.test(e.name)) tags.push('Rapid')
  if (isScholasticTournament(e.name, e.sections, e.eligibility)) tags.push('Scholastic')
  return tags
}
