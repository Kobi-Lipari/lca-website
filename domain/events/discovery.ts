// domain/events/discovery.ts
//
// The rules of the events list (WS04): what When, Type, Region and Sort
// mean, how an event's type, status and next price step are read, and how a
// URL's filter line is read and written. The server (GET /api/events) and the
// site's four views both read this one file, so a filter means the same in
// the address bar, in the answer and on the page.
//
// Pure code: it imports nothing from the site or the server. Days are
// "YYYY-MM-DD" text, and "today" is the Central-time day the caller hands in
// (centralDay), never the machine's clock.

import { zonedParts } from '../format/date'
import { slugFor } from '../clubs/slug'
import { REGIONS } from '../clubs/regions'

// ── The choices ──────────────────────────────────────────────────────────────

export const WHEN_VALUES = ['weekend', '30-days', '3-months', 'any', 'dates'] as const
export type When = (typeof WHEN_VALUES)[number]

export const TYPE_VALUES = ['classical', 'quick', 'blitz', 'scholastic', 'fide'] as const
export type EventType = (typeof TYPE_VALUES)[number]

export const SORT_VALUES = ['soonest', 'name', 'distance'] as const
export type Sort = (typeof SORT_VALUES)[number]

export const VIEW_VALUES = ['list', 'calendar', 'map', 'table'] as const
export type View = (typeof VIEW_VALUES)[number]

/** The states the default Region choice shows: Louisiana and its neighbors. */
export const NEARBY_STATES: readonly string[] = ['LA', 'MS', 'TX', 'AL']

/** One of Louisiana's regions as a Region choice: its name made into an address part. */
export const LOUISIANA_REGION_KEYS: readonly string[] = REGIONS.map((name) => slugFor(name))

/**
 * Region: `nearby` (the default: Louisiana and its neighbors), `louisiana`,
 * one key for each of Louisiana's regions, or a neighboring state.
 */
export const REGION_VALUES: readonly string[] = ['nearby', 'louisiana', ...LOUISIANA_REGION_KEYS, 'mississippi', 'texas', 'alabama']

export const REGION_LABELS: Readonly<Record<string, string>> = {
  nearby: 'Louisiana and nearby states',
  louisiana: 'All of Louisiana',
  ...Object.fromEntries(REGIONS.map((name) => [slugFor(name), name])),
  mississippi: 'Mississippi',
  texas: 'Texas',
  alabama: 'Alabama',
}

const STATE_OF_REGION: Readonly<Record<string, string>> = { louisiana: 'LA', mississippi: 'MS', texas: 'TX', alabama: 'AL' }

export const WHEN_LABELS: Readonly<Record<When, string>> = {
  weekend: 'This weekend',
  '30-days': 'Next 30 days',
  '3-months': 'Next 3 months',
  any: 'Any time',
  dates: 'Pick dates',
}

export const TYPE_LABELS: Readonly<Record<EventType, string>> = {
  classical: 'Classical', quick: 'Quick', blitz: 'Blitz', scholastic: 'Scholastic', fide: 'FIDE',
}

export const SORT_LABELS: Readonly<Record<Sort, string>> = {
  soonest: 'Soonest first', name: 'Name A to Z', distance: 'Closest to me',
}

// ── Days ─────────────────────────────────────────────────────────────────────

const DAY = /^(\d{4})-(\d{2})-(\d{2})/

function toDate(day: string): Date {
  const m = DAY.exec(day)
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : new Date(NaN)
}

function toText(d: Date): string {
  return d.toISOString().slice(0, 10)
}

/** The calendar day in Central time at `nowMs`, as "YYYY-MM-DD". */
export function centralDay(nowMs: number): string {
  const p = zonedParts(nowMs)
  const pad = (n: number) => String(n).padStart(2, '0')
  return p ? `${p.year}-${pad(p.month)}-${pad(p.day)}` : toText(new Date(nowMs))
}

/** True for a real calendar day written "YYYY-MM-DD". */
export function isDay(text: unknown): text is string {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false
  const d = toDate(text)
  return !Number.isNaN(d.getTime()) && toText(d) === text
}

