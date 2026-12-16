// functions/utils/events/homeHero.ts
//
// Which hero the homepage draws, and which events fill the upcoming list,
// chosen by the calendar in Central time from rows the loader has read. First
// match wins, top to bottom:
//
//   event day   an LCA event is being played today
//   last call   an LCA event with online entry (open, full or closed) starts
//               within 14 days, or its early price ends within 7
//   register    the same within 30 days, or early price within 14
//   announced   an LCA event not yet taking entries starts within 60 days
//   nearby      a Louisiana event of any kind within 14 days
//   quiet       Louisiana events are listed, but none close enough for a rung
//   clubs       nothing is listed
//
// The Live, Featured, Results and Week rungs wait for the data they need (WS07's
// round feed, WS05's festivals, final standings, and club meeting days under
// P2.14); a rung whose data is missing is never chosen, so none renders an
// empty frame. Partner rows never take a registration rung, out-of-state
// events never take the hero, and partner rows are dropped when the newest
// sync is more than 3 days old; LCA rows never depend on the sync.
import { REGIONS } from '../../../domain/clubs/regions'
import { centralDayNumber } from '../../../domain/events/homeHero'
import { eventEndMs } from '../../../domain/events/eventMode'
import { formatDate } from '../../../domain/format/date'
import type { HeroEvent, HomeHero, NextLca } from '../../../domain/contracts/home'
import { isAnnounced, isClosedOnline, isFull, isOpen, type RegistrationFacts } from './registrationState'

export const LAST_CALL_DAYS = 14
export const LAST_CALL_EARLY_DAYS = 7
export const REGISTER_DAYS = 30
export const REGISTER_EARLY_DAYS = 14
export const RESULTS_DAYS = 7
export const ANNOUNCED_DAYS = 60
export const NEARBY_DAYS = 14
export const NEXT_LCA_DAYS = 180
export const SYNC_STALE_DAYS = 3
export const UPCOMING_COUNT = 6

/** An event run on this site, as the loader reads it. */
export interface LcaRow extends RegistrationFacts {
  source: 'lca'
  id: string
  name: string
  location: string
  organizer: string | null
  time_control: string | null
  rounds: number
  early_deadline: string | null
  /** Live section names, in order. */
  sections: string[]
  /** The lowest entry price across the sections; null when none is known. */
  priceFrom: number | null
}

/** A partner's event, from the clearinghouse. */
export interface PartnerRow {
  source: 'partner'
  id: string
  name: string
  /** First day, YYYY-MM-DD. */
  date: string
  end_date: string | null
  city: string | null
  state: string | null
  organizer: string | null
  link: string | null
}

export interface HomeEvents {
  lca: LcaRow[]
  partners: PartnerRow[]
  /** The newest synced_at of the partner rows, as SQLite writes it (UTC); null when there are none. */
  partnersSyncedAt: string | null
}

export interface HeroChoice {
  hero: HomeHero
  upcoming: HeroEvent[]
}

type Row = LcaRow | PartnerRow

const DAY_MS = 86_400_000

/** A calendar day (YYYY-MM-DD) as a whole day number, so differences ignore the clock and daylight saving. */
function dayNumber(day: string | null | undefined): number | null {
  const m = day ? /^(\d{4})-(\d{2})-(\d{2})/.exec(day) : null
  return m ? Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / DAY_MS) : null
}

interface Span { start: number; end: number }

function spanOf(r: Row): Span | null {
  const start = dayNumber(r.date)
  if (start === null) return null
  const end = dayNumber(r.end_date)
  return { start, end: end !== null && end >= start ? end : start }
}

/** Whether the newest partner sync is recent enough to show partner rows. */
export function partnersFresh(syncedAt: string | null, nowMs: number): boolean {
  if (!syncedAt) return false
  const ms = Date.parse(`${syncedAt.replace(' ', 'T')}Z`)
  return Number.isFinite(ms) && nowMs - ms <= SYNC_STALE_DAYS * DAY_MS
}

