// src/areas/events/components/discovery/pageQuery.ts
//
// What the new Tournaments page reads from its address, which is the address the live page reads. The homepage's
// chips, the header's "This weekend" and "Calendar" links and the search box all write their links with
// tournamentFilters.ts (a town, a region, a state, rated, "partner events only", the old When and Type words), and
// those links must open the new page on the same events. So the address is read twice: once by the old reader
// (parseTournamentQuery), for every filter it knows, and once by the new list's reader (parseEventsQuery), for the
// words only the new page has (the tab, the display, the sort, picked dates, the open preview). Where the two meet:
//   - when=past is the Results tab;
//   - the old Type words (scholastic, open, blitz-rapid) are this file's, and the new list's own words (classical,
//     quick, blitz, fide) go on to the new reader;
//   - region=<one of the five regions> is a region by town, as before, never the server's club-region filter;
//     region=louisiana, mississippi, texas and alabama (the new list's own words) are read as the State;
//   - the State is Louisiana unless the address says otherwise, as before.
// Nothing here sends a word the server's reader does not know. Plain functions, tested without a browser.
import type { Region } from '@domain/clubs/regions'
import type { EventRow } from '@domain/contracts'
import {
  eventsQueryString, parseEventsQuery, type EventsQuery, type EventType,
} from '@domain/events/discovery'
import { regionOfTown, regionSlug, sameTown } from '@domain/events/eventRegions'
import { matchesSearch, normalizeSearchText } from '@domain/format/searchText'
import {
  DEFAULT_QUERY, STATE_OPTIONS, matchesState, parseTournamentQuery, type FilterKey, type StateFilter, type TournamentQuery, type TypeFilter,
} from '@/areas/events/tournamentFilters'
import { isScholasticTournament } from '@/areas/events/scholastic'

/** The filters of the old address, which the new page honors as it stands. */
export interface PageFilters {
  state: StateFilter
  city: string
  region: Region | null
  /** The old Type words: all, scholastic, open (anyone, not only schools) or blitz-rapid. */
  type: TypeFilter
  lcaOnly: boolean
  partnerOnly: boolean
  rated: boolean
  here: boolean
}

export interface PageQuery {
  events: EventsQuery
  filters: PageFilters
}

export const DEFAULT_FILTERS: PageFilters = {
  state: DEFAULT_QUERY.state, city: '', region: null, type: 'all', lcaOnly: false, partnerOnly: false, rated: false, here: false,
}

const OLD_TYPES: readonly string[] = ['scholastic', 'open', 'blitz-rapid']
/** The new list's region words that name a state; read as the State when the address gives none. */
const STATE_OF_REGION_WORD: Readonly<Record<string, StateFilter>> = { louisiana: 'LA', mississippi: 'MS', texas: 'TX', alabama: 'AL' }

/** The page's state from its address. A word it does not know is dropped, so a stale link opens the default. */
export function parsePageQuery(params: URLSearchParams): PageQuery {
  const old = parseTournamentQuery(params)
  const rest = new URLSearchParams(params)
  if (params.get('when') === 'past') {
    rest.delete('when')
    rest.set('tab', 'results')
  }
  const rawType = params.get('type')
  if (rawType !== null && OLD_TYPES.includes(rawType)) rest.delete('type')
  // The new list's reader would send a region to the server, which filters by club; a town's region is read here.
  const regionWord = (params.get('region') ?? '').trim().toLowerCase()
  rest.delete('region')
  rest.delete('state')
  const state = params.get('state') === null && STATE_OF_REGION_WORD[regionWord] ? STATE_OF_REGION_WORD[regionWord] : old.state
  const events = parseEventsQuery(rest)
  return {
    events,
    filters: {
      state,
      city: old.city,
      region: old.region,
      type: old.type,
      lcaOnly: old.lcaOnly,
      partnerOnly: old.partnerOnly,
      rated: old.rated,
      here: old.here,
    },
  }
}

/** The address's query for a state, "" for the default page. Words at their defaults are left out. */
export function pageQueryString(query: PageQuery): string {
  const out = new URLSearchParams(eventsQueryString(query.events))
  const f = query.filters
  if (f.state !== DEFAULT_FILTERS.state) out.set('state', f.state)
  if (f.type !== 'all') out.set('type', f.type)
  if (f.lcaOnly) out.set('lca', '1')
  else if (f.partnerOnly) out.set('partner', '1')
  if (f.city.trim() !== '') out.set('city', f.city.trim())
  if (f.region) out.set('region', regionSlug(f.region))
  if (f.rated) out.set('rated', '1')
  if (f.here) out.set('here', '1')
  const text = out.toString()
  return text ? `?${text}` : ''
}

