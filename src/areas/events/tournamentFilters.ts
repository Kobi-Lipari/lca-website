// src/areas/events/tournamentFilters.ts
//
// The Tournaments page's filters as plain data (decision 116), so the page,
// its two views and the tests read the same rules:
//   - When: any date, this weekend, the next 30 days, the next 3 months, or
//     past tournaments (which replaced the Upcoming and Past tabs). Every
//     range is a run of whole calendar days in Central time, the LCA's own
//     clock, whatever zone the visitor's device is in.
//   - Type: all types, scholastic, open / adult, or blitz and rapid, and on
//     its own "LCA hosted only", which goes with any of them.
//   - Where: one town (city=New+Orleans) or one of the five regions
//     (region=north-louisiana), and with it "Partner events only" (partner=1),
//     the opposite of "LCA hosted only" (lca=1). The homepage's chips link here.
//   - State, and the search words, as before.
//   - The view: the calendar (the default) or the map.
// Each filter lives in the page's address (tournamentQueryString), so a view
// can be shared and the browser's Back button steps back through filters.
// Values at their defaults are left out, so the bare /tournaments is the
// default view.
import { runByLca } from '@domain/events/lcaListing'
import { regionFromSlug, regionOfTown, regionSlug, sameTown } from '@domain/events/eventRegions'
import type { Region } from '@domain/clubs/regions'
import { zonedParts } from '@domain/format/date'
import { matchesSearch, normalizeSearchText } from '@domain/format/searchText'
import type { UnifiedTournament } from './clearinghouse'
import { isScholasticTournament } from './scholastic'

export type TournamentView = 'calendar' | 'map'
export type WhenFilter = 'any' | 'weekend' | '30-days' | '3-months' | 'past'
export type TypeFilter = 'all' | 'scholastic' | 'open' | 'blitz-rapid'
export type StateFilter = 'LA' | 'MS' | 'AL' | 'TX' | 'FL' | 'out-of-state' | 'all'

/** Everything the page's filters hold. */
export interface TournamentQuery {
  view: TournamentView
  when: WhenFilter
  type: TypeFilter
  /** Only the events the LCA hosts (is_lca). Goes with any type. */
  lcaOnly: boolean
  state: StateFilter
  /** The search box's words, as typed. */
  q: string
  /** Only the events that are not hosted by the LCA (partner events). The opposite of lcaOnly; never on with it. */
  partnerOnly: boolean
  /** One town, as typed in the address ("New Orleans"); "" for any town. */
  city: string
  /** One of the five regions; null for any. */
  region: Region | null
  /** US Chess rated only, behind FEATURES.tournamentQuickFilters. */
  rated: boolean
  /** Registers on this site only, behind FEATURES.tournamentQuickFilters. */
  here: boolean
}

export const DEFAULT_QUERY: TournamentQuery = {
  view: 'calendar', when: 'any', type: 'all', lcaOnly: false, state: 'LA', q: '', rated: false, here: false,
  partnerOnly: false, city: '', region: null,
}

export const WHEN_OPTIONS: ReadonlyArray<{ value: WhenFilter; label: string }> = [
  { value: 'any', label: 'Any date' },
  { value: 'weekend', label: 'This weekend' },
  { value: '30-days', label: 'Next 30 days' },
  { value: '3-months', label: 'Next 3 months' },
  { value: 'past', label: 'Past tournaments' },
]

export const TYPE_OPTIONS: ReadonlyArray<{ value: TypeFilter; label: string }> = [
  { value: 'all', label: 'All types' },
  { value: 'scholastic', label: 'Scholastic' },
  { value: 'open', label: 'Open / adult' },
  { value: 'blitz-rapid', label: 'Blitz and rapid' },
]

