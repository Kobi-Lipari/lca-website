// functions/utils/mail/eventFacts.ts
//
// The live half of an announcement's event (WS16 part 3, change B,
// decision 96): the event's facts read from its row now, in the shape
// domain/mail/eventFacts.ts builds, or why it cannot be announced; the
// checks a Start makes before it writes a club and an event on the new
// letter; and the lasting causes of an announcement, which send now, the
// schedule and the scheduled-jobs worker each ask, so the three cannot
// drift.
//
// What "cannot be announced" means, as the tables have it: there is no
// "cancelled" status or column. A tournament is withdrawn by deleting its
// row or hidden by is_visible 0 (the public pages then leave it out and
// answer 404), and a club event waiting for LCA's approval
// (needs_lca_approval 1 with no approved_at, mayList) is hidden too, so it
// is named first. A partner listing is a clearinghouse row; the sync
// deletes listings that are gone from its sheet, and a listing's id is made
// from its name and start date, so a re-dated listing reads as gone. "Already
// past" is the event's last day before the Central day given, computed in
// code and bound, never SQLite's date('now'), which is UTC.
//
// Nothing here writes anything.

import {
  CLUB_MISMATCH_WORDS,
  CLUB_NOT_FOUND_WORDS,
  EVENT_FULL_WORDS,
  LCA_EVENT_NO_CLUB_WORDS,
  LETTER_CLUB_GONE_WORDS,
  LISTING_NEEDS_CLUB_WORDS,
  MAX_ANNOUNCEMENTS,
  NEWSLETTER_NO_EVENT_WORDS,
  NO_EVENT_CHOSEN_WORDS,
  EVENT_UNUSABLE_WORDS,
  LCA_LISTING_WORDS,
  centralDate,
  eventFault,
  factsDiffer,
  factsJson,
  isEventFacts,
  listingFacts,
  startFaultWords,
  storedFacts,
  tournamentFacts,
  type EventFacts,
  type EventFault,
  type EventKind,
  type ListingFactsRow,
  type TournamentFactsRow,
} from '../../../domain/mail/eventFacts'
import { TOURNAMENTS_LIST_ID } from '../../../domain/mail/lists'
import type { AnnouncementCause } from '../../../domain/mail/sendLater'

/**
 * The event's facts as its row stands now, and why it cannot be announced; facts null only when the row is gone. Since
 * change D, `lcaOwn` is set for a partner listing that is one of LCA's own events (is_lca 1), which a Start refuses.
 */
export interface LiveEvent {
  facts: EventFacts | null
  fault: EventFault | null
  lcaOwn?: boolean
}

interface TournamentLiveRow extends TournamentFactsRow {
  is_visible: number
  needs_lca_approval: number
  approved_at: string | null
}

interface ListingLiveRow extends ListingFactsRow {
  is_lca: number | null
  chosen_club_id: string | null
  chosen_club_name: string | null
}

/**
 * The event's facts read now, one query: a tournament with its own club, or a partner listing with the club `clubId`
 * names (none when it is gone). The fault, in this order: gone; then eventFault's, shared since change D with the list
 * of events to announce: waiting for LCA's approval; hidden; over on `onDay`.
 */
export async function liveEvent(db: D1Database, kind: EventKind, id: string, clubId: string | null, onDay: string): Promise<LiveEvent> {
  if (kind === 'tournament') {
    const row = await db
      .prepare(
        `SELECT t.id, t.name, t.location, t.venue, t.date, t.end_date, t.organizer, t.registration_url, t.club_id, c.name AS club_name,
                t.is_visible, t.needs_lca_approval, t.approved_at
           FROM tournaments t LEFT JOIN clubs c ON c.id = t.club_id
          WHERE t.id = ?1`,
      )
      .bind(id)
      .first<TournamentLiveRow>()
    if (!row) return { facts: null, fault: 'gone' }
    const facts = tournamentFacts(row)
    return { facts, fault: eventFault(facts, row, onDay) }
  }
  const row = await db
    .prepare(
      `SELECT h.id, h.name, h.start_date, h.end_date, h.organizer, h.city, h.state, h.venue, h.link, h.is_lca,
              k.id AS chosen_club_id, k.name AS chosen_club_name
         FROM clearinghouse h LEFT JOIN clubs k ON k.id = ?2
        WHERE h.id = ?1`,
    )
    .bind(id, clubId)
    .first<ListingLiveRow>()
  if (!row) return { facts: null, fault: 'gone' }
  const club = row.chosen_club_id === null ? null : { id: row.chosen_club_id, name: row.chosen_club_name ?? '' }
  const facts = listingFacts(row, club)
  return { facts, fault: eventFault(facts, null, onDay), lcaOwn: row.is_lca === 1 }
}