/** The old reader's view of the state, for the words of the filter chips and the buttons that remove them. */
export function asTournamentQuery(query: PageQuery): TournamentQuery {
  const { events, filters: f } = query
  return {
    ...DEFAULT_QUERY,
    view: events.view === 'map' ? 'map' : 'calendar',
    when: events.tab === 'results' ? 'past' : events.when === 'dates' ? 'any' : events.when,
    type: f.type,
    lcaOnly: f.lcaOnly,
    partnerOnly: f.partnerOnly,
    state: f.state,
    q: events.q,
    city: f.city,
    region: f.region,
    rated: f.rated,
    here: f.here,
  }
}

/** The state with one filter taken off, whichever of the two readers holds it. */
export function withoutPageFilter(query: PageQuery, key: FilterKey | 'newType'): PageQuery {
  const { events, filters } = query
  switch (key) {
    case 'state': return { events, filters: { ...filters, state: 'all' } }
    case 'when': return { events: { ...events, tab: 'upcoming', when: 'any', from: null, to: null }, filters }
    case 'type': return { events, filters: { ...filters, type: 'all' } }
    case 'newType': return { events: { ...events, type: null }, filters }
    case 'lcaOnly': return { events, filters: { ...filters, lcaOnly: false } }
    case 'partnerOnly': return { events, filters: { ...filters, partnerOnly: false } }
    case 'city': return { events, filters: { ...filters, city: '' } }
    case 'region': return { events, filters: { ...filters, region: null } }
    case 'rated': return { events, filters: { ...filters, rated: false } }
    case 'here': return { events, filters: { ...filters, here: false } }
    case 'q': return { events: { ...events, q: '' }, filters }
  }
}

/** Every filter off, State included, keeping the tab, the display and the sort: what "Clear all" does. */
export function allPageFiltersOff(query: PageQuery): PageQuery {
  const { events } = query
  return {
    events: { ...events, when: 'any', type: null, from: null, to: null, q: '', event: null },
    filters: { ...DEFAULT_FILTERS, state: 'all' },
  }
}

/** Whether a state is one the new list's server answer already holds (Louisiana and its neighbors). */
export const NEARBY_STATE_CODES: readonly string[] = ['LA', 'MS', 'TX', 'AL']

/** Whether the filters ask for a state the server's answer leaves out: Florida, "Out of State" or "All". */
export function needsOutsideStates(state: StateFilter): boolean {
  return state === 'all' || state === 'out-of-state' || !NEARBY_STATE_CODES.includes(state)
}

const FAST_NAME = /\b(blitz|rapid|bullet|speed chess|quick chess)\b/i

/** The old page's "scholastic": a name that says so, or the list's own type for it (the sections it was found by). */
export function isScholasticRow(row: Pick<EventRow, 'name' | 'type'> & Partial<Pick<EventRow, 'eligibility'>>): boolean {
  return isScholasticTournament(row.name, null, row.eligibility) || row.type === 'scholastic'
}

/** The old page's "Blitz and rapid": a name that says so, or a clock under an hour for the whole game. */
export function isFastRow(row: Pick<EventRow, 'name' | 'type'>): boolean {
  return row.type === 'blitz' || row.type === 'quick' || FAST_NAME.test(row.name)
}

/** Rated by US Chess: an LCA event that says so, or a partner event rated by US Chess. */
export function isRatedRow(row: Pick<EventRow, 'rating_system'>): boolean {
  return /uscf|us chess/i.test(row.rating_system ?? '')
}

/** Registration is taken on this site: an LCA event that has opened registration and is not over. */
export function registersHereRow(row: Pick<EventRow, 'source' | 'status'>): boolean {
  return row.source === 'lca' && (row.status === 'open' || row.status === 'full')
}

/** Whether the row passes every filter the server does not apply: state, town, region, type, rated, here, and the search words. */
export function keepsRow(row: EventRow, filters: PageFilters, q: string): boolean {
  if (!matchesState(row.state, filters.state)) return false
  if (filters.lcaOnly && row.source !== 'lca') return false
  if (filters.partnerOnly && row.source === 'lca') return false
  if (filters.city.trim() !== '' && !sameTown(row.city, filters.city)) return false
  if (filters.region !== null && regionOfTown(row.city) !== filters.region) return false
  if (filters.type === 'scholastic' && !isScholasticRow(row)) return false
  if (filters.type === 'open' && isScholasticRow(row)) return false
  if (filters.type === 'blitz-rapid' && !isFastRow(row)) return false
  if (filters.rated && !isRatedRow(row)) return false
  if (filters.here && !registersHereRow(row)) return false
  const asked = normalizeSearchText(q)
  return !asked || matchesSearch(normalizeSearchText(`${row.name} ${row.city ?? ''}`), asked)
}

/** The state options in words, "Louisiana", for the State dropdown. */
export const STATE_CHOICES = STATE_OPTIONS

/** A new-list type word in plain words, for the chip that names it. */
export const NEW_TYPE_WORDS: Readonly<Record<EventType, string>> = {
  classical: 'Classical', quick: 'Quick', blitz: 'Blitz', scholastic: 'Scholastic', fide: 'FIDE rated',
}