export const STATE_OPTIONS: ReadonlyArray<{ value: StateFilter; label: string }> = [
  { value: 'LA', label: 'Louisiana' },
  { value: 'MS', label: 'Mississippi' },
  { value: 'AL', label: 'Alabama' },
  { value: 'TX', label: 'Texas' },
  { value: 'FL', label: 'Florida' },
  { value: 'out-of-state', label: 'Out of State' },
  { value: 'all', label: 'All' },
]

// ── The address ───────────────────────────────────────────────────────────────

const VIEWS: readonly TournamentView[] = ['calendar', 'map']
const STATES = STATE_OPTIONS.map((o) => o.value)
const oneOf = <T extends string>(values: readonly T[], raw: string | null, fallback: T): T =>
  values.find((v) => v === raw) ?? fallback

/** The filters an address holds; anything missing or unknown is its default. */
export function parseTournamentQuery(params: URLSearchParams): TournamentQuery {
  const state = params.get('state')
  const lcaOnly = params.get('lca') === '1'
  return {
    view: oneOf(VIEWS, params.get('view'), DEFAULT_QUERY.view),
    when: oneOf(WHEN_OPTIONS.map((o) => o.value), params.get('when'), DEFAULT_QUERY.when),
    type: oneOf(TYPE_OPTIONS.map((o) => o.value), params.get('type'), DEFAULT_QUERY.type),
    lcaOnly,
    // The opposite of lca=1: partner=1, or lca=0. Both together keep lca=1, which is the narrower reading.
    partnerOnly: !lcaOnly && (params.get('partner') === '1' || params.get('lca') === '0'),
    city: (params.get('city') ?? '').trim().replace(/\s+/g, ' ').slice(0, 80),
    region: regionFromSlug(params.get('region')),
    // State codes are matched whatever their case: ?state=ms is Mississippi.
    state: oneOf(STATES, state && state.length === 2 ? state.toUpperCase() : state, DEFAULT_QUERY.state),
    q: params.get('q') ?? '',
    rated: params.get('rated') === '1',
    here: params.get('here') === '1',
  }
}

/** The address's query for the filters, in a fixed order, with defaults left out: "" for the default view. */
export function tournamentQueryString(query: TournamentQuery): string {
  const params = new URLSearchParams()
  if (query.view !== DEFAULT_QUERY.view) params.set('view', query.view)
  if (query.q.trim() !== '') params.set('q', query.q)
  if (query.state !== DEFAULT_QUERY.state) params.set('state', query.state)
  if (query.when !== DEFAULT_QUERY.when) params.set('when', query.when)
  if (query.type !== DEFAULT_QUERY.type) params.set('type', query.type)
  if (query.lcaOnly) params.set('lca', '1')
  else if (query.partnerOnly) params.set('partner', '1')
  if (query.city.trim() !== '') params.set('city', query.city.trim())
  if (query.region) params.set('region', regionSlug(query.region))
  if (query.rated) params.set('rated', '1')
  if (query.here) params.set('here', '1')
  const text = params.toString()
  return text ? `?${text}` : ''
}

/** Whether any filter narrows the list. The view is not a filter. */
export function hasActiveFilters(query: TournamentQuery): boolean {
  return (
    query.q.trim() !== '' || query.state !== DEFAULT_QUERY.state || query.when !== DEFAULT_QUERY.when ||
    query.type !== DEFAULT_QUERY.type || query.lcaOnly || query.partnerOnly || query.city.trim() !== '' || query.region !== null ||
    query.rated || query.here
  )
}

/** Every filter back at its default, keeping the view. */
export function clearedQuery(query: TournamentQuery): TournamentQuery {
  return { ...DEFAULT_QUERY, view: query.view }
}

// ── The active filters, as chips (decision 120) ──────────────────────────────

export type FilterKey = 'state' | 'when' | 'type' | 'lcaOnly' | 'partnerOnly' | 'city' | 'region' | 'rated' | 'here' | 'q'

/** One filter that narrows the list: the words of its chip, and the name of the button that removes it. */
export interface ActiveFilter {
  key: FilterKey
  label: string
  removeLabel: string
}

