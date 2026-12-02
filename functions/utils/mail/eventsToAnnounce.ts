// functions/utils/mail/eventsToAnnounce.ts
//
// The events LCA's senders may start a club tournament announcement for
// (WS16 part 3, change D, decision 96), as GET .../issue/start?kind=tournament
// lists them: tournaments on this site (LCA's own, a club's and a region's)
// and partner listings that are not LCA's own, soonest first.
//
// - Each is judged by the same pure rule a Start uses (mayAnnounce in
//   domain/mail/eventFacts.ts): its facts built by tournamentFacts or
//   listingFacts, so its days are normalised as a Start's are; a tournament
//   visible and approved, a listing not one of LCA's own; its last day today
//   or later in Central time; facts the look can draw. The SQL's own filters
//   (visible, not LCA's own, the days, trimmed as the facts trim) are only a
//   coarse window. SQL selects a coarse window, the rule filters it in code, and
//   only then is the list cut to EVENTS_MAX, so the list never offers an
//   event a Start would refuse for its own row. Whether the list is busy is
//   the Start's alone to say.
// - At most the next EVENTS_AHEAD_DAYS days, by first day, and EVENTS_MAX
//   rows.
// - Only public columns leave here: kind, id, name, days, city, the club,
//   and how many announcements the event had (letters marked for sending,
//   as markedCount counts them), counted for every row in one grouped
//   statement with the events bound as one JSON value, so no statement
//   binds more than three values.
// The scheduled-jobs worker never imports this file. Nothing here writes.

import {
  MAX_ANNOUNCEMENTS,
  centralDate,
  listingFacts,
  mayAnnounce,
  tournamentFacts,
  type EventFacts,
  type EventKind,
  type EventShowing,
  type ListingFactsRow,
  type ListingShowing,
  type TournamentFactsRow,
} from '../../../domain/mail/eventFacts'
import { TOURNAMENTS_LIST_ID } from '../../../domain/mail/lists'

/** How many days ahead, from today in Central time, an event may start and be listed. */
export const EVENTS_AHEAD_DAYS = 180
/** The most events listed. */
export const EVENTS_MAX = 100
/**
 * The most rows read from each table before the rule is applied: room above EVENTS_MAX for rows the rule drops, the
 * soonest first, so the list's first EVENTS_MAX are the soonest that pass.
 */
const ROWS_READ = 300

/** The 400 for the read asked of the newsletter, or with no kind. */
export const EVENTS_NEWSLETTER_WORDS = 'Only tournament announcements are started from an event.'
/** The note on an event that already had MAX_ANNOUNCEMENTS announcements. */
export const EVENT_FULL_NOTE = 'Already announced twice, the most an event may have.'

/** One event as the read lists it. */
export interface EventToAnnounce {
  kind: EventKind
  id: string
  name: string
  startDate: string
  endDate: string
  city: string | null
  clubId: string | null
  clubName: string | null
  /** Letters for the event marked for sending. */
  announcements: number
  /** False once the event had MAX_ANNOUNCEMENTS. */
  available: boolean
  /** Why it is not available, in words; null while it is. */
  note: string | null
}

/** A day "YYYY-MM-DD" moved by `days`, by the calendar alone. */
function dayAfter(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** A column trimmed of the spaces, tabs and line breaks the facts trim, as SQL reads it. */
const trimmed = (column: string) => `trim(${column}, char(9, 10, 13, 32))`
/** A row's first and last days as SQL reads them, cut to the day: the coarse window the rule then checks. */
const firstDay = (column: string) => `substr(${trimmed(column)}, 1, 10)`
const lastDay = (start: string, end: string) => `substr(${trimmed(`COALESCE(NULLIF(${trimmed(end)}, ''), ${start})`)}, 1, 10)`

/**
 * The events one may announce on the Central day of `nowMs`, soonest first, at most EVENTS_MAX, with their counts.
 * Three statements, whatever the number of events.
 */
export async function eventsToAnnounce(db: D1Database, nowMs: number = Date.now()): Promise<EventToAnnounce[]> {
  const today = centralDate(nowMs)
  const last = dayAfter(today, EVENTS_AHEAD_DAYS)
  const [tournaments, listings] = await Promise.all([
    db
      .prepare(
        `SELECT t.id, t.name, t.location, t.venue, t.date, t.end_date, t.organizer, t.registration_url, t.club_id, c.name AS club_name,
                t.is_visible, t.needs_lca_approval, t.approved_at
           FROM tournaments t LEFT JOIN clubs c ON c.id = t.club_id
          WHERE t.is_visible = 1 AND ${lastDay('t.date', 't.end_date')} >= ?1 AND ${firstDay('t.date')} <= ?2
          ORDER BY ${firstDay('t.date')}, t.id
          LIMIT ?3`,
      )
      .bind(today, last, ROWS_READ)
      .all<TournamentFactsRow & EventShowing>(),
    db
      .prepare(
        `SELECT h.id, h.name, h.start_date, h.end_date, h.organizer, h.city, h.state, h.venue, h.link, h.is_lca
           FROM clearinghouse h
          WHERE COALESCE(h.is_lca, 0) = 0 AND ${lastDay('h.start_date', 'h.end_date')} >= ?1 AND ${firstDay('h.start_date')} <= ?2
          ORDER BY ${firstDay('h.start_date')}, h.id
          LIMIT ?3`,
      )
      .bind(today, last, ROWS_READ)
      .all<ListingFactsRow & ListingShowing>(),
  ])

  const read: Array<{ event: EventFacts; showing: EventShowing | ListingShowing }> = [
    ...tournaments.results.map((row) => ({ event: tournamentFacts(row), showing: row })),
    ...listings.results.map((row) => ({ event: listingFacts(row, null), showing: row })),
  ]
  const facts = read
    .filter(({ event, showing }) => mayAnnounce(event, showing, today) && event.startDate <= last)
    .map(({ event }) => event)
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
    .slice(0, EVENTS_MAX)
  if (facts.length === 0) return []

  const counted = await db
    .prepare(
      `SELECT i.event_kind AS kind, i.event_id AS id, COUNT(*) AS n
         FROM json_each(?2) e
         JOIN newsletter_issues i ON i.event_kind = json_extract(e.value, '$[0]') AND i.event_id = json_extract(e.value, '$[1]')
        WHERE i.list_id = ?1 AND i.campaign_id IS NOT NULL
        GROUP BY i.event_kind, i.event_id`,
    )
    .bind(TOURNAMENTS_LIST_ID, JSON.stringify(facts.map((f) => [f.kind, f.id])))
    .all<{ kind: string; id: string; n: number }>()
  const counts = new Map(counted.results.map((row) => [`${row.kind}\n${row.id}`, row.n]))

  return facts.map((f) => {
    const announcements = counts.get(`${f.kind}\n${f.id}`) ?? 0
    const available = announcements < MAX_ANNOUNCEMENTS
    return {
      kind: f.kind,
      id: f.id,
      name: f.name,
      startDate: f.startDate,
      endDate: f.endDate,
      city: f.city,
      clubId: f.clubId,
      clubName: f.clubName,
      announcements,
      available,
      note: available ? null : EVENT_FULL_NOTE,
    }
  })
}
