// domain/mail/eventFacts.ts
//
// The event a club tournament announcement is about (WS16 part 3, change B,
// decision 96 (7)): its facts as one object, built from a tournament row or a
// partner listing row (clearinghouse), copied into the letter at Start
// (newsletter_issues.event_json, migration 0076) and frozen into the
// campaign by the mark, so nothing is read live during a send.
//
// - v 1, and a fixed key order: kind, id, name, start and end day, venue and
//   city, organizer, whether it registers on this site, its own link, and
//   the club's id and name.
// - Only stable columns. "Registers on this site" is a tournament with no
//   registration_url of its own, never registration_status, which changes
//   when registration closes. An outside link is kept only when it is https.
// - Normalised, so the same event always gives the same text: text trimmed,
//   '' read as none, every date cut to its day (a date with a time keeps its
//   first ten characters), and no end date read as the start date.
// - "Differ" compares only the keys the stored copy holds, so a later
//   version that adds a key holds no older letter.
// - Since change C, isEventFacts is the strict check of a stored copy that
//   lookOf and the layout share, so a campaign is drawn only from facts
//   this deployment can draw.
// - Since change D, eventFault and mayAnnounce are the one judgement of an
//   event's own row that a Start and the list of events to announce share.
// The live row is read by functions/utils/mail/eventFacts.ts. Pure, so the
// site, the server and the worker can all read it.
// test/unit/mail-event-facts.test.ts holds it.

import { mayList, type ApprovalEvent } from '../events/approval'
import { zonedParts } from '../format/date'

/** The two kinds of event an announcement is about: a tournament on this site, or a partner listing. */
export const EVENT_KINDS = ['tournament', 'listing'] as const
export type EventKind = (typeof EVENT_KINDS)[number]

/** The version of the facts' shape this deployment writes. */
export const FACTS_VERSION = 1

/** An event's facts, as a letter keeps them. */
export interface EventFacts {
  v: typeof FACTS_VERSION
  kind: EventKind
  id: string
  name: string
  /** The first day, "YYYY-MM-DD". */
  startDate: string
  /** The last day, "YYYY-MM-DD": the first day when the event has no end date. */
  endDate: string
  venue: string | null
  /** The city as the event gives it: a tournament's location, or a listing's city and state. */
  city: string | null
  organizer: string | null
  /** A tournament with no registration_url of its own registers on this site; a partner listing never does. */
  registersHere: boolean
  /** The event's own registration_url, or the listing's link, when it is https; else none. */
  link: string | null
  clubId: string | null
  clubName: string | null
}

/** The columns of a tournament the facts read, with its club's name joined. */
export interface TournamentFactsRow {
  id: string
  name: string
  location: string | null
  venue: string | null
  date: string
  end_date: string | null
  organizer: string | null
  registration_url: string | null
  club_id: string | null
  club_name: string | null
}

/** The columns of a partner listing the facts read. */
export interface ListingFactsRow {
  id: string
  name: string
  start_date: string
  end_date: string | null
  organizer: string | null
  city: string | null
  state: string | null
  venue: string | null
  link: string | null
}

/** Text trimmed, and '' or none read as none. */
function text(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

/** A date cut to its day: the first ten characters of the trimmed text, or none. */
function day(value: string | null | undefined): string | null {
  const t = text(value)
  return t === null ? null : t.slice(0, 10)
}

/** A link kept only when it is https and has a host; else none. */
function httpsOnly(value: string | null | undefined): string | null {
  const t = text(value)
  if (t === null) return null
  try {
    const url = new URL(t)
    return url.protocol === 'https:' && url.hostname !== '' ? t : null
  } catch {
    return null
  }
}

function factsOf(parts: Omit<EventFacts, 'v' | 'startDate' | 'endDate'> & { start: string | null; end: string | null }): EventFacts {
  const startDate = parts.start ?? ''
  return {
    v: FACTS_VERSION,
    kind: parts.kind,
    id: parts.id,
    name: parts.name,
    startDate,
    endDate: parts.end ?? startDate,
    venue: parts.venue,
    city: parts.city,
    organizer: parts.organizer,
    registersHere: parts.registersHere,
    link: parts.link,
    clubId: parts.clubId,
    clubName: parts.clubName,
  }
}

/** A tournament's facts: its own club, and registering here when it has no registration_url of its own. */
export function tournamentFacts(row: TournamentFactsRow): EventFacts {
  const clubId = text(row.club_id)
  return factsOf({
    kind: 'tournament',
    id: row.id,
    name: text(row.name) ?? '',
    start: day(row.date),
    end: day(row.end_date),
    venue: text(row.venue),
    city: text(row.location),
    organizer: text(row.organizer),
    registersHere: text(row.registration_url) === null,
    link: httpsOnly(row.registration_url),
    clubId,
    clubName: clubId === null ? null : text(row.club_name),
  })
}

/** A partner listing's facts, with the club chosen at Start (none before one is chosen). */
export function listingFacts(row: ListingFactsRow, club: { id: string; name: string } | null): EventFacts {
  const place = [text(row.city), text(row.state)].filter((part): part is string => part !== null).join(', ')
  return factsOf({
    kind: 'listing',
    id: row.id,
    name: text(row.name) ?? '',
    start: day(row.start_date),
    end: day(row.end_date),
    venue: text(row.venue),
    city: place === '' ? null : place,
    organizer: text(row.organizer),
    registersHere: false,
    link: httpsOnly(row.link),
    clubId: club ? text(club.id) : null,
    clubName: club ? text(club.name) : null,
  })
}

/** The keys of the facts, in their own order. */
const FACTS_KEYS = ['v', 'kind', 'id', 'name', 'startDate', 'endDate', 'venue', 'city', 'organizer', 'registersHere', 'link', 'clubId', 'clubName'] as const

const isText = (value: unknown): value is string => typeof value === 'string'
const isTextOrNone = (value: unknown): value is string | null => value === null || typeof value === 'string'

/** A real calendar day written "YYYY-MM-DD", read with no time zone. */
function isDay(value: unknown): value is string {
  return isText(value) && /^\d{4}-\d{2}-\d{2}$/.test(value) && zonedParts(value) !== null
}

/** A link that parses as https with a host: the one https check the facts and the layout share. */
export function isHttpsLink(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname !== ''
  } catch {
    return false
  }
}