/**
 * The filters that narrow the list, in the order of the controls (State, When,
 * Type, then the search words), each worded for a chip and for the button that
 * removes it. A State of Louisiana counts, though it is the page's default: the
 * chip is what makes it plain that the list is only Louisiana's. `quick` adds
 * the two quick filters, which the page draws only while its switch is on.
 */
export function activeFilters(query: TournamentQuery, quick = false): ActiveFilter[] {
  const out: ActiveFilter[] = []
  const add = (key: FilterKey, label: string, what: string) => out.push({ key, label, removeLabel: `Remove ${what} filter: ${label.replace(/^[^:]+: /, '')}` })
  if (query.state !== 'all') add('state', `State: ${STATE_OPTIONS.find((o) => o.value === query.state)?.label ?? query.state}`, 'State')
  if (query.when !== 'any') add('when', `When: ${WHEN_OPTIONS.find((o) => o.value === query.when)?.label ?? query.when}`, 'When')
  if (query.type !== 'all') add('type', `Type: ${TYPE_OPTIONS.find((o) => o.value === query.type)?.label ?? query.type}`, 'Type')
  if (query.lcaOnly) add('lcaOnly', 'Type: Run by LCA only', 'Run by LCA only')
  if (query.partnerOnly) add('partnerOnly', 'Type: Run by another group only', 'Run by another group only')
  if (query.city.trim() !== '') add('city', `Town: ${query.city.trim()}`, 'Town')
  if (query.region) add('region', `Region: ${query.region}`, 'Region')
  if (quick && query.rated) add('rated', 'Type: US Chess rated', 'US Chess rated')
  if (quick && query.here) add('here', 'Type: Register on this site', 'Register on this site')
  if (query.q.trim() !== '') add('q', `Search: ${query.q.trim()}`, 'Search')
  return out
}

/**
 * The filters with one taken off: State and the rest go to "all", "any date" or
 * off. Taking State off is "All" in the address (?state=all), not the page's
 * default, so a person who took it off finds it off again on a reload.
 */
export function withoutFilter(query: TournamentQuery, key: FilterKey): TournamentQuery {
  switch (key) {
    case 'state': return { ...query, state: 'all' }
    case 'when': return { ...query, when: 'any' }
    case 'type': return { ...query, type: 'all' }
    case 'lcaOnly': return { ...query, lcaOnly: false }
    case 'partnerOnly': return { ...query, partnerOnly: false }
    case 'city': return { ...query, city: '' }
    case 'region': return { ...query, region: null }
    case 'rated': return { ...query, rated: false }
    case 'here': return { ...query, here: false }
    case 'q': return { ...query, q: '' }
  }
}

/** Every filter off, State included, keeping the view: what "Clear all" does. */
export function allFiltersOff(query: TournamentQuery): TournamentQuery {
  return { ...DEFAULT_QUERY, state: 'all', view: query.view }
}

// ── Days in Central time ──────────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0')
const dayText = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
const dayDate = (day: string) => new Date(`${day}T00:00:00Z`)

/** Today's date in Central time, "YYYY-MM-DD". */
export function centralToday(nowMs: number = Date.now()): string {
  const p = zonedParts(nowMs)
  return p ? `${p.year}-${pad(p.month)}-${pad(p.day)}` : dayText(new Date(nowMs))
}

/** The calendar day n days after `day` (before it for a negative n). */
export function addDays(day: string, n: number): string {
  const d = dayDate(day)
  d.setUTCDate(d.getUTCDate() + n)
  return dayText(d)
}

/** The same day of the month n months on, or that month's last day when it is shorter: January 31 and 1 month is February 28. */
export function addMonths(day: string, n: number): string {
  const d = dayDate(day)
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1))
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(d.getUTCDate(), last))
  return dayText(target)
}

/** The day's weekday, 0 for Sunday to 6 for Saturday. */
export function weekdayOf(day: string): number {
  return dayDate(day).getUTCDay()
}