/** Region chips for the doors hero: each name with the slug the clubs page filters by. */
export function regionChips(): Array<{ slug: string; name: string }> {
  return REGIONS.map((name) => ({ name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') }))
}

/** Both dates of an event with their weekdays, from formatDate. */
function datesText(date: string, endDate: string | null): string {
  return endDate && endDate > date ? `${formatDate(date)} – ${formatDate(endDate)}` : formatDate(date)
}

/** A row as the hero and the lists draw it. */
export function heroEvent(r: Row): HeroEvent {
  const base = {
    id: r.id,
    name: r.name,
    date: r.date,
    ...(r.end_date && r.end_date > r.date ? { endDate: r.end_date } : {}),
    dates: datesText(r.date, r.end_date),
  }
  if (r.source === 'partner') {
    return {
      ...base,
      href: r.link ?? '/tournaments',
      city: r.city ?? '',
      ...(r.organizer ? { organizer: r.organizer } : {}),
      tag: 'partner',
      ...(r.link ? { external: true } : {}),
    }
  }
  const format = [r.rounds > 0 ? `${r.rounds} rounds` : null, r.time_control].filter(Boolean).join(' · ')
  return {
    ...base,
    href: `/tournaments/${r.id}`,
    city: r.location,
    ...(r.organizer ? { organizer: r.organizer } : {}),
    ...(format ? { format } : {}),
    ...(r.sections.length > 0 ? { sections: r.sections } : {}),
    tag: 'lca',
  }
}

const startsIn = (days: number) => (days === 1 ? 'Starts tomorrow' : `Starts in ${days} days`)

/** Louisiana's coming weekend as day numbers: Saturday and Sunday, or just today on a Sunday. */
function weekendSpan(today: number): Span {
  const dow = (today + 4) % 7 // day 0 was a Thursday; 0 is Sunday
  if (dow === 0) return { start: today, end: today }
  const sat = today + (6 - dow)
  return { start: sat, end: sat + 1 }
}

/**
 * Picks the hero and the upcoming list. `events` are the loader's rows (listed
 * only, by listedWhere); completed and ended events are dropped here too, so
 * the pick never depends on what the query happened to leave in. Ties go to
 * the earliest event, then to the lower id.
 */
export function selectHeroMode(nowMs: number, events: HomeEvents): HeroChoice {
  const today = centralDayNumber(nowMs)
  const partnersOk = partnersFresh(events.partnersSyncedAt, nowMs)

  const live = (rows: Row[]) => rows
    .map((r) => ({ r, span: spanOf(r) }))
    .filter((x): x is { r: Row; span: Span } => x.span !== null && x.span.end >= today)
    .filter((x) => x.r.source !== 'lca' || (eventEndMs({ date: x.r.date, endDate: x.r.end_date }) ?? 0) > nowMs)
    .sort((a, b) => a.span.start - b.span.start || a.r.id.localeCompare(b.r.id))

  const lcaRows = live(events.lca.filter((r) => r.status !== 'completed'))
  // Louisiana's partner rows only, and only while the sync is fresh.
  const partnerRows = live(partnersOk ? events.partners.filter((p) => p.state === 'LA') : [])
  const louisiana = [...lcaRows, ...partnerRows].sort((a, b) => a.span.start - b.span.start || a.r.id.localeCompare(b.r.id))

  const lcaOf = (x: { r: Row }) => x.r as LcaRow
  const state = (r: LcaRow) => (isOpen(r, nowMs) ? 'open' : isFull(r, nowMs) ? 'full' : isClosedOnline(r, nowMs) ? 'closedOnline' : null)
  const earlyWithin = (r: LcaRow, days: number) => {
    const d = dayNumber(r.early_deadline)
    return d !== null && d >= today && d - today <= days
  }
  const entering = (x: { r: Row; span: Span }) => x.r.source === 'lca' && x.span.start > today && state(lcaOf(x)) !== null

  const alsoThisWeekend = (hero: { r: Row; span: Span }): HeroEvent | undefined => {
    const other = louisiana.find((x) => x.r.id !== hero.r.id && x.span.start <= hero.span.end && x.span.end >= hero.span.start)
    return other ? heroEvent(other.r) : undefined
  }

  const registerHero = (mode: 'register' | 'lastCall', x: { r: Row; span: Span }, reason: string): HomeHero => {
    const r = lcaOf(x)
    const days = x.span.start - today
    const also = alsoThisWeekend(x)
    return {
      mode,
      event: heroEvent(r),
      registration: state(r)!,
      ...(r.priceFrom !== null ? { priceFrom: r.priceFrom } : {}),
      registered: r.registered,
      ...(r.max_players !== null && r.max_players > 0 ? { maxPlayers: r.max_players } : {}),
      ...(r.early_deadline && earlyWithin(r, 365) ? { earlyDeadline: formatDate(r.early_deadline) } : {}),
      startsIn: startsIn(days),
      ...(also ? { alsoThisWeekend: also } : {}),
      reason,
    }
  }

  let hero: HomeHero
  let used: string[] = []
  const claim = (...ids: string[]) => { used = ids }

  const playing = lcaRows.find((x) => x.span.start <= today && x.span.end >= today)
  const lastCall = lcaRows.find((x) => entering(x) && (x.span.start - today <= LAST_CALL_DAYS || (state(lcaOf(x)) !== 'closedOnline' && earlyWithin(lcaOf(x), LAST_CALL_EARLY_DAYS))))
  const register = lcaRows.find((x) => entering(x) && (x.span.start - today <= REGISTER_DAYS || (state(lcaOf(x)) !== 'closedOnline' && earlyWithin(lcaOf(x), REGISTER_EARLY_DAYS))))
  const announced = lcaRows.find((x) => x.span.start > today && x.span.start - today <= ANNOUNCED_DAYS && isAnnounced(lcaOf(x), nowMs))
  const nearby = louisiana.filter((x) => x.span.start - today <= NEARBY_DAYS).slice(0, 3)

  if (playing) {
    hero = { mode: 'eventDay', event: heroEvent(playing.r), reason: 'An LCA event is being played today.' }
    claim(playing.r.id)
  } else if (lastCall) {
    hero = registerHero('lastCall', lastCall, 'An LCA event starts within 14 days, or its early price ends within 7.')
    claim(lastCall.r.id)
  } else if (register) {
    hero = registerHero('register', register, 'An LCA event starts within 30 days, or its early price ends within 14.')
    claim(register.r.id)
  } else if (announced) {
    const r = lcaOf(announced)
    const also = alsoThisWeekend(announced)
    hero = {
      mode: 'announced',
      event: heroEvent(r),
      ...(r.registration_opens_at ? { registrationOpensAt: formatDate(r.registration_opens_at) } : {}),
      ...(also ? { alsoThisWeekend: also } : {}),
      reason: 'An LCA event is announced within 60 days and entry has not opened.',
    }
    claim(announced.r.id)
  } else if (nearby.length > 0) {
    const weekend = weekendSpan(today)
    const onWeekend = nearby.some((x) => x.span.start <= weekend.end && x.span.end >= weekend.start)
    hero = {
      mode: 'nearby',
      heading: onWeekend ? 'This weekend in Louisiana' : 'Coming up in Louisiana',
      events: nearby.map((x) => heroEvent(x.r)),
      reason: 'No LCA event is close enough for a registration rung; Louisiana events start within 14 days.',
    }
    claim(...nearby.map((x) => x.r.id))
  } else if (louisiana.length > 0) {
    hero = { mode: 'quiet', regions: regionChips(), reason: 'Louisiana events are listed, but none starts within 14 days.' }
  } else {
    hero = { mode: 'clubs', regions: regionChips(), reason: 'No Louisiana event is listed.' }
  }

  // The Next LCA event line ends every hero that is not about an LCA event.
  if (hero.mode === 'nearby' || hero.mode === 'quiet' || hero.mode === 'clubs') {
    const next = lcaRows.find((x) => x.span.start > today && x.span.start - today <= NEXT_LCA_DAYS && !used.includes(x.r.id))
    if (next) hero = { ...hero, nextLca: nextLcaLine(lcaOf(next), nowMs) }
  }

  const upcoming = louisiana
    .filter((x) => !used.includes(x.r.id) && x.span.start >= today)
    .slice(0, UPCOMING_COUNT)
    .map((x) => heroEvent(x.r))
  return { hero, upcoming }
}

/** The line under a hero that is not about an LCA event: registration open, opening on a day, or details. */
function nextLcaLine(r: LcaRow, nowMs: number): NextLca {
  const event = heroEvent(r)
  if (isOpen(r, nowMs) || isFull(r, nowMs)) return { event, status: 'open' }
  if (isAnnounced(r, nowMs) && r.registration_opens_at) return { event, status: 'opensAt', opensAt: formatDate(r.registration_opens_at) }
  return { event, status: 'details' }
}

/** Whether a hero shows the hall photo: an LCA event in a registration, event-day or announced rung. */
export function heroShowsHallPhoto(hero: HomeHero): boolean {
  return hero.mode === 'eventDay' || hero.mode === 'register' || hero.mode === 'lastCall' || hero.mode === 'announced'
}
