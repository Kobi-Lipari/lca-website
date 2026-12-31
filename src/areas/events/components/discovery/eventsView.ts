// src/areas/events/components/discovery/eventsView.ts
//
// What the events list's four views share (WS04): an event's words, its place,
// its month, and the one adapter that lets the Map and the Calendar's list,
// which were drawn for the clearinghouse feed's rows, draw the new rows.
// Plain functions, tested without a browser.
import { ratingWords as ratedWords } from '../../ratingWords'
import { RUN_BY_LCA } from '@/lib/eventRowWords'
import { isLcaOrganizer } from '@domain/events/lcaListing'
import type { EventRow } from '@domain/contracts'
import { TYPE_LABELS } from '@domain/events/discovery'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { formatEventDate } from '@/lib/format'
import { LONG_MONTHS as MONTHS } from '@domain/format/date'
import { CANCELLED_WORD } from '@domain/events/cancelled'

/** "2026-10" for a row's first day, '' when it cannot be read. */
export function monthKey(row: Pick<EventRow, 'start_date'>): string {
  const m = /^(\d{4})-(\d{2})-\d{2}/.exec(row.start_date)
  return m ? `${m[1]}-${m[2]}` : ''
}

/** "October 2026" for "2026-10". */
export function monthLabel(key: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(key)
  return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : 'Date to be confirmed'
}

/** The rows under their months, in the order given. */
export function groupByMonth<T extends Pick<EventRow, 'start_date'>>(rows: readonly T[]): Array<{ key: string; rows: T[] }> {
  const groups: Array<{ key: string; rows: T[] }> = []
  for (const row of rows) {
    const key = monthKey(row)
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.rows.push(row)
    else groups.push({ key, rows: [row] })
  }
  return groups
}

/** The Monday on or before a day, "2026-10-19" for Wed, Oct 21; '' when the day cannot be read. */
export function weekKey(row: Pick<EventRow, 'start_date'>): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(row.start_date)
  if (!m) return ''
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}

/** "Week of Mon, Oct 19" for a Monday's day. */
export function weekLabel(key: string): string {
  return key ? `Week of ${formatEventDate(key)}` : 'Date to be confirmed'
}

/** The rows under their weeks (Monday first), in the order given. */
export function groupByWeek<T extends Pick<EventRow, 'start_date'>>(rows: readonly T[]): Array<{ key: string; rows: T[] }> {
  const groups: Array<{ key: string; rows: T[] }> = []
  for (const row of rows) {
    const key = weekKey(row)
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.rows.push(row)
    else groups.push({ key, rows: [row] })
  }
  return groups
}

/** "Baton Rouge" in Louisiana, "Gulfport, MS" elsewhere; "" when the listing has neither. */
export function placeOf(row: Pick<EventRow, 'city' | 'state'>): string {
  const city = (row.city ?? '').trim()
  const state = (row.state ?? '').trim()
  if (!city) return state && state !== 'LA' ? state : ''
  if (!state || state === 'LA' || /,\s*[A-Z]{2}\b/.test(city)) return city
  return `${city}, ${state}`
}

/** The type in words, "Classical". */
export const typeWords = (row: Pick<EventRow, 'type'>): string => TYPE_LABELS[row.type]

/** The type and the rating system, "Classical · Dual rated"; the type once where the rating system only repeats it. */
export function formatWords(row: Pick<EventRow, 'type' | 'rating_system'>, write: (system: string) => string = ratedWords): string {
  const type = typeWords(row)
  const system = row.rating_system?.trim()
  return system && system.toLowerCase() !== type.toLowerCase() ? `${type} · ${write(system)}` : type
}

/** Where an event's own page is: an LCA event's at /tournaments/:id, a partner's at /tournaments/p/:slug. */
export function eventPath(row: Pick<EventRow, 'source' | 'id' | 'slug'>): string {
  return row.source === 'lca' ? `/tournaments/${row.id}` : `/tournaments/p/${row.slug ?? row.id}`
}

/** What the address bar's `event=` names: an event's slug, else its id. */
export const eventKey = (row: Pick<EventRow, 'slug' | 'id'>): string => row.slug ?? row.id