/**
 * The days a When choice covers, first and last included, from today in
 * Central time; null for "Any date" and "Past tournaments", which no range
 * narrows. This weekend is Friday to Sunday: the coming one from Monday to
 * Thursday, and the rest of the one under way from Friday to Sunday.
 */
export function whenRange(when: WhenFilter, nowMs: number = Date.now()): { from: string; to: string } | null {
  const today = centralToday(nowMs)
  switch (when) {
    case 'weekend': {
      const weekday = weekdayOf(today)
      // Sunday: only today is left of the weekend.
      if (weekday === 0) return { from: today, to: today }
      // The coming Friday from Monday to Thursday; today on Friday; yesterday on Saturday.
      const friday = addDays(today, 5 - weekday)
      return { from: weekday >= 5 ? today : friday, to: addDays(friday, 2) }
    }
    case '30-days':
      return { from: today, to: addDays(today, 30) }
    case '3-months':
      return { from: today, to: addMonths(today, 3) }
    default:
      return null
  }
}

/** The event's first and last day as "YYYY-MM-DD", or null when its start cannot be read. */
export function eventDays(t: Pick<UnifiedTournament, 'start_date' | 'end_date'>): { start: string; end: string } | null {
  const start = /^\d{4}-\d{2}-\d{2}/.exec(t.start_date ?? '')?.[0]
  if (!start) return null
  const end = /^\d{4}-\d{2}-\d{2}/.exec(t.end_date ?? '')?.[0]
  return { start, end: end && end >= start ? end : start }
}

/** Whether the event runs on any day of the When choice's range. */
export function matchesWhen(t: UnifiedTournament, when: WhenFilter, nowMs: number = Date.now()): boolean {
  const range = whenRange(when, nowMs)
  if (!range) return true
  const days = eventDays(t)
  return days !== null && days.start <= range.to && days.end >= range.from
}

// ── Type ──────────────────────────────────────────────────────────────────────

/** Names that say the event is played fast, whatever its clock. */
const FAST_NAME = /\b(blitz|rapid|bullet|speed chess|quick chess)\b/i

/**
 * Minutes on each player's clock for the whole game, the base time plus the
 * increment or delay counted over 60 moves (5 seconds a move is 5 minutes):
 * the measure US Chess and FIDE rate by. "G/30;d5" is 35, "G/90+30" is 120,
 * "15+10" is 25. A control with a move count ("40/90, SD/30") is a classical
 * one, read as the time for its first moves and the rest. Null for text that
 * is not a clock.
 */
export function playerMinutes(timeControl: string | null | undefined): number | null {
  const text = (timeControl ?? '').trim()
  if (!text) return null
  const periods = /^(\d{1,2})\s*\/\s*(\d{1,3})\b(.*)$/.exec(text)
  if (periods && Number(periods[1]) >= 20) {
    // Moves in a time: classical. The rest, if it says, is added on.
    const rest = playerMinutes(periods[3].replace(/^[\s,;]+/, ''))
    return Number(periods[2]) + (rest ?? 0)
  }
  const game = /^(?:G|SD|Game(?:\s*in)?)\s*\/?\s*(\d{1,3})(.*)$/i.exec(text)
  const plain = /^(\d{1,3})\s*(?:\+|\||\s)\s*(\d{1,3})\s*$/.exec(text)
  const minutesOnly = /^(\d{1,3})\s*min(?:ute)?s?\b/i.exec(text)
  if (game) {
    const extra = /(?:\+|\binc(?:rement)?|\bd(?:elay)?)\s*\/?\s*(\d{1,3})/i.exec(game[2])
    return Number(game[1]) + (extra ? Number(extra[1]) : 0)
  }
  if (plain) return Number(plain[1]) + Number(plain[2])
  if (minutesOnly) return Number(minutesOnly[1])
  return null
}