/**
 * Whether a value is facts this deployment can draw (change C), as a campaign's `event` or a letter's stored copy holds
 * them: the version this deployment writes; every key present with its type; a known kind; an id and a name; real
 * first and last days, the last not before the first; a listing never registering here; registering here only with
 * no link of its own; a link that is https. The layout and lookOf ask the same check, so a campaign that passes it is
 * one the layout can draw.
 */
export function isEventFacts(value: unknown): value is EventFacts {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const f = value as Record<string, unknown>
  if (!FACTS_KEYS.every((key) => Object.prototype.hasOwnProperty.call(f, key))) return false
  if (f.v !== FACTS_VERSION || !EVENT_KINDS.some((kind) => kind === f.kind)) return false
  if (!isText(f.id) || f.id === '' || !isText(f.name) || f.name === '') return false
  if (!isDay(f.startDate) || !isDay(f.endDate) || f.endDate < f.startDate) return false
  if (![f.venue, f.city, f.organizer, f.link, f.clubId, f.clubName].every(isTextOrNone)) return false
  if (typeof f.registersHere !== 'boolean') return false
  if (f.registersHere && (f.kind === 'listing' || f.link !== null)) return false
  return f.link === null || isHttpsLink(f.link as string)
}

/** The facts as event_json keeps them: their JSON, in their own key order. */
export function factsJson(facts: EventFacts): string {
  return JSON.stringify(facts)
}

