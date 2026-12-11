// src/components/home/homeRows.ts
//
// Which rows the homepage's lists show: the upcoming events and the current
// champions, as plain functions the bands and their tests share.
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import type { ApiChampion } from '@/areas/events/api'
import { isScholasticTournament } from '@/areas/events/scholastic'

export const UPCOMING_COUNT = 6

/** The rows to show: Louisiana only, soonest first, without the hero's event. */
export function upcomingRows(list: readonly UnifiedTournament[], excludeIds: readonly string[] = []): UnifiedTournament[] {
  return list
    .filter((t) => t.state === 'LA' && !excludeIds.includes(t.id) && t.status !== 'completed')
    .sort((a, b) => a.start_date.localeCompare(b.start_date) || a.id.localeCompare(b.id))
    .slice(0, UPCOMING_COUNT)
}

/** The newest row of each kind, state first. */
export function currentChampions(rows: readonly ApiChampion[]): ApiChampion[] {
  const newest = (kind: ApiChampion['kind']) => rows.filter((r) => r.kind === kind).sort((a, b) => b.year - a.year)[0]
  return [newest('state'), newest('scholastic')].filter((r): r is ApiChampion => Boolean(r))
}

/** True when the newest title is no more than 13 months old: its year's end plus 13 months, counted in whole years from the year given. */
export function championsFresh(rows: readonly ApiChampion[], now: Date = new Date()): boolean {
  if (rows.length === 0) return false
  const newest = Math.max(...rows.map((r) => r.year))
  // A title of year Y is dated at its year's end; 13 months on is the end of January, Y + 2.
  return now.getTime() < Date.UTC(newest + 2, 1, 1)
}


// The event list of the homepage's side panel layout (build spec 5.4)

/** The most rows the list shows; "All tournaments" holds the rest. */
export const LIST_COUNT = 12

/** The list's filter chips: All, Scholastic, LCA events, Partner events and Near me. */
export type EventFilter = 'all' | 'scholastic' | 'lca' | 'partner' | 'near'

/** The chips in order, with their words. */
export const EVENT_FILTERS: ReadonlyArray<{ key: EventFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'scholastic', label: 'Scholastic' },
  { key: 'lca', label: 'LCA events' },
  { key: 'partner', label: 'Partner events' },
  { key: 'near', label: 'Near me' },
]

/** How far from the visitor an event may be to count as near, in miles. */
export const NEAR_MILES = 60

/** The Louisiana events still to come, soonest first, at most LIST_COUNT. The hero's event stays in. */
export function listRows(list: readonly UnifiedTournament[], today: string): UnifiedTournament[] {
  return list
    .filter((t) => t.state === 'LA' && t.status !== 'completed' && (t.end_date ?? t.start_date).slice(0, 10) >= today)
    .sort((a, b) => a.start_date.localeCompare(b.start_date) || a.id.localeCompare(b.id))
    .slice(0, LIST_COUNT)
}

/** The rows a chip keeps. Near me keeps the events whose city is within NEAR_MILES of the point given; with no point it keeps all. */
export function filterRows(
  rows: readonly UnifiedTournament[],
  filter: EventFilter,
  near: { within: (city: string | null) => boolean } | null = null,
): UnifiedTournament[] {
  switch (filter) {
    case 'scholastic': return rows.filter((t) => isScholasticTournament(t.name, t.sections))
    case 'lca': return rows.filter((t) => t.source === 'lca')
    case 'partner': return rows.filter((t) => t.source !== 'lca')
    case 'near': return near ? rows.filter((t) => near.within(t.city)) : [...rows]
    default: return [...rows]
  }
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** "5 events", "1 event". */
export function countWords(n: number): string {
  return `${n} ${n === 1 ? 'event' : 'events'}`
}

/** "January to March 2027", "January 2027", or "December 2026 to February 2027" across a year; '' for no rows. */
export function monthsWords(rows: readonly Pick<UnifiedTournament, 'start_date'>[]): string {
  const keys = rows.map((r) => /^(\d{4})-(\d{2})/.exec(r.start_date)).filter((m): m is RegExpExecArray => m !== null).map((m) => [Number(m[1]), Number(m[2])] as const)
  if (keys.length === 0) return ''
  const first = keys[0]
  const last = keys[keys.length - 1]
  if (first[0] === last[0] && first[1] === last[1]) return `${MONTHS[first[1] - 1]} ${first[0]}`
  if (first[0] === last[0]) return `${MONTHS[first[1] - 1]} to ${MONTHS[last[1] - 1]} ${first[0]}`
  return `${MONTHS[first[1] - 1]} ${first[0]} to ${MONTHS[last[1] - 1]} ${last[0]}`
}

/** The heading's small line: "5 events · January to March 2027"; "" for none. */
export function listSummary(rows: readonly Pick<UnifiedTournament, 'start_date'>[]): string {
  return rows.length === 0 ? '' : `${countWords(rows.length)} · ${monthsWords(rows)}`
}
