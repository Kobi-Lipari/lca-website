// domain/events/homeHero.ts
//
// Which hero the homepage draws, picked from the events the page already has,
// by the calendar in Central time. First match wins, top to bottom:
//
//   event day   an LCA event is being played today
//   last call   an LCA event with online entry open starts within 14 days
//   register    an LCA event with online entry open starts within 30 days
//   announced   an LCA event not yet taking entries starts within 60 days
//   nearby      a Louisiana event of any kind starts within 14 days
//   quiet       Louisiana events are listed, but none close enough for a rung
//   clubs       nothing is listed (or the list could not be read)
//
// The Live, Featured and Results rungs wait for the data they need (round
// results, pinned festivals, final standings); a rung whose data is missing is
// never chosen, so none of them can render an empty frame. Partner events
// never take a registration rung, and out-of-state events never take the hero.
// The quiet and clubs rungs carry the three doors instead of an event.

import { isCancelled } from './cancelled'
import { runByLca } from './lcaListing'
import { zonedParts, LONG_WEEKDAYS as WEEKDAYS, MONTHS } from '../format/date'

export const LAST_CALL_DAYS = 14
export const REGISTER_DAYS = 30
export const ANNOUNCED_DAYS = 60
export const NEARBY_DAYS = 14

/** What the ladder needs to know of an event; the tournament feed's rows fit it. */
export interface HeroCandidate {
  id: string
  /** 'lca' for an event run on this site, 'clearinghouse' for a partner's. */
  source: 'lca' | 'clearinghouse'
  organizer?: string | null
  /** First day, YYYY-MM-DD. */
  start_date: string
  /** Last day, YYYY-MM-DD, when the event runs more than a day. */
  end_date?: string | null
  state?: string | null
  status?: string | null
  /** Present only when an LCA event was cancelled: such an event is never put forward. */
  cancelled_at?: string | null
  registration_status?: string | null
  max_players?: number | null
  registered_count?: number | null
}

export type HeroMode = 'eventDay' | 'lastCall' | 'register' | 'announced' | 'nearby' | 'quiet' | 'clubs'

export interface HeroPick<T extends HeroCandidate> {
  mode: HeroMode
  /** The event the hero is about; none in the quiet and clubs rungs. */
  event: T | null
  /** The registration state of an LCA event: whether online entry can be made. */
  registration: 'open' | 'full' | 'closed' | null
  /** Days from today to the first day; negative once it has started. */
  daysAway: number | null
}

const DAY_MS = 86_400_000

/** A calendar day (YYYY-MM-DD) as a whole day number, so differences ignore the clock and daylight saving. */
function dayNumber(day: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day)
  if (!m) return null
  return Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / DAY_MS)
}

/** Today's calendar day in Central time. */
export function centralDayNumber(now: Date | number = Date.now()): number {
  const p = zonedParts(now)
  if (!p) return Math.floor((typeof now === 'number' ? now : now.getTime()) / DAY_MS)
  return Math.floor(Date.UTC(p.year, p.month - 1, p.day) / DAY_MS)
}

function isLouisiana(e: HeroCandidate): boolean {
  return e.state === 'LA'
}

function isFull(e: HeroCandidate): boolean {
  return e.max_players != null && e.max_players > 0 && (e.registered_count ?? 0) >= e.max_players
}

/** Whether people can enter an LCA event online right now, in words: open, full or closed. */
export function registrationOf(e: HeroCandidate): 'open' | 'full' | 'closed' | null {
  if (e.source !== 'lca') return null
  if (e.registration_status !== 'open') return 'closed'
  return isFull(e) ? 'full' : 'open'
}

/**
 * Picks the hero. `events` is the feed in any order; completed events and
 * events whose last day has gone are ignored. Ties go to the earliest event,
 * then to the one with the lower id, so the pick never depends on feed order.
 */
export function selectHomeHero<T extends HeroCandidate>(events: readonly T[] | null | undefined, now: Date | number = Date.now()): HeroPick<T> {
  const today = centralDayNumber(now)
  const rows: Array<{ e: T; start: number; end: number }> = []
  for (const e of events ?? []) {
    if (e.status === 'completed' || isCancelled(e.cancelled_at)) continue
    const start = dayNumber(e.start_date)
    if (start === null) continue
    const endRaw = e.end_date ? dayNumber(e.end_date) : null
    const end = endRaw !== null && endRaw >= start ? endRaw : start
    if (end < today) continue
    rows.push({ e, start, end })
  }
  rows.sort((a, b) => a.start - b.start || a.e.id.localeCompare(b.e.id))

  const pick = (mode: HeroMode, row: { e: T; start: number } | undefined): HeroPick<T> | null =>
    row ? { mode, event: row.e, registration: registrationOf(row.e), daysAway: row.start - today } : null

  const lca = rows.filter((r) => r.e.source === 'lca')
  const lcaLa = lca.filter((r) => isLouisiana(r.e) || r.e.state == null)
  const entering = (r: { e: T }) => registrationOf(r.e) !== 'closed'

  const found =
    pick('eventDay', lcaLa.find((r) => r.start <= today && r.end >= today)) ??
    pick('lastCall', lcaLa.find((r) => r.start > today && r.start - today <= LAST_CALL_DAYS && entering(r))) ??
    pick('register', lcaLa.find((r) => r.start > today && r.start - today <= REGISTER_DAYS && entering(r))) ??
    pick('announced', lcaLa.find((r) => r.start > today && r.start - today <= ANNOUNCED_DAYS && !entering(r))) ??
    pick('nearby', rows.find((r) => isLouisiana(r.e) && r.start >= today - 0 && r.start - today <= NEARBY_DAYS)) ??
    null
  if (found) return found

  const anyListed = rows.some((r) => isLouisiana(r.e))
  return { mode: anyListed ? 'quiet' : 'clubs', event: null, registration: null, daysAway: null }
}

