// functions/utils/live/alertsDb.ts
//
// Every statement the round-ready emails run against the three tables the live mode brief adds beside migration 0094's
// (`notifications`, the outbox; `round_alert_optouts`, a person's switches; `follows`), and the reads of the entries
// and games they are made from. Plain SQL over D1's prepare and bind, so the daily-emails worker can import it, and
// all of it in this one file: the migration that adds the three tables binds to these names and nothing else.
//
// Those tables are not in any migration yet. Until they are, a read or a write here meets "no such table", which
// `guarded` turns into `missing: true`: the callers send nothing, record their run as ok with one plain line, and
// change nothing, so a build live before the migration breaks no endpoint. Any other error is not caught.
//
// What a row holds, as the brief writes it:
//   notifications(id, kind, channel, member_id, email, dedupe_key UNIQUE, payload_json, status queued|sent|failed,
//                 attempts, created_at, sent_at)
//   round_alert_optouts(registration_id, member_id, created_at), primary key (registration_id, member_id)
//   follows(member_id, target_kind player|club|event, target_key, created_at), primary key all three
import { isMissingTableOrColumn } from '../clubs/migrationLag'
import { ROUND_ALERT_KIND, ROUND_ALERT_MAX_ATTEMPTS } from '../../../domain/live/roundAlerts'

/** The one log line when the tables are not there yet; it names no person and no event. */
export const ALERT_TABLES_MISSING_LOG = 'round alerts: the notifications, round_alert_optouts and follows tables are not there yet; nothing is sent'

/** What a guarded call answers when the tables are missing. */
export type Guarded<T> = { missing: true } | { missing: false; value: T }

/** Runs a read or write on the alert tables; a missing table or column answers `missing`, any other error is thrown. */
export async function guarded<T>(fn: () => Promise<T>): Promise<Guarded<T>> {
  try {
    return { missing: false, value: await fn() }
  } catch (err) {
    if (!isMissingTableOrColumn(err)) throw err
    console.warn(ALERT_TABLES_MISSING_LOG)
    return { missing: true }
  }
}

/** One entry the round's emails are made from: the player, the guardian if the profile has one, and the entry. */
export interface EntryRow {
  registrationId: string
  section: string
  playerId: string
  playerName: string
  playerFirstName: string | null
  playerEmail: string
  playerUscfId: string | null
  guardianId: string | null
  guardianEmail: string | null
  byeRounds: string | null
  board: number | null
}

/**
 * The entries of an event that can be paired: not withdrawn, not waitlisted, paid or free (not refunded), with their
 * board in the round when a game names them. `sectionNames` limits it to the sections the publish names; null is all.
 */
export async function readEntries(db: D1Database, tournamentId: string, round: number, sectionNames: readonly string[] | null): Promise<EntryRow[]> {
  const sectionClause = sectionNames && sectionNames.length > 0 ? ` AND r.section IN (${sectionNames.map(() => '?').join(', ')})` : ''
  const { results } = await db
    .prepare(
      `SELECT r.id AS registrationId, r.section AS section, r.bye_rounds AS byeRounds,
              m.id AS playerId, m.full_name AS playerName, m.first_name AS playerFirstName, m.email AS playerEmail,
              m.uscf_id AS playerUscfId, g.id AS guardianId, g.email AS guardianEmail,
              (SELECT gm.board FROM tournament_games gm
                WHERE gm.tournament_id = r.tournament_id AND gm.round = ?
                  AND (gm.white_member_id = r.member_id OR gm.black_member_id = r.member_id) LIMIT 1) AS board
         FROM registrations r
         JOIN members m ON m.id = r.member_id
         LEFT JOIN members g ON g.id = m.guardian_id
        WHERE r.tournament_id = ? AND r.withdrawn_at IS NULL AND r.waitlisted_at IS NULL
          AND r.payment_status <> 'refunded'${sectionClause}
        ORDER BY r.registered_at, r.id`,
    )
    .bind(round, tournamentId, ...(sectionNames ?? []))
    .all<EntryRow>()
  return results ?? []
}

/** The (registration, member) pairs that have switched round emails off, as "registrationId|memberId". */
export async function readOptOuts(db: D1Database, registrationIds: readonly string[]): Promise<Set<string>> {
  const out = new Set<string>()
  for (let i = 0; i < registrationIds.length; i += 90) {
    const chunk = registrationIds.slice(i, i + 90)
    const { results } = await db
      .prepare(`SELECT registration_id AS r, member_id AS m FROM round_alert_optouts WHERE registration_id IN (${chunk.map(() => '?').join(', ')})`)
      .bind(...chunk)
      .all<{ r: string; m: string }>()
    for (const row of results ?? []) out.add(`${row.r}|${row.m}`)
  }
  return out
}