/**
 * Blitz or rapid: a name that says so, or a clock under 60 minutes a player
 * for the whole game (FIDE's line between rapid and classical). An LCA
 * event's clock is time_control; a partner event has none, so only its name
 * can say.
 */
export function isBlitzOrRapid(t: Pick<UnifiedTournament, 'name' | 'time_control'>): boolean {
  if (FAST_NAME.test(t.name)) return true
  const minutes = playerMinutes(t.time_control)
  return minutes !== null && minutes < 60
}

/** Whether the event is in the town asked for (any town when none is), ignoring case. */
export function matchesCity(t: Pick<UnifiedTournament, 'city'>, city: string): boolean {
  return city.trim() === '' || sameTown(t.city, city)
}

/** Whether the event's town is in the region asked for (any region when none is). A town no region lists is in none. */
export function matchesRegion(t: Pick<UnifiedTournament, 'city'>, region: Region | null): boolean {
  return region === null || regionOfTown(t.city) === region
}

/** Whether the event is of the chosen type and, with lcaOnly, hosted by the LCA, or, with partnerOnly, not hosted by it. */
export function matchesType(t: UnifiedTournament, type: TypeFilter, lcaOnly = false, partnerOnly = false): boolean {
  if (lcaOnly && !runByLca(t)) return false
  if (partnerOnly && runByLca(t)) return false
  switch (type) {
    case 'scholastic':
      return isScholasticTournament(t.name, t.sections, t.eligibility)
    case 'open':
      return !isScholasticTournament(t.name, t.sections, t.eligibility)
    case 'blitz-rapid':
      return isBlitzOrRapid(t)
    default:
      return true
  }
}

// ── State, search and the rest ────────────────────────────────────────────────

export function matchesState(state: string | null, filter: StateFilter): boolean {
  if (filter === 'all') return true
  if (filter === 'out-of-state') return state !== 'LA'
  return state === filter
}

/**
 * The search box keeps an event when every word typed starts a word of its
 * name or town, by the site's one search rule (domain/format/searchText.ts):
 * "bayou" finds "Fixture Bayou Blitz", "st martin" finds St. Martinville.
 */
export function searchKeeps(t: UnifiedTournament, q: string): boolean {
  const asked = normalizeSearchText(q)
  if (!asked) return true
  return matchesSearch(normalizeSearchText(`${t.name} ${t.city ?? ''}`), asked)
}

/** US Chess rated: an LCA event that says so, or a partner event rated by US Chess. */
export function isUscfRated(t: UnifiedTournament): boolean {
  if (t.is_lca === 1) return t.is_rated === 1
  return /uscf|us chess/i.test(t.rating_system ?? '')
}

/** Registration is taken on this site: an LCA event with registration open. */
export function registersHere(t: UnifiedTournament): boolean {
  return t.is_lca === 1 && t.registration_status === 'open' && t.status !== 'completed'
}

/**
 * Every filter but the state and the view: what the state menu counts by, so
 * each state's count says how many it would show with the other filters as
 * they are. The When range does not narrow past tournaments, which are their
 * own list.
 */
export function matchesAllButState(t: UnifiedTournament, query: TournamentQuery, nowMs: number = Date.now()): boolean {
  if (query.when !== 'past' && !matchesWhen(t, query.when, nowMs)) return false
  if (!matchesType(t, query.type, query.lcaOnly, query.partnerOnly)) return false
  if (!matchesCity(t, query.city) || !matchesRegion(t, query.region)) return false
  if (query.rated && !isUscfRated(t)) return false
  if (query.here && !registersHere(t)) return false
  return searchKeeps(t, query.q)
}

/** The events the filters keep, in the order given. */
export function filterTournaments(list: UnifiedTournament[], query: TournamentQuery, nowMs: number = Date.now()): UnifiedTournament[] {
  return list.filter((t) => matchesState(t.state, query.state) && matchesAllButState(t, query, nowMs))
}