/** How many letters for the event were marked for sending: each counts once marked, whether or not every address took it. */
export async function markedCount(db: D1Database, kind: EventKind, id: string): Promise<number> {
  const row = await db
    .prepare(`SELECT COUNT(*) AS n FROM newsletter_issues WHERE list_id = ?1 AND event_kind = ?2 AND event_id = ?3 AND campaign_id IS NOT NULL`)
    .bind(TOURNAMENTS_LIST_ID, kind, id)
    .first<{ n: number }>()
  return row?.n ?? 0
}

/** The four columns a Start writes on an announcement. */
export interface AnnouncementColumns {
  clubId: string | null
  eventKind: EventKind
  eventId: string
  eventJson: string
}

/** A refusal before anything is written: the status and the words. */
export interface AnnouncementRefusal {
  status: 400 | 409
  error: string
}

/** The club and the event a Start's body names. */
export interface AnnouncementAsked {
  event?: { kind: EventKind; id: string }
  clubId?: string
}

/**
 * What a Start writes about the club and the event, or why it is refused, nothing written: the newsletter takes
 * neither (columns null); an announcement needs an event. A club event takes its own club (another is refused), one of
 * LCA's own events takes none, and a partner listing needs a club that exists and, since change D, must not be one of
 * LCA's own events (is_lca 1), which is started from its tournament. Then the event must be announceable
 * today in Central time, and have fewer than MAX_ANNOUNCEMENTS marked letters (decision 96 (7)).
 */
export async function announcementToStart(
  db: D1Database,
  listId: string,
  asked: AnnouncementAsked,
  nowMs: number = Date.now(),
): Promise<{ columns: AnnouncementColumns | null } | { refused: AnnouncementRefusal }> {
  if (listId !== TOURNAMENTS_LIST_ID) {
    if (asked.event !== undefined || asked.clubId !== undefined) return { refused: { status: 400, error: NEWSLETTER_NO_EVENT_WORDS } }
    return { columns: null }
  }
  if (asked.event === undefined) return { refused: { status: 400, error: NO_EVENT_CHOSEN_WORDS } }
  const { kind, id } = asked.event
  if (kind === 'listing') {
    if (asked.clubId === undefined) return { refused: { status: 400, error: LISTING_NEEDS_CLUB_WORDS } }
    const club = await db.prepare('SELECT id FROM clubs WHERE id = ?1').bind(asked.clubId).first<{ id: string }>()
    if (!club) return { refused: { status: 400, error: CLUB_NOT_FOUND_WORDS } }
  }
  const live = await liveEvent(db, kind, id, asked.clubId ?? null, centralDate(nowMs))
  if (live.facts === null) return { refused: { status: 409, error: startFaultWords(kind, 'gone') } }
  // Change D: one of LCA's own events listed among the partners' is announced from its tournament, as the list offers it.
  if (live.lcaOwn === true) return { refused: { status: 400, error: LCA_LISTING_WORDS } }
  if (kind === 'tournament' && asked.clubId !== undefined) {
    if (live.facts.clubId === null) return { refused: { status: 400, error: LCA_EVENT_NO_CLUB_WORDS } }
    if (asked.clubId !== live.facts.clubId) return { refused: { status: 400, error: CLUB_MISMATCH_WORDS } }
  }
  return checkedColumns(db, kind, id, live)
}

/** The columns from live facts that may be announced, or the refusal in a Start's words. */
async function checkedColumns(db: D1Database, kind: EventKind, id: string, live: LiveEvent): Promise<{ columns: AnnouncementColumns } | { refused: AnnouncementRefusal }> {
  if (live.fault !== null || live.facts === null) return { refused: { status: 409, error: startFaultWords(kind, live.fault ?? 'gone') } }
  // Change C: facts the look could not draw are never stored.
  if (!isEventFacts(live.facts)) return { refused: { status: 409, error: EVENT_UNUSABLE_WORDS } }
  if ((await markedCount(db, kind, id)) >= MAX_ANNOUNCEMENTS) return { refused: { status: 409, error: EVENT_FULL_WORDS } }
  return { columns: { clubId: live.facts.clubId, eventKind: kind, eventId: id, eventJson: factsJson(live.facts) } }
}