// ── The Glass panel: countdown words, side events and the status line ────────

/** What the panel needs of an event beyond the ladder's own fields. */
export interface PanelEvent extends HeroCandidate {
  name: string
  city?: string | null
  venue?: string | null
}

/** An en dash, written as an escape: ranges of days ("Jan 16–18") are the one place the page draws it. */
const RANGE = '–'

function dayParts(day: string): { y: number; m: number; d: number; weekday: number } | null {
  const n = dayNumber(day)
  if (n === null) return null
  const date = new Date(n * DAY_MS)
  return { y: date.getUTCFullYear(), m: date.getUTCMonth(), d: date.getUTCDate(), weekday: date.getUTCDay() }
}

/**
 * The countdown pill's words: "In 5 weeks" from 14 days away, "In 3 days"
 * when nearer, "Tomorrow", "Today" on the first day and "On now" on a later
 * day of an event that has started. Null when the distance is not known.
 */
export function countdownWords(daysAway: number | null | undefined): string | null {
  if (daysAway == null || !Number.isFinite(daysAway)) return null
  if (daysAway < 0) return 'On now'
  if (daysAway === 0) return 'Today'
  if (daysAway === 1) return 'Tomorrow'
  if (daysAway >= 14) return `In ${Math.floor(daysAway / 7)} weeks`
  return `In ${daysAway} days`
}

/** The event's days as "Jan 16–18", "Jan 31–Feb 2" or "Jan 16" for one day. */
export function dateRangeWords(start: string, end?: string | null): string {
  const a = dayParts(start)
  if (!a) return ''
  const b = end ? dayParts(end) : null
  const first = `${MONTHS[a.m]} ${a.d}`
  if (!b || dayNumber(end as string)! <= dayNumber(start)!) return first
  if (b.y === a.y && b.m === a.m) return `${first}${RANGE}${b.d}`
  return `${first}${RANGE}${MONTHS[b.m]} ${b.d}`
}

/** The weekdays of an event in words: "Saturday", or "Saturday to Monday" for more than one day. */
export function weekdayRangeWords(start: string, end?: string | null): string {
  const a = dayParts(start)
  if (!a) return ''
  const b = end ? dayParts(end) : null
  if (!b || dayNumber(end as string)! <= dayNumber(start)!) return WEEKDAYS[a.weekday]
  return `${WEEKDAYS[a.weekday]} to ${WEEKDAYS[b.weekday]}`
}

/** A day as "Sun, Jan 17", for a side event's row. */
export function shortDayWords(day: string): string {
  const a = dayParts(day)
  return a ? `${WEEKDAYS[a.weekday].slice(0, 3)}, ${MONTHS[a.m]} ${a.d}` : ''
}

/**
 * The weekend a day belongs to, as the day number of its Friday: Friday,
 * Saturday and Sunday, and the Monday that ends a long weekend. Null for
 * Tuesday to Thursday.
 */
function weekendOf(dayNum: number): number | null {
  const weekday = new Date(dayNum * DAY_MS).getUTCDay()
  switch (weekday) {
    case 5: return dayNum
    case 6: return dayNum - 1
    case 0: return dayNum - 2
    case 1: return dayNum - 3
    default: return null
  }
}

/** Every weekend (by its Friday) an event touches; an event is read as at most 14 days long. */
function weekendsOf(e: HeroCandidate): Set<number> {
  const out = new Set<number>()
  const start = dayNumber(e.start_date)
  if (start === null) return out
  const endRaw = e.end_date ? dayNumber(e.end_date) : null
  const end = endRaw !== null && endRaw >= start ? Math.min(endRaw, start + 13) : start
  for (let d = start; d <= end; d++) {
    const w = weekendOf(d)
    if (w !== null) out.add(w)
  }
  return out
}

const sameText = (a: string | null | undefined, b: string | null | undefined): boolean => {
  const x = (a ?? '').trim().toLowerCase()
  const y = (b ?? '').trim().toLowerCase()
  return x !== '' && x === y
}

/**
 * The side events of the hero's event: other events on the same weekend
 * (Friday to Sunday, with the Monday of a long weekend) in the same city or at
 * the same venue. Completed events and events already over are left out. They
 * come earliest first, ties by id, so the list never depends on feed order.
 */
