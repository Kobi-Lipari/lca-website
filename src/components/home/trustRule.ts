// src/components/home/trustRule.ts
//
// What the right half of the home hero's trust strip says (heroLook, from 1024 pixels): one of four contents, by this
// order, the first rule that holds winning. Pure: the page's events, the featured event of the Next up card, the finished
// events (for rule 2) and the clock go in, the choice comes out; nothing here reads the page or fetches.
//   1. More than 10 upcoming LCA events start in the current calendar month: "N events this month".
//   2. Else an LCA hosted event with results ended within the last 14 days: "Latest results: name, date".
//   3. Else at least one event other than the featured one starts within the next 14 days: "Coming up", up to 3 rows.
//   4. Else the Join line.
// Days are Louisiana days (Central), as everywhere on the site. An item with missing data is left out and the next rule applies.
import { addDays, centralDay, isDay } from '@domain/events/discovery'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'

/** Rule 1 needs MORE than this many LCA events from today to the end of the month. */
export const MONTH_COUNT_OVER = 10
/** Rule 2: a finished LCA event counts when its last day is today or up to this many days back. */
export const RESULTS_WITHIN_DAYS = 14
/** Rule 3: an event counts when it starts today or up to this many days ahead. */
export const SOON_WITHIN_DAYS = 14
/** Rule 3 shows at most this many rows. */
export const SOON_ROWS = 3

/** A finished LCA event as the results index lists it (GET /api/results). */
export interface FinishedEvent {
  id: string
  name: string
  date: string
  end_date: string | null
}

export type TrustChoice =
  | { rule: 1; count: number }
  | { rule: 2; event: FinishedEvent; day: string }
  | { rule: 3; rows: UnifiedTournament[] }
  | { rule: 4 }

export interface TrustInput {
  /** The calendar the page already has; undefined while it loads. */
  events: readonly UnifiedTournament[] | undefined
  /** The event the Next up card shows, or null. */
  featured: UnifiedTournament | null
  /** The finished LCA events (rule 2), or null while unknown or when they could not be read. */
  results: readonly FinishedEvent[] | null | undefined
  /** The moment the page reads as now. */
  now: number
}

const named = (name: string | null | undefined): boolean => typeof name === 'string' && name.trim() !== ''
const isLca = (e: UnifiedTournament): boolean => e.source === 'lca' || e.is_lca === 1

/** The upcoming LCA events that start from today to the end of today's calendar month. */
export function monthCount(events: readonly UnifiedTournament[], today: string): number {
  const month = today.slice(0, 7)
  return events.filter((e) => isLca(e) && named(e.name) && isDay(e.start_date) && e.start_date >= today && e.start_date.slice(0, 7) === month).length
}

/** The finished LCA event with the latest last day, within the window, or null. Ties go to the later start, then the name. */
export function latestResults(results: readonly FinishedEvent[] | null | undefined, today: string): { event: FinishedEvent; day: string } | null {
  const from = addDays(today, -RESULTS_WITHIN_DAYS)
  let best: { event: FinishedEvent; day: string } | null = null
  for (const event of results ?? []) {
    const day = event.end_date && isDay(event.end_date) && event.end_date >= event.date ? event.end_date : event.date
    if (!named(event.name) || !named(event.id) || !isDay(day) || day > today || day < from) continue
    if (!best || day > best.day || (day === best.day && (event.date > best.event.date || (event.date === best.event.date && event.name < best.event.name)))) best = { event, day }
  }
  return best
}

/** The events other than the featured one that start from today to 14 days on, soonest first (ties by name), at most 3 are shown by the caller. */
export function soonOthers(events: readonly UnifiedTournament[], featured: UnifiedTournament | null, today: string): UnifiedTournament[] {
  const until = addDays(today, SOON_WITHIN_DAYS)
  return events
    .filter((e) => named(e.name) && isDay(e.start_date) && e.start_date >= today && e.start_date <= until && e.id !== featured?.id)
    .sort((a, b) => a.start_date.localeCompare(b.start_date) || a.name.localeCompare(b.name))
}

export function chooseTrustRight(input: TrustInput): TrustChoice {
  const today = centralDay(input.now)
  const events = input.events ?? []
  const count = monthCount(events, today)
  if (count > MONTH_COUNT_OVER) return { rule: 1, count }
  const latest = latestResults(input.results, today)
  if (latest) return { rule: 2, event: latest.event, day: latest.day }
  const others = soonOthers(events, input.featured, today)
  if (others.length >= 1) return { rule: 3, rows: others.slice(0, SOON_ROWS) }
  return { rule: 4 }
}