/** A follower of the event, or of a player in it: the follower's member id and address, and what they follow. */
export interface FollowerRow {
  memberId: string
  email: string
  kind: 'player' | 'event'
  key: string
}

/** The people who follow the event, or one of the players (by US Chess id) in it. */
export async function readFollowers(db: D1Database, tournamentId: string, playerKeys: readonly string[]): Promise<FollowerRow[]> {
  const rows: FollowerRow[] = []
  const event = await db
    .prepare(
      `SELECT f.member_id AS memberId, m.email AS email, f.target_kind AS kind, f.target_key AS key
         FROM follows f JOIN members m ON m.id = f.member_id
        WHERE f.target_kind = 'event' AND f.target_key = ?`,
    )
    .bind(tournamentId)
    .all<FollowerRow>()
  rows.push(...(event.results ?? []))
  for (let i = 0; i < playerKeys.length; i += 90) {
    const chunk = playerKeys.slice(i, i + 90)
    const { results } = await db
      .prepare(
        `SELECT f.member_id AS memberId, m.email AS email, f.target_kind AS kind, f.target_key AS key
           FROM follows f JOIN members m ON m.id = f.member_id
          WHERE f.target_kind = 'player' AND f.target_key IN (${chunk.map(() => '?').join(', ')})`,
      )
      .bind(...chunk)
      .all<FollowerRow>()
    rows.push(...(results ?? []))
  }
  return rows
}

/** What an outbox row's payload holds: everything the email is built from, so a send needs no other read. */
export interface RoundAlertPayload {
  tournamentId: string
  tournamentName: string
  round: number
  subject: string
  lines: Array<{ name: string; text: string; reason: 'player' | 'guardian' | 'follower' }>
  /** The members whose switches the email's unsubscribe link turns off. */
  memberIds: string[]
  /** When the round starts, in epoch milliseconds, for the quiet-hours exception; null when no time is set. */
  startsAtMs: number | null
  /** A member-created event's organizer: the line each email carries and where replies go. */
  organizer: { name: string; replyTo: string | null } | null
}

/** Adds one row to the outbox unless its dedupe key is there already; true when this call added it. */
export async function insertNotification(db: D1Database, row: { memberId: string; email: string; dedupeKey: string; payload: RoundAlertPayload }): Promise<boolean> {
  const done = await db
    .prepare(
      `INSERT OR IGNORE INTO notifications (kind, channel, member_id, email, dedupe_key, payload_json)
       VALUES (?, 'email', ?, ?, ?, ?)`,
    )
    .bind(ROUND_ALERT_KIND, row.memberId, row.email, row.dedupeKey, JSON.stringify(row.payload))
    .run()
  return (done.meta?.changes ?? 0) > 0
}

/** One queued row of the outbox. */
export interface QueuedRow {
  id: number
  member_id: string | null
  email: string | null
  dedupe_key: string | null
  payload_json: string
  attempts: number
}

/** The queued round emails still within their tries, oldest first. `keys` limits it to those dedupe keys (the publish's own). */
export async function readQueued(db: D1Database, limit: number, keys: readonly string[] | null = null): Promise<QueuedRow[]> {
  const keyClause = keys ? ` AND dedupe_key IN (${keys.map(() => '?').join(', ') || "''"})` : ''
  const { results } = await db
    .prepare(
      `SELECT id, member_id, email, dedupe_key, payload_json, attempts FROM notifications
        WHERE kind = ? AND channel = 'email' AND status = 'queued' AND attempts < ?${keyClause}
        ORDER BY id LIMIT ?`,
    )
    .bind(ROUND_ALERT_KIND, ROUND_ALERT_MAX_ATTEMPTS, ...(keys ?? []), limit)
    .all<QueuedRow>()
  return results ?? []
}

/** Takes a queued row for one try, counting it; true when this run took it, so two runs never send one row together. */
export async function claimRow(db: D1Database, row: QueuedRow): Promise<boolean> {
  const done = await db
    .prepare("UPDATE notifications SET attempts = attempts + 1 WHERE id = ? AND status = 'queued' AND attempts = ?")
    .bind(row.id, row.attempts)
    .run()
  return (done.meta?.changes ?? 0) > 0
}

/** Marks a row sent. Only called after the send was accepted. */
export async function markSent(db: D1Database, id: number): Promise<void> {
  await db.prepare("UPDATE notifications SET status = 'sent', sent_at = datetime('now') WHERE id = ? AND status = 'queued'").bind(id).run()
}

