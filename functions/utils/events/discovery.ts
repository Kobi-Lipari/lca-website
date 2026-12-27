// functions/utils/events/discovery.ts
//
// The events list's one read (WS04): the LCA's listed events and the Gulf
// South partners' listings, merged into the shape GET /api/events answers.
// LCA rows come through the one listing condition (listedWhere), so a hidden
// draft and, once WS08 extends the rule, a member-created event never show.
// The rules of what each filter means are in domain/events/discovery.ts.

import type { EventRow } from '../../../domain/contracts'
import {
  eventPrices, eventStatus, eventType, inRegion, centralDay, isDay, safeExternalUrl, touchesRange, whenRange,
  REGION_VALUES, SORT_VALUES, TYPE_VALUES, WHEN_VALUES,
  type EventType, type Sort, type When,
} from '../../../domain/events/discovery'
import { slugFor } from '../../../domain/clubs/slug'
import { hasPublicName, knownPlace } from '../../../domain/events/publicName'
import { getDb } from '../../db/client'
import { MANUAL_EVENTS_ON, mergeExternal, readManualRows, readNotSame, type ExternalRow } from './external'
import { listedWhere } from './listing'
import { registrationStatusAt } from './registrationState'
import { CANCEL_TIME_COLUMN, isCancelled } from '../../../domain/events/cancelled'
import { sectionResponsesFor } from './sectionsRepo'
import { settingOn } from '../siteSettings'

export interface EventsFilter {
  when: When
  from: string | null
  to: string | null
  type: EventType | null
  region: string
  /** One state, "LA", narrowing further than Region does; null for none. */
  state: string | null
  sort: Sort
}

/** Reads the request's query. A value that is not one of the choices is dropped, never an error. */
export function readEventsFilter(params: URLSearchParams): EventsFilter {
  const pick = <T extends string>(values: readonly T[], value: string | null): T | null =>
    value !== null && (values as readonly string[]).includes(value) ? (value as T) : null
  const from = params.get('from')
  const to = params.get('to')
  const region = params.get('region')
  const state = (params.get('state') ?? '').toUpperCase()
  return {
    when: pick(WHEN_VALUES, params.get('when')) ?? 'any',
    from: isDay(from) ? from : null,
    to: isDay(to) ? to : null,
    type: pick(TYPE_VALUES, params.get('type')),
    region: region && REGION_VALUES.includes(region) ? region : 'nearby',
    state: /^[A-Z]{2}$/.test(state) ? state : null,
    sort: pick(SORT_VALUES, params.get('sort')) ?? 'soonest',
  }
}

interface LcaRow {
  id: string
  slug: string | null
  name: string
  location: string
  venue: string | null
  date: string
  end_date: string | null
  time_control: string | null
  status: string
  registration_status: string
  registration_closes_at: string | null
  max_players: number | null
  early_deadline: string | null
  late_after: string | null
  organizer: string | null
  club_name: string | null
  club_region: string | null
  registration_url: string | null
  eligibility: string | null
  is_rated: number
  registered_count: number
  cancelled_at?: string
}

interface PartnerRow {
  id: string
  slug: string | null
  name: string
  start_date: string
  end_date: string | null
  organizer: string | null
  city: string | null
  state: string | null
  venue: string | null
  rating_system: string | null
  eligibility: string | null
  link: string | null
}

/** "Kenner, LA" is the city "Kenner" in Louisiana; a place with no state keeps its whole text. */
export function splitLocation(location: string): { city: string | null; state: string | null } {
  const m = /^(.*?),\s*([A-Za-z]{2})\.?$/.exec(location.trim())
  if (m) return { city: m[1].trim() || null, state: m[2].toUpperCase() }
  return { city: location.trim() || null, state: 'LA' }
}

/**
 * The key of a club's region. Only an LCA event run by a club has one: the
 * place file that would give a partner listing's city its region is reached
 * from one endpoint alone (test/unit/la-places-reach.test.ts), so a listing
 * from the clearinghouse has none and a Louisiana region choice does not list it.
 */
function regionKey(region: string | null): string | null {
  return region ? slugFor(region) : null
}