export function addDays(day: string, n: number): string {
  const d = toDate(day)
  d.setUTCDate(d.getUTCDate() + n)
  return toText(d)
}

/** The same day n months on, or the last day of that month when it is shorter. */
export function addMonths(day: string, n: number): string {
  const d = toDate(day)
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1))
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(d.getUTCDate(), last))
  return toText(target)
}

/** 0 for Sunday to 6 for Saturday. */
export function weekdayOf(day: string): number {
  return toDate(day).getUTCDay()
}

export interface DayRange { from: string | null; to: string | null }

/**
 * The days an event must touch to be listed. `weekend` is the coming Friday to
 * Sunday (today to Sunday from Friday on, today alone on a Sunday); `30-days`
 * and `3-months` run from today; `any` has no end; `dates` takes the caller's
 * own `from` and `to`. Every choice starts no earlier than `today` unless the
 * caller asks for earlier days itself (the Results tab does).
 */
export function whenRange(when: When, today: string, own: DayRange = { from: null, to: null }): DayRange {
  switch (when) {
    case 'weekend': {
      const weekday = weekdayOf(today)
      if (weekday === 0) return { from: today, to: today }
      const friday = addDays(today, 5 - weekday)
      return { from: weekday >= 5 ? today : friday, to: addDays(friday, 2) }
    }
    case '30-days':
      return { from: today, to: addDays(today, 30) }
    case '3-months':
      return { from: today, to: addMonths(today, 3) }
    case 'dates':
      return { from: own.from ?? today, to: own.to }
    default:
      return { from: own.from ?? today, to: own.to }
  }
}

/** Whether an event running `start` to `end` has any day inside the range. */
export function touchesRange(start: string, end: string | null, range: DayRange): boolean {
  const last = end && end >= start ? end : start
  if (range.from && last < range.from) return false
  if (range.to && start > range.to) return false
  return true
}

// ── Type ─────────────────────────────────────────────────────────────────────

const FAST_NAME = /\b(blitz|rapid|bullet|speed chess|quick chess)\b/i
const SCHOLASTIC_NAME = /\b(scholastic|k-?12|youth|junior|kids?|elementary|middle school|high school|school|grade|g\d{1,2}|u\d{2}\b)/i
const FIDE_TEXT = /\bfide\b/i
const BLITZ_NAME = /\b(blitz|bullet)\b/i

/**
 * The minutes on each player's clock for the whole game: the base time plus
 * the increment or delay counted over 60 moves, so "G/90+30" is 120 and
 * "15+10" is 25. A control with a move count ("40/90, SD/30") is classical. Null for
 * text that is not a clock.
 */
export function playerMinutes(timeControl: string | null | undefined): number | null {
  const text = (timeControl ?? '').trim()
  if (!text) return null
  const periods = /^(\d{1,2})\s*\/\s*(\d{1,3})\b(.*)$/.exec(text)
  if (periods && Number(periods[1]) >= 20) {
    const rest = playerMinutes(periods[3].replace(/^[\s,;]+/, ''))
    return Number(periods[2]) + (rest ?? 0)
  }
  const game = /^(?:G|SD|Game(?:\s*in)?)\s*\/?\s*(\d{1,3})(.*)$/i.exec(text)
  if (game) {
    const extra = /(?:\+|\binc(?:rement)?|\bd(?:elay)?)\s*\/?\s*(\d{1,3})/i.exec(game[2])
    return Number(game[1]) + (extra ? Number(extra[1]) : 0)
  }
  const plain = /^(\d{1,3})\s*(?:\+|\||\s)\s*(\d{1,3})\s*$/.exec(text)
  if (plain) return Number(plain[1]) + Number(plain[2])
  const minutesOnly = /^(\d{1,3})\s*min(?:ute)?s?\b/i.exec(text)
  return minutesOnly ? Number(minutesOnly[1]) : null
}

export interface TypeInput {
  name: string
  /** An LCA event's clock, "G/90+30"; partner listings have none. */
  timeControl?: string | null
  /** An LCA event's rating system or a partner listing's, "US Chess" or "FIDE". */
  ratingSystem?: string | null
  /** An LCA event's section names, where a name like "K-3" says the event is for schools. */
  sectionNames?: readonly string[]
  /** Who the event is open to, in the organizer's words: "Scholastic", "K-12 only". */
  eligibility?: string | null
}