/** A stored copy as an object, or null when it does not parse as one. */
export function storedFacts(json: string | null | undefined): Record<string, unknown> | null {
  if (typeof json !== 'string') return null
  try {
    const parsed = JSON.parse(json) as unknown
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/**
 * Whether the live facts differ from the stored copy, on the keys the copy holds other than the version `v`, so a later
 * shape holds no letter started under an earlier one; a copy that does not parse differs.
 */
export function factsDiffer(storedJson: string | null | undefined, live: EventFacts): boolean {
  const stored = storedFacts(storedJson)
  if (stored === null) return true
  const now = live as unknown as Record<string, unknown>
  return Object.keys(stored).some((key) => key !== 'v' && JSON.stringify(stored[key]) !== JSON.stringify(now[key] ?? null))
}

const pad = (n: number) => String(n).padStart(2, '0')

/** The Central day, "YYYY-MM-DD", an instant falls on: computed here and bound, never SQLite's date('now'), which is UTC. */
export function centralDate(ms: number): string {
  const parts = zonedParts(ms)
  if (!parts) return ''
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`
}

/** Whether an event whose last day is `lastDay` is already over on the Central day `onDay`. */
export function isPast(lastDay: string, onDay: string): boolean {
  return lastDay < onDay
}

/**
 * Why an event cannot be announced: its row is gone (a partner listing re-dated by the sync reads as gone, since its id
 * is made from its name and start date); it is hidden on the site (is_visible 0, the only way an event is withdrawn
 * short of deleting it: there is no "cancelled" status); it is a club event still waiting for LCA's approval; since
 * change D, it is a partner listing that is one of LCA's own events (is_lca 1), announced from its tournament instead;
 * or it is already over.
 */
export type EventFault = 'gone' | 'hidden' | 'awaitingApproval' | 'lcaOwn' | 'past'

/** How a tournament shows on the site, as its row holds it: visible, and its wait for LCA's approval. */
export interface EventShowing extends ApprovalEvent {
  is_visible: number
}

/** What a partner listing's row says of whose it is: is_lca 1 for one of LCA's own events. */
export interface ListingShowing {
  is_lca: number | null
}

/**
 * The one judgement of an event's own row (change D), that every reader of a live event makes (liveEvent, in
 * functions/utils/mail/eventFacts.ts, for Start, a fresh copy of the details and the lasting causes; and the list of
 * events to announce), so they agree: for a tournament, still waiting for LCA's approval, then hidden; for a partner
 * listing, one of LCA's own events; for either kind, already over on the Central day `onDay`. Null when none of these
 * holds. Which rules apply is read from the facts' kind: a tournament's `showing` is its row's EventShowing, a listing's
 * its ListingShowing. The facts are those
 * tournamentFacts or listingFacts built, so their days are normalised.
 */
export function eventFault(facts: EventFacts, showing: EventShowing | ListingShowing, onDay: string): Exclude<EventFault, 'gone'> | null {
  // The kind of the facts says which rules apply, never the shape of the row a query read.
  if (facts.kind === 'listing') {
    if ((showing as ListingShowing).is_lca === 1) return 'lcaOwn'
  } else {
    const row = showing as EventShowing
    if (!mayList(row)) return 'awaitingApproval'
    if (row.is_visible !== 1) return 'hidden'
  }
  return isPast(facts.endDate, onDay) ? 'past' : null
}

/** Whether an event may be announced on `onDay` as its row stands: no fault (eventFault), and facts the look can draw. */
export function mayAnnounce(facts: EventFacts, showing: EventShowing | ListingShowing, onDay: string): boolean {
  return eventFault(facts, showing, onDay) === null && isEventFacts(facts)
}

/** A Start's refusal of an event that cannot be announced, and of a fresh copy of its details asked for on the PUT. */
export function startFaultWords(kind: EventKind, fault: EventFault): string {
  switch (fault) {
    case 'gone':
      return kind === 'listing'
        ? 'This listing is no longer on the calendar. If its dates changed, start a new announcement from the listing as it is now. Nothing was saved.'
        : 'This event no longer exists. Nothing was saved.'
    case 'hidden':
      return 'This event is hidden on the site. Nothing was saved.'
    case 'awaitingApproval':
      return "This event is still waiting for LCA's approval. Nothing was saved."
    case 'lcaOwn':
      return LCA_LISTING_WORDS
    case 'past':
      return 'This event is already over. Nothing was saved.'
  }
}

/** The 400 for an event or a club named on a newsletter. */
export const NEWSLETTER_NO_EVENT_WORDS = 'A newsletter is not about one event, so it takes no event or club. Nothing was saved.'
/** The 400 for an announcement started with no event. */
export const NO_EVENT_CHOSEN_WORDS = 'Choose the event this announcement is for. Nothing was saved.'
/** The 400 for a partner listing started with no club. */
export const LISTING_NEEDS_CLUB_WORDS = 'Choose the club this announcement is for. Nothing was saved.'
/** The 409 for a partner listing that is one of LCA's own events (change D), which the list of events leaves out. */
export const LCA_LISTING_WORDS = "This listing is one of LCA's own events. Start it from the tournament instead. Nothing was saved."
/** The 400 for a club that does not exist. */
export const CLUB_NOT_FOUND_WORDS = 'That club was not found. Nothing was saved.'
/** The 400 for a club event started with another club. */
export const CLUB_MISMATCH_WORDS = "This event is another club's. Start it with the event's own club. Nothing was saved."
/** The 400 for one of LCA's own events started with a club. */
export const LCA_EVENT_NO_CLUB_WORDS = "This is one of LCA's own events, so it takes no club. Nothing was saved."
/** The 409 for an event that already had two announcements (decision 96 (7)). */
export const EVENT_FULL_WORDS = 'This event has already had two announcements, the most it may have. Nothing was saved.'
/** The 409 for a fresh copy of the details asked for on a letter with no event. */
export const NO_EVENT_ON_LETTER_WORDS = 'This letter is not tied to an event. Start a new announcement and choose its event. Nothing was saved.'
/** The 409 for a fresh copy of the details asked for on a partner listing's letter whose club was deleted. */
export const LETTER_CLUB_GONE_WORDS = "This letter's club no longer exists. Start a new announcement from the listing. Nothing was saved."
/**
 * The 409 for a Start or a fresh copy of the details whose facts isEventFacts refuses (change C): an event with no name,
 * no real days, or a last day before its first.
 */
export const EVENT_UNUSABLE_WORDS = "This event's details cannot be used: check its name and its dates. Nothing was saved."
/** The 409 for a test of an announcement that carries no event facts (change C). */
export const TEST_NO_EVENT_WORDS = 'Not sent: this announcement has no event yet. Start it from an event.'
/** The 409 for a test of an announcement whose club, named by its facts, no longer exists (change C). */
export const TEST_CLUB_GONE_WORDS = "Not sent: this announcement's club no longer exists. Start a new announcement from the event."
/** The flag the page shows (change E) when the live facts differ from the letter's copy. */
export const FACTS_CHANGED_WORDS = "The event's details have changed since this letter was started."

/** The most announcements an event may have (decision 96 (7)): a letter counts once it is marked for sending. */
export const MAX_ANNOUNCEMENTS = 2