/** A letter's club and event, as newsletter_issues holds them. */
export interface LetterEventRow {
  club_id: string | null
  event_kind: string | null
  event_id: string | null
  event_json: string | null
}

const isEventKind = (kind: string | null): kind is EventKind => kind === 'tournament' || kind === 'listing'

/**
 * The live facts again for a letter's own event, for the PUT's takeEventFacts, with the same checks as a Start: a club
 * event's club as it is now, a listing's club as the letter holds it. Null when the letter carries no event.
 */
export async function announcementRetaken(db: D1Database, letter: LetterEventRow, nowMs: number = Date.now()): Promise<{ columns: AnnouncementColumns } | { refused: AnnouncementRefusal } | null> {
  if (!isEventKind(letter.event_kind) || letter.event_id === null) return null
  if (letter.event_kind === 'listing' && letter.club_id === null) return { refused: { status: 409, error: LETTER_CLUB_GONE_WORDS } }
  const live = await liveEvent(db, letter.event_kind, letter.event_id, letter.club_id, centralDate(nowMs))
  return checkedColumns(db, letter.event_kind, letter.event_id, live)
}

/** What an announcement's event is now: its lasting cause, if any, and whether its live facts differ from the copy. */
export interface AnnouncementState {
  cause: AnnouncementCause | null
  factsChanged: boolean
}

/**
 * An announcement's lasting cause on the Central day `onDay` (the letter's own time at the schedule and the worker,
 * today at send now), in this order, or null: no stored facts or event; no club, or not the club, the facts name;
 * the event cannot be announced; since change C, a stored copy isEventFacts refuses; its live facts differ from the
 * copy; it already had MAX_ANNOUNCEMENTS marked letters.
 */
export async function announcementState(db: D1Database, letter: LetterEventRow, onDay: string): Promise<AnnouncementState> {
  const stored = storedFacts(letter.event_json)
  if (stored === null || !isEventKind(letter.event_kind) || letter.event_id === null) return { cause: 'noEvent', factsChanged: false }
  const named = typeof stored.clubId === 'string' ? stored.clubId : null
  const live = await liveEvent(db, letter.event_kind, letter.event_id, letter.club_id, onDay)
  const factsChanged = live.facts !== null && factsDiffer(letter.event_json, live.facts)
  if (named !== null && letter.club_id !== named) return { cause: 'noClub', factsChanged }
  if (live.fault === 'gone') return { cause: letter.event_kind === 'listing' ? 'listingGone' : 'eventGone', factsChanged }
  if (live.fault === 'awaitingApproval') return { cause: 'eventAwaitingApproval', factsChanged }
  if (live.fault === 'hidden') return { cause: 'eventHidden', factsChanged }
  if (live.fault === 'past') return { cause: 'eventPast', factsChanged }
  // Change C: a stored copy the look cannot draw holds the letter in its own words, after the event's own faults, so a
  // letter whose event is gone or over is told that first.
  if (!isEventFacts(stored)) return { cause: 'eventUnusable', factsChanged }
  if (factsChanged) return { cause: 'eventChanged', factsChanged }
  if ((await markedCount(db, letter.event_kind, letter.event_id)) >= MAX_ANNOUNCEMENTS) return { cause: 'eventFull', factsChanged }
  return { cause: null, factsChanged }
}

/** A letter's club and event by its id on a list, with its club's name; null for a letter not the list's. */
export async function letterEvent(db: D1Database, listId: string, id: string): Promise<(LetterEventRow & { club_name: string | null }) | null> {
  return db
    .prepare(
      `SELECT i.club_id, k.name AS club_name, i.event_kind, i.event_id, i.event_json
         FROM newsletter_issues i LEFT JOIN clubs k ON k.id = i.club_id
        WHERE i.id = ?1 AND i.list_id = ?2`,
    )
    .bind(id, listId)
    .first<LetterEventRow & { club_name: string | null }>()
}

/** The lasting cause of a letter of a list at `atMs`: none for a list that is not LCA tournament email. */
export async function announcementCauseOf(db: D1Database, listId: string, id: string, atMs: number): Promise<AnnouncementCause | null> {
  if (listId !== TOURNAMENTS_LIST_ID) return null
  const letter = await letterEvent(db, listId, id)
  if (!letter) return null
  return (await announcementState(db, letter, centralDate(atMs))).cause
}