/**
 * The one type an event is listed under. FIDE when its rating system or name
 * says so; blitz for a name that says blitz or bullet, or a clock under 15
 * minutes; quick for a name that says rapid or quick, or a clock from 15 to
 * 59 minutes; scholastic when the name, a section or the eligibility says it is for students;
 * else classical. A partner listing has only its name and rating system to go
 * by, so the clock rules apply to LCA events alone.
 */
export function eventType(input: TypeInput): EventType {
  const text = `${input.name} ${input.ratingSystem ?? ''}`
  if (FIDE_TEXT.test(text)) return 'fide'
  if (BLITZ_NAME.test(input.name)) return 'blitz'
  const minutes = playerMinutes(input.timeControl)
  if (minutes !== null && minutes < 15) return 'blitz'
  if (FAST_NAME.test(input.name) || (minutes !== null && minutes < 60)) return 'quick'
  if (SCHOLASTIC_NAME.test(input.name) || SCHOLASTIC_NAME.test(input.eligibility ?? '') || (input.sectionNames ?? []).some((n) => /\b(k-?\d{1,2}|grades?|u\d{1,2})\b/i.test(n))) return 'scholastic'
  return 'classical'
}

// ── Region ───────────────────────────────────────────────────────────────────

/** What a Region choice needs to know of an event. */
export interface RegionInput {
  state: string | null
  /** The key of the club's region for an LCA event run by a club; null for a partner listing or an event no club runs. */
  louisianaRegion: string | null
}

/** Whether an event is inside the Region choice. An unknown choice is read as the default. */
export function inRegion(region: string, e: RegionInput): boolean {
  const state = (e.state ?? '').toUpperCase()
  if (region === 'louisiana') return state === 'LA'
  if (STATE_OF_REGION[region]) return state === STATE_OF_REGION[region]
  if (LOUISIANA_REGION_KEYS.includes(region)) return state === 'LA' && e.louisianaRegion === region
  return NEARBY_STATES.includes(state)
}

// ── The event's words ────────────────────────────────────────────────────────

/** How an LCA event reads in the list: in words, never a code. */
export const EVENT_STATUS = ['announced', 'open', 'full', 'closed', 'in_progress', 'completed', 'listed', 'cancelled'] as const
export type EventStatus = (typeof EVENT_STATUS)[number]

export interface StatusInput {
  source: 'lca' | 'partner'
  status: string | null
  registrationStatus: string | null
  registered: number | null
  capacity: number | null
  start: string
  end: string | null
  /** An LCA event that was cancelled. */
  cancelled?: boolean
}

/**
 * The status of an event today: `cancelled` for an LCA event that was called off, whatever else it says; `completed` once it is marked so or its last
 * day has gone, `in_progress` while it is under way, `open`, `full` or
 * `closed` for an LCA event that has opened registration, `announced` for one
 * that has not; every partner listing is `listed`, which says nothing of
 * registration because it registers on the organizer's site.
 */
export function eventStatus(input: StatusInput, today: string): EventStatus {
  const last = input.end && input.end >= input.start ? input.end : input.start
  if (input.source === 'partner') return last < today ? 'completed' : 'listed'
  if (input.cancelled) return 'cancelled'
  if (input.status === 'completed' || last < today) return 'completed'
  if (input.status === 'active' || (input.start <= today && today <= last)) return 'in_progress'
  if (input.registrationStatus === 'open') {
    return input.capacity !== null && input.capacity > 0 && (input.registered ?? 0) >= input.capacity ? 'full' : 'open'
  }
  return input.registrationStatus === 'closed' ? 'closed' : 'announced'
}

export interface PriceInput {
  fees: ReadonlyArray<{ regular: number; early: number | null; late: number | null }>
  earlyDeadline: string | null
  lateAfter: string | null
}

export interface Prices {
  price_now: number | null
  price_next: number | null
  next_price_change: string | null
  /** The dearest price today, given only where price_now is 0 and another section costs money. */
  price_top?: number
}