/** The merged, filtered and sorted list as of `nowMs`. */
export async function loadEvents(db: D1Database, filter: EventsFilter, nowMs: number = Date.now()): Promise<{ events: EventRow[]; today: string }> {
  const today = centralDay(nowMs)
  const range = whenRange(filter.when, today, { from: filter.from, to: filter.to })
  // `from` and `to` given with any other choice narrow it further.
  if (filter.when !== 'dates') {
    if (filter.from && (!range.from || filter.from > range.from)) range.from = filter.from
    if (filter.to && (!range.to || filter.to < range.to)) range.to = filter.to
  }

  const lca = await db.prepare(`
    SELECT t.id, t.slug, t.name, t.location, t.venue, t.date, t.end_date, t.time_control, t.status,
           t.registration_status, t.registration_closes_at, t.max_players, t.early_deadline, t.late_after, t.organizer,
           t.registration_url, t.eligibility, t.is_rated, c.name AS club_name, c.region AS club_region,
           ${CANCEL_TIME_COLUMN},
           (SELECT COUNT(*) FROM registrations r
             WHERE r.tournament_id = t.id AND r.withdrawn_at IS NULL AND r.waitlisted_at IS NULL) AS registered_count
    FROM tournaments t
    LEFT JOIN clubs c ON t.club_id = c.id
    WHERE ${listedWhere('t')}
  `).all<LcaRow>()
  // A listing that is itself an LCA event (its link is on louisianachess.org) is the LCA row, not a partner's.
  const partners = await db.prepare(`
    SELECT id, slug, name, start_date, end_date, organizer, city, state, venue, rating_system, eligibility, link
    FROM clearinghouse
    WHERE is_lca = 0
  `).all<PartnerRow>()

  // With the manualEvents switch on, the approved events added by hand join the partner listings and each event
  // shows once (domain/events/dedupe.ts, unchanged): the feed's record beats a manual one. With it off, nothing is read.
  const partnerRows: PartnerRow[] = MANUAL_EVENTS_ON && (await settingOn(db, 'repEvents'))
    ? (mergeExternal(
      (partners.results ?? []) as unknown as ExternalRow[],
      await readManualRows(db),
      await readNotSame(db),
    ) as unknown as PartnerRow[])
    : (partners.results ?? [])

  const lcaKept = (lca.results ?? []).filter((t) => touchesRange(t.date, t.end_date, range))
  const sections = await sectionResponsesFor(getDb(db), lcaKept.map((t) => t.id))

  const rows: Array<{ row: EventRow; region: string | null }> = []
  for (const t of lcaKept) {
    // An event with no real name is held back from the public answer; its organizer and the admins see it in their own lists.
    if (!hasPublicName(t.name)) continue
    const { city: rawCity, state } = splitLocation(t.location)
    const city = knownPlace(rawCity)
    const own = sections.get(t.id) ?? []
    const prices = eventPrices({ fees: own.map((s) => s.fees), earlyDeadline: t.early_deadline, lateAfter: t.late_after }, today)
    rows.push({
      region: regionKey(t.club_region),
      row: {
        source: 'lca',
        id: t.id,
        slug: t.slug ?? t.id,
        name: t.name,
        start_date: t.date,
        end_date: t.end_date && t.end_date !== t.date ? t.end_date : null,
        city,
        state,
        venue: knownPlace(t.venue),
        type: eventType({ name: t.name, timeControl: t.time_control, ratingSystem: t.is_rated ? 'US Chess' : null, sectionNames: own.map((s) => s.name), eligibility: t.eligibility }),
        rating_system: t.is_rated ? 'US Chess' : null,
        eligibility: t.eligibility,
        organizer: t.organizer ?? t.club_name ?? 'Louisiana Chess Association',
        status: eventStatus({
          // Closed from the closing time itself, as the entry endpoints are, not from the next morning's job.
          source: 'lca', status: t.status, registrationStatus: registrationStatusAt(t.registration_status, t.registration_closes_at, nowMs),
          registered: t.registered_count, capacity: t.max_players, start: t.date, end: t.end_date,
          cancelled: isCancelled(t.cancelled_at),
        }, today),
        external_url: safeExternalUrl(t.registration_url),
        registered_count: t.registered_count,
        capacity: t.max_players && t.max_players > 0 ? t.max_players : null,
        ...(isCancelled(t.cancelled_at) ? { cancelled_at: t.cancelled_at } : {}),
        ...prices,
      },
    })
  }
  for (const p of partnerRows) {
    if (!touchesRange(p.start_date, p.end_date, range)) continue
    if (!hasPublicName(p.name)) continue
    rows.push({
      region: null,
      row: {
        source: 'partner',
        id: p.id,
        slug: p.slug ?? p.id,
        name: p.name,
        start_date: p.start_date,
        end_date: p.end_date && p.end_date !== p.start_date ? p.end_date : null,
        city: knownPlace(p.city),
        state: p.state,
        venue: knownPlace(p.venue),
        type: eventType({ name: p.name, ratingSystem: p.rating_system, eligibility: p.eligibility }),
        rating_system: p.rating_system,
        eligibility: p.eligibility,
        organizer: p.organizer,
        status: eventStatus({ source: 'partner', status: null, registrationStatus: null, registered: null, capacity: null, start: p.start_date, end: p.end_date }, today),
        external_url: safeExternalUrl(p.link),
      },
    })
  }

  const kept = rows.filter(({ row, region }) =>
    inRegion(filter.region, { state: row.state, louisianaRegion: region })
    && (!filter.state || (row.state ?? '').toUpperCase() === filter.state)
    && (!filter.type || row.type === filter.type))
    .map(({ row }) => row)

  const bySoonest = (a: EventRow, b: EventRow) => a.start_date.localeCompare(b.start_date) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
  // "Closest to me" needs a place the caller has not given yet; until it does, it reads as soonest first.
  kept.sort(filter.sort === 'name' ? (a, b) => a.name.localeCompare(b.name) || bySoonest(a, b) : bySoonest)
  return { events: kept, today }
}
