// src/areas/events/components/discovery/outsideRows.ts
//
// The events outside Louisiana and its neighbors, for the State choices the list's own answer leaves out (Florida,
// "Out of State" and "All"). The list's server answer holds Louisiana, Mississippi, Texas and Alabama; the older feed
// the live page reads holds every state's partner events, so for those choices its partner rows are drawn in the
// list's shape and put with the rest. They are partner listings, run and registered on the organizer's site, and
// each is filtered by the same days and the same type words as the answer it joins. Pure code, tested without a browser.
import type { EventRow } from '@domain/contracts'
import {
  addDays, eventStatus, eventType, safeExternalUrl, touchesRange, whenRange, type DayRange, type EventsQuery,
} from '@domain/events/discovery'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { NEARBY_STATE_CODES } from './pageQuery'

/** The days the answer was asked for: the Results tab's past, or the When choice's range narrowed by any picked dates. */
export function askedRange(events: EventsQuery, today: string): DayRange {
  if (events.tab === 'results') return { from: '1900-01-01', to: addDays(today, -1) }
  const range = whenRange(events.when, today, { from: events.from, to: events.to })
  if (events.when !== 'dates') {
    if (events.from && (!range.from || events.from > range.from)) range.from = events.from
    if (events.to && (!range.to || events.to < range.to)) range.to = events.to
  }
  return range
}

/** The feed's partner rows in states the list's answer leaves out, as list rows, for the days and type asked. */
export function outsideRows(feed: readonly UnifiedTournament[], events: EventsQuery, today: string): EventRow[] {
  const range = askedRange(events, today)
  const rows: EventRow[] = []
  for (const t of feed) {
    if (t.is_lca === 1 || !t.start_date) continue
    if ((t.state ?? '').toUpperCase() !== '' && NEARBY_STATE_CODES.includes((t.state ?? '').toUpperCase())) continue
    if (!touchesRange(t.start_date, t.end_date, range)) continue
    const type = eventType({ name: t.name, ratingSystem: t.rating_system })
    if (events.type && type !== events.type) continue
    rows.push({
      source: 'partner',
      id: t.id,
      slug: null,
      name: t.name,
      start_date: t.start_date,
      end_date: t.end_date && t.end_date !== t.start_date ? t.end_date : null,
      city: t.city,
      state: t.state,
      venue: t.venue,
      type,
      rating_system: t.rating_system,
      eligibility: t.eligibility,
      organizer: t.organizer,
      status: eventStatus({ source: 'partner', status: null, registrationStatus: null, registered: null, capacity: null, start: t.start_date, end: t.end_date }, today),
      external_url: safeExternalUrl(t.link),
    })
  }
  return rows
}

/** Two lists in one, by start day then name, as the server orders them (by name when asked). */
export function mergeRows(a: readonly EventRow[], b: readonly EventRow[], sort: EventsQuery['sort']): EventRow[] {
  const bySoonest = (x: EventRow, y: EventRow) => x.start_date.localeCompare(y.start_date) || x.name.localeCompare(y.name) || x.id.localeCompare(y.id)
  const merged = [...a, ...b]
  return merged.sort(sort === 'name' ? (x, y) => x.name.localeCompare(y.name) || bySoonest(x, y) : bySoonest)
}