/**
 * The lowest price an entry pays today across the sections, the price after
 * the next step and the day that step begins. The early price holds through
 * its deadline, so the regular price starts the day after it; the late price
 * starts on its own day. Nothing is invented: with no step ahead the next
 * price and its day are null.
 */
export function eventPrices(input: PriceInput, today: string): Prices {
  if (input.fees.length === 0) return { price_now: null, price_next: null, next_price_change: null }
  const lowest = (pick: (f: PriceInput['fees'][number]) => number | null): number | null => {
    const values = input.fees.map(pick).filter((n): n is number => n !== null)
    return values.length ? Math.min(...values) : null
  }
  const regular = lowest((f) => f.regular)
  const early = lowest((f) => f.early)
  const late = lowest((f) => f.late)
  const earlyHolds = early !== null && !!input.earlyDeadline && input.earlyDeadline >= today
  const lateStarted = late !== null && !!input.lateAfter && input.lateAfter <= today
  // "Free" alone would be wrong where only some sections are free, so the dearest price today is given too.
  const top = Math.max(0, ...input.fees.map((f) => (earlyHolds ? f.early : lateStarted ? f.late : f.regular) ?? 0))
  const priced = (price_now: number | null, price_next: number | null, next_price_change: string | null): Prices =>
    ({ price_now, price_next, next_price_change, ...(price_now === 0 && top > 0 ? { price_top: top } : {}) })
  if (earlyHolds) return priced(early, regular, addDays(input.earlyDeadline as string, 1))
  if (lateStarted) return priced(late, null, null)
  if (late !== null && input.lateAfter && input.lateAfter > today) return priced(regular, late, input.lateAfter)
  return priced(regular, null, null)
}

// ── The URL ──────────────────────────────────────────────────────────────────

/** The filter line, view and open preview as the address bar holds them. */
export interface EventsQuery {
  tab: 'upcoming' | 'results'
  view: View
  when: When
  type: EventType | null
  region: string
  sort: Sort
  from: string | null
  to: string | null
  /** The open preview: an event's slug. */
  event: string | null
  q: string
}

export const DEFAULT_EVENTS_QUERY: EventsQuery = {
  tab: 'upcoming', view: 'list', when: 'any', type: null, region: 'nearby', sort: 'soonest', from: null, to: null, event: null, q: '',
}

const oneOf = <T extends string>(values: readonly T[], value: string | null): T | null =>
  value !== null && (values as readonly string[]).includes(value) ? (value as T) : null

/**
 * Reads the address bar. A value it does not know is dropped, so a stale or
 * hand-typed link opens the default, never an error. `dates` with no valid
 * day falls back to `any`.
 */
export function parseEventsQuery(params: URLSearchParams): EventsQuery {
  const from = params.get('from')
  const to = params.get('to')
  const when = oneOf(WHEN_VALUES, params.get('when')) ?? DEFAULT_EVENTS_QUERY.when
  const region = params.get('region')
  const q: EventsQuery = {
    tab: params.get('tab') === 'results' ? 'results' : 'upcoming',
    view: oneOf(VIEW_VALUES, params.get('view')) ?? 'list',
    when,
    type: oneOf(TYPE_VALUES, params.get('type')),
    region: region && REGION_VALUES.includes(region) ? region : DEFAULT_EVENTS_QUERY.region,
    sort: oneOf(SORT_VALUES, params.get('sort')) ?? 'soonest',
    from: isDay(from) ? from : null,
    to: isDay(to) ? to : null,
    event: (params.get('event') ?? '').trim() || null,
    q: (params.get('q') ?? '').trim().slice(0, 100),
  }
  if (q.when === 'dates' && !q.from && !q.to) q.when = 'any'
  if (q.from && q.to && q.to < q.from) [q.from, q.to] = [q.to, q.from]
  if (q.when !== 'dates') { q.from = null; q.to = null }
  // Calendar, Map and Table do not apply to past results.
  if (q.tab === 'results') q.view = 'list'
  return q
}