/** Marks a row failed once its tries are used up; a row with tries left stays queued. */
export async function markFailedIfSpent(db: D1Database, id: number): Promise<void> {
  await db.prepare("UPDATE notifications SET status = 'failed' WHERE id = ? AND status = 'queued' AND attempts >= ?").bind(id, ROUND_ALERT_MAX_ATTEMPTS).run()
}

/** Marks a row failed now: a payload no one can read, or an address that must never be tried again. */
export async function markFailed(db: D1Database, id: number): Promise<void> {
  await db.prepare("UPDATE notifications SET status = 'failed' WHERE id = ? AND status = 'queued'").bind(id).run()
}

/** Fails the queued round emails older than `hours`, which would arrive after their round is over; answers how many. */
export async function expireStale(db: D1Database, hours: number): Promise<number> {
  const done = await db
    .prepare("UPDATE notifications SET status = 'failed' WHERE kind = ? AND status = 'queued' AND created_at < datetime('now', ?)")
    .bind(ROUND_ALERT_KIND, `-${Math.floor(hours)} hours`)
    .run()
  return done.meta?.changes ?? 0
}

/** Rows queued for publishes whose switch went off, or that no run can send, are left alone; this counts what is waiting. */
export async function countWaiting(db: D1Database): Promise<number> {
  const row = await db
    .prepare("SELECT COUNT(*) AS n FROM notifications WHERE kind = ? AND status = 'queued' AND attempts < ?")
    .bind(ROUND_ALERT_KIND, ROUND_ALERT_MAX_ATTEMPTS)
    .first<{ n: number }>()
  return row?.n ?? 0
}

/** The event's facts the emails need. */
export interface EventRow {
  id: string
  name: string
  clubId: string | null
  organizer: string | null
  creatorId: string | null
  creatorRole: string | null
  creatorName: string | null
  creatorEmail: string | null
}

/** The event, with its creator, or null. */
export async function readEvent(db: D1Database, tournamentId: string): Promise<EventRow | null> {
  return db
    .prepare(
      `SELECT t.id AS id, t.name AS name, t.club_id AS clubId, t.organizer AS organizer, t.created_by AS creatorId,
              c.role AS creatorRole, c.full_name AS creatorName, c.email AS creatorEmail
         FROM tournaments t LEFT JOIN members c ON c.id = t.created_by WHERE t.id = ?`,
    )
    .bind(tournamentId)
    .first<EventRow>()
}

/** The time of a round's first game (date and time as typed, Central), from the event's schedules, or null. */
export async function readRoundStart(db: D1Database, tournamentId: string, round: number): Promise<{ date: string; time: string | null } | null> {
  return db
    .prepare(
      `SELECT sr.date AS date, sr.time AS time FROM tournament_schedule_rounds sr
         JOIN tournament_schedules s ON s.id = sr.schedule_id
        WHERE s.tournament_id = ? AND sr.round = ? AND sr.date IS NOT NULL
        ORDER BY s.is_primary DESC, s.position, sr.date, sr.time LIMIT 1`,
    )
    .bind(tournamentId, round)
    .first<{ date: string; time: string | null }>()
}

/** The section names of the ids a publish names (archived rows included). */
export async function readSectionNames(db: D1Database, tournamentId: string, sectionIds: readonly string[]): Promise<string[]> {
  if (sectionIds.length === 0) return []
  const { results } = await db
    .prepare(`SELECT name FROM tournament_sections WHERE tournament_id = ? AND id IN (${sectionIds.map(() => '?').join(', ')})`)
    .bind(tournamentId, ...sectionIds)
    .all<{ name: string }>()
  return (results ?? []).map((r) => r.name)
}

// ── A person's switches and follows (the endpoints) ─────────────────────────────────────────────────────────────

/** One entry a person can switch round emails on or off for. */
export interface SwitchRow {
  registrationId: string
  tournamentId: string
  tournamentName: string
  playerName: string
  forSelf: boolean
  on: boolean
}

/**
 * The entries a viewer gets round emails for, in events that are not over: their own, and their children's (the profiles
 * whose guardian_id is theirs), each with whether its emails are on (no opt-out row for this person).
 */