const dollars = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`

/** "23 of 60 registered", or "23 registered" with no cap; null for a partner row, which never shows a count. */
export function registeredWords(row: EventRow): string | null {
  if (row.source !== 'lca') return null
  return row.capacity ? `${row.registered_count} of ${row.capacity} registered` : `${row.registered_count} registered`
}

/** The price an entry pays now, "From $25", and the step ahead when there is one; null for a partner row or an event with no price. */
export function priceWords(row: EventRow): string | null {
  if (row.source !== 'lca' || row.price_now === null) return null
  const free = row.price_top ? `Free to ${dollars(row.price_top)}` : 'Free'
  const now = row.price_now === 0 ? free : `From ${dollars(row.price_now)}`
  return row.price_next !== null && row.next_price_change ? `${now}, ${dollars(row.price_next)} from ${formatEventDate(row.next_price_change)}` : now
}

/** The fill of the registered bar, 0 to 100; null when there is no cap to fill against. */
export function fillPercent(row: EventRow): number | null {
  if (row.source !== 'lca' || !row.capacity) return null
  return Math.min(100, Math.round((row.registered_count / row.capacity) * 100))
}


/**
 * A new row as the feed's row the Map, the Calendar's list and today's helpers were drawn for. Only the fields they
 * read are filled; a partner row has no sections, count or fee, as before.
 */
export function toUnified(row: EventRow): UnifiedTournament {
  const lca = row.source === 'lca'
  return {
    id: row.id,
    name: row.name,
    start_date: row.start_date,
    end_date: row.end_date,
    organizer: row.organizer,
    city: row.city,
    state: row.state,
    venue: row.venue,
    rating_system: row.rating_system,
    eligibility: row.eligibility,
    contact: null,
    link: row.external_url,
    is_lca: lca ? 1 : 0,
    source: lca ? 'lca' : 'clearinghouse',
    registration_status: lca ? (row.status === 'open' || row.status === 'full' ? 'open' : row.status === 'closed' || row.status === 'cancelled' ? 'closed' : 'draft') : null,
    // These rows write one number, so an event with both free and paid sections writes none rather than "Free".
    entry_fee: lca && !row.price_top ? row.price_now : null,
    sections: [],
    status: lca ? (row.status === 'completed' ? 'completed' : 'upcoming') : null,
    max_players: lca ? row.capacity : null,
    registered_count: lca ? row.registered_count : null,
    club_name: lca ? row.organizer : null,
    ...(row.source === 'lca' && row.cancelled_at ? { cancelled_at: row.cancelled_at } : {}),
  }
}

/** The key the Map and the Calendar's list use for a row ("source-id"). */
export const unifiedKey = (row: Pick<EventRow, 'source' | 'id'>): string => `${row.source === 'lca' ? 'lca' : 'clearinghouse'}-${row.id}`

/** The status as plain words, for a table cell or a label a screen reader reads. */
export function statusWords(row: Pick<EventRow, 'source' | 'status' | 'organizer'>): string {
  if (row.source === 'partner') return row.status === 'completed' ? 'Completed' : isLcaOrganizer(row.organizer) ? RUN_BY_LCA : 'Outside organizer'
  switch (row.status) {
    case 'open': return 'Registration open'
    case 'announced': return 'Opens soon'
    case 'full': return 'Event full'
    case 'closed': return 'Registration closed'
    case 'in_progress': return 'In progress'
    case 'cancelled': return CANCELLED_WORD
    default: return 'Completed'
  }
}

/** "Showing Thu, Oct 8 to Wed, Jan 6": the first and last day any shown event starts; one day when there is only one. */
export function rangeWords(rows: readonly Pick<EventRow, 'start_date'>[]): string {
  if (rows.length === 0) return ''
  const days = rows.map((r) => r.start_date).sort()
  const first = days[0]
  const last = days[days.length - 1]
  return first === last ? `Showing ${formatEventDate(first)}` : `Showing ${formatEventDate(first)} to ${formatEventDate(last)}`
}

/**
 * The calendar feed for the list as it is filtered, as a webcal:// address on this site: the same filters as the
 * list, so a subscriber's calendar holds what the page shows. Null where there is no feed to give (the Results tab).
 */
export function feedAddress(filterText: string, host: string): string {
  return `webcal://${host}/api/events/feed${filterText}`
}


/** A rating system in plain words: "USCF" is "US Chess". */
export const ratingWords = (text: string | null | undefined): string => (text ?? '').replace(/\bUSCF\b/gi, 'US Chess')