/**
 * Writes the address bar's query for a state, leaving out whatever is the
 * default, so a link to the unfiltered list is plain /tournaments. Keys are
 * written in a fixed order, so one state has one address.
 */
export function eventsQueryString(q: EventsQuery): string {
  const out = new URLSearchParams()
  if (q.tab === 'results') out.set('tab', 'results')
  if (q.view !== 'list' && q.tab !== 'results') out.set('view', q.view)
  if (q.when !== DEFAULT_EVENTS_QUERY.when) out.set('when', q.when)
  if (q.when === 'dates') {
    if (q.from) out.set('from', q.from)
    if (q.to) out.set('to', q.to)
  }
  if (q.type) out.set('type', q.type)
  if (q.region !== DEFAULT_EVENTS_QUERY.region) out.set('region', q.region)
  if (q.sort !== DEFAULT_EVENTS_QUERY.sort) out.set('sort', q.sort)
  if (q.q) out.set('q', q.q)
  if (q.event) out.set('event', q.event)
  const text = out.toString()
  return text ? `?${text}` : ''
}

/** What the API is asked, from the page's state: the preview and the view are client state and never sent. */
export function apiQueryString(q: EventsQuery, todayDay: string): string {
  const out = new URLSearchParams()
  if (q.tab === 'results') {
    out.set('to', addDays(todayDay, -1))
    out.set('from', '1900-01-01')
  } else if (q.when === 'dates') {
    if (q.from) out.set('from', q.from)
    if (q.to) out.set('to', q.to)
  } else if (q.when !== 'any') {
    out.set('when', q.when)
  }
  if (q.type) out.set('type', q.type)
  if (q.region !== DEFAULT_EVENTS_QUERY.region) out.set('region', q.region)
  if (q.sort !== 'soonest') out.set('sort', q.sort)
  const text = out.toString()
  return text ? `?${text}` : ''
}

/** The chips of the applied filters, in the order the line draws them. */
export interface AppliedChip { key: 'when' | 'type' | 'region' | 'q'; label: string }

export function appliedChips(q: EventsQuery): AppliedChip[] {
  const chips: AppliedChip[] = []
  if (q.when !== 'any') {
    const label = q.when === 'dates' ? [q.from, q.to].filter(Boolean).join(' to ') : WHEN_LABELS[q.when]
    chips.push({ key: 'when', label })
  }
  if (q.type) chips.push({ key: 'type', label: TYPE_LABELS[q.type] })
  if (q.region !== DEFAULT_EVENTS_QUERY.region) chips.push({ key: 'region', label: REGION_LABELS[q.region] ?? q.region })
  if (q.q) chips.push({ key: 'q', label: `"${q.q}"` })
  return chips
}

/** The query with one filter put back to its default. */
export function withoutChip(q: EventsQuery, key: AppliedChip['key']): EventsQuery {
  switch (key) {
    case 'when': return { ...q, when: 'any', from: null, to: null }
    case 'type': return { ...q, type: null }
    case 'region': return { ...q, region: DEFAULT_EVENTS_QUERY.region }
    default: return { ...q, q: '' }
  }
}

/** Clear all: every filter back to its default, the tab, view and sort kept. */
export function clearedEventsQuery(q: EventsQuery): EventsQuery {
  return { ...DEFAULT_EVENTS_QUERY, tab: q.tab, view: q.view, sort: q.sort === 'distance' ? 'soonest' : q.sort }
}

// ── A partner's link ─────────────────────────────────────────────────────────

/**
 * The address a listing's "Registers on the organizer's site" button opens, or
 * null when there is nothing safe to open. A bare address ("example.org/x")
 * gets https://; only http and https are kept, and a value with no dot in its
 * host or with spaces in it is refused, so the page falls back to "Contact the
 * organizer". The value is checked here and never fetched.
 */
export function safeExternalUrl(link: string | null | undefined): string | null {
  const text = (link ?? '').trim()
  if (!text || /\s/.test(text)) return null
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`
  let url: URL
  try {
    url = new URL(withScheme)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  if (!url.hostname.includes('.') || url.hostname.startsWith('.') || url.hostname.endsWith('.')) return null
  return url.toString()
}