export async function readSwitches(db: D1Database, memberId: string): Promise<SwitchRow[]> {
  const { results } = await db
    .prepare(
      `SELECT r.id AS registrationId, t.id AS tournamentId, t.name AS tournamentName, m.full_name AS playerName,
              CASE WHEN m.id = ?1 THEN 1 ELSE 0 END AS forSelf,
              CASE WHEN EXISTS (SELECT 1 FROM round_alert_optouts o WHERE o.registration_id = r.id AND o.member_id = ?1) THEN 0 ELSE 1 END AS isOn
         FROM registrations r
         JOIN members m ON m.id = r.member_id
         JOIN tournaments t ON t.id = r.tournament_id
        WHERE r.withdrawn_at IS NULL AND t.status <> 'completed'
          AND ((m.id = ?1 AND m.guardian_id IS NULL) OR m.guardian_id = ?1)
        ORDER BY t.date, t.name, m.full_name`,
    )
    .bind(memberId)
    .all<{ registrationId: string; tournamentId: string; tournamentName: string; playerName: string; forSelf: number; isOn: number }>()
  return (results ?? []).map((r) => ({
    registrationId: r.registrationId,
    tournamentId: r.tournamentId,
    tournamentName: r.tournamentName,
    playerName: r.playerName,
    forSelf: r.forSelf === 1,
    on: r.isOn === 1,
  }))
}

/** Whether the viewer is the one who gets this entry's emails: the player with no guardian, or the guardian. */
export async function mayChangeSwitch(db: D1Database, memberId: string, registrationId: string): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT 1 AS ok FROM registrations r JOIN members m ON m.id = r.member_id
        WHERE r.id = ?1 AND ((m.id = ?2 AND m.guardian_id IS NULL) OR m.guardian_id = ?2)`,
    )
    .bind(registrationId, memberId)
    .first()
  return row !== null
}

/** Switches one entry's emails on or off for one person. Idempotent. */
export async function writeSwitch(db: D1Database, memberId: string, registrationId: string, on: boolean): Promise<void> {
  if (on) await db.prepare('DELETE FROM round_alert_optouts WHERE registration_id = ? AND member_id = ?').bind(registrationId, memberId).run()
  else await db.prepare('INSERT OR IGNORE INTO round_alert_optouts (registration_id, member_id) VALUES (?, ?)').bind(registrationId, memberId).run()
}

/**
 * The unsubscribe link: switches off every entry of the event whose emails these members get, and drops their follows
 * of the event and of its players. Idempotent.
 */
export async function switchOffForEvent(db: D1Database, memberIds: readonly string[], tournamentId: string): Promise<void> {
  for (const memberId of memberIds) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO round_alert_optouts (registration_id, member_id)
         SELECT r.id, ?1 FROM registrations r JOIN members m ON m.id = r.member_id
          WHERE r.tournament_id = ?2 AND ((m.id = ?1 AND m.guardian_id IS NULL) OR m.guardian_id = ?1)`,
      )
      .bind(memberId, tournamentId)
      .run()
    await db
      .prepare(
        `DELETE FROM follows WHERE member_id = ?1 AND (
           (target_kind = 'event' AND target_key = ?2) OR
           (target_kind = 'player' AND target_key IN (SELECT m.uscf_id FROM registrations r JOIN members m ON m.id = r.member_id
                                                        WHERE r.tournament_id = ?2 AND m.uscf_id IS NOT NULL)))`,
      )
      .bind(memberId, tournamentId)
      .run()
  }
}

/** The most follows one person can hold. */
export const MAX_FOLLOWS = 200

export interface FollowRow {
  kind: 'player' | 'club' | 'event'
  key: string
  createdAt: string
}

export async function readFollows(db: D1Database, memberId: string): Promise<FollowRow[]> {
  const { results } = await db
    .prepare('SELECT target_kind AS kind, target_key AS key, created_at AS createdAt FROM follows WHERE member_id = ? ORDER BY created_at, target_kind, target_key')
    .bind(memberId)
    .all<FollowRow>()
  return results ?? []
}

export async function countFollows(db: D1Database, memberId: string): Promise<number> {
  const row = await db.prepare('SELECT COUNT(*) AS n FROM follows WHERE member_id = ?').bind(memberId).first<{ n: number }>()
  return row?.n ?? 0
}

/** Adds a follow unless it is there. */
export async function addFollow(db: D1Database, memberId: string, kind: string, key: string): Promise<void> {
  await db.prepare('INSERT OR IGNORE INTO follows (member_id, target_kind, target_key) VALUES (?, ?, ?)').bind(memberId, kind, key).run()
}

export async function removeFollow(db: D1Database, memberId: string, kind: string, key: string): Promise<void> {
  await db.prepare('DELETE FROM follows WHERE member_id = ? AND target_kind = ? AND target_key = ?').bind(memberId, kind, key).run()
}