export function sideEventsOf<T extends PanelEvent>(hero: T | null | undefined, events: readonly T[] | null | undefined, now: Date | number = Date.now()): T[] {
  if (!hero) return []
  const today = centralDayNumber(now)
  const weekends = weekendsOf(hero)
  if (weekends.size === 0) return []
  const out: Array<{ e: T; start: number }> = []
  for (const e of events ?? []) {
    if (e.id === hero.id || e.status === 'completed' || isCancelled(e.cancelled_at)) continue
    const start = dayNumber(e.start_date)
    if (start === null) continue
    const endRaw = e.end_date ? dayNumber(e.end_date) : null
    if ((endRaw !== null && endRaw >= start ? endRaw : start) < today) continue
    if (!sameText(e.city, hero.city) && !sameText(e.venue, hero.venue)) continue
    if (![...weekendsOf(e)].some((w) => weekends.has(w))) continue
    out.push({ e, start })
  }
  out.sort((a, b) => a.start - b.start || a.e.id.localeCompare(b.e.id))
  return out.map((r) => r.e)
}

/**
 * The status line's facts: how many events are on the calendar (Louisiana
 * events that are not over) and the first day of the next one. Count 0 and a
 * null day when nothing is listed.
 */
export function calendarSummary(events: readonly PanelEvent[] | null | undefined, now: Date | number = Date.now()): { count: number; nextDay: string | null } {
  const today = centralDayNumber(now)
  let count = 0
  let next: { n: number; day: string } | null = null
  for (const e of events ?? []) {
    if (e.status === 'completed' || isCancelled(e.cancelled_at) || !isLouisiana(e)) continue
    const start = dayNumber(e.start_date)
    if (start === null) continue
    const endRaw = e.end_date ? dayNumber(e.end_date) : null
    if ((endRaw !== null && endRaw >= start ? endRaw : start) < today) continue
    count++
    const first = Math.max(start, today)
    if (!next || first < next.n) next = { n: first, day: new Date(first * DAY_MS).toISOString().slice(0, 10) }
  }
  return { count, nextDay: next?.day ?? null }
}

/** Days from today (Central) to the event's first day; negative once it has started. Null when the date cannot be read. */
export function daysAwayOf(e: Pick<HeroCandidate, 'start_date'>, now: Date | number = Date.now()): number | null {
  const start = dayNumber(e.start_date)
  return start === null ? null : start - centralDayNumber(now)
}

/**
 * The Louisiana event the panel falls back on when the ladder picks none
 * (the quiet rung): the one that starts first, or is under way, of those not
 * over. Ties go to the lower id. Null when none is listed.
 */
export function nextUpcoming<T extends PanelEvent>(events: readonly T[] | null | undefined, now: Date | number = Date.now()): T | null {
  const today = centralDayNumber(now)
  let best: { e: T; start: number } | null = null
  for (const e of events ?? []) {
    if (e.status === 'completed' || isCancelled(e.cancelled_at) || !isLouisiana(e)) continue
    const start = dayNumber(e.start_date)
    if (start === null) continue
    const endRaw = e.end_date ? dayNumber(e.end_date) : null
    if ((endRaw !== null && endRaw >= start ? endRaw : start) < today) continue
    if (!best || start < best.start || (start === best.start && e.id.localeCompare(best.e.id) < 0)) best = { e, start }
  }
  return best?.e ?? null
}

// ── "Next up": LCA's own event first ─────────────────────────────────────────

/**
 * The event the "Next up" card features. The ladder's pick stands when LCA runs it. When it is an outside
 * organizer's event (the "nearby" rung) and LCA has an event of its own still to come in Louisiana, that one is
 * featured instead, so the home page leads with LCA's own tournament. An outside event that is the only one stays,
 * and the card calls it an "Outside organizer" event. Completed events and events whose last day has gone are ignored.
 */
export function nextUpEvent<T extends HeroCandidate>(picked: T | null, events: readonly T[] | null | undefined, now: Date | number = Date.now()): T | null {
  if (!picked || picked.source === 'lca') return picked
  const today = centralDayNumber(now)
  let best: { e: T; start: number } | null = null
  for (const e of events ?? []) {
    if (e.source !== 'lca' || e.status === 'completed' || isCancelled(e.cancelled_at)) continue
    if (!(e.state === 'LA' || e.state == null)) continue
    const start = dayNumber(e.start_date)
    if (start === null) continue
    const endRaw = e.end_date ? dayNumber(e.end_date) : null
    const end = endRaw !== null && endRaw >= start ? endRaw : start
    if (end < today) continue
    if (!best || start < best.start || (start === best.start && e.id.localeCompare(best.e.id) < 0)) best = { e, start }
  }
  return best ? best.e : picked
}

/** The kind tag on the "Next up" card: LCA's own event, or an event run by someone else. */
export function nextUpKind(e: Pick<HeroCandidate, 'source' | 'organizer'>): 'LCA event' | 'Outside organizer' {
  return runByLca(e) ? 'LCA event' : 'Outside organizer'
}
