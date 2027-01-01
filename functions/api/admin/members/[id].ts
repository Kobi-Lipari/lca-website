// functions/api/admin/members/[id].ts
import { removeScansOf } from '../../../utils/scan/remove'
import type { Env, MemberRow } from '../../../types'
import { isResponse, requireAdmin } from '../../../utils/auth'
import { auditId } from '../../../utils/admin/auditId'
import { recordAdminAction } from '../../../utils/admin/audit'
import { changeMemberEmail } from '../../../utils/admin/changeMemberEmail'
import { isMissingTableOrColumn } from '../../../utils/clubs/migrationLag'
import { TOURNAMENTS_LIST_ID } from '../../../../domain/mail/lists'
import { ENTRANT_SENDS_UNREAD_LOG, forgetEntrantSends } from '../../../utils/mail/entrantSends'
import { forgetEmptyContact, leaveSendingList, leaveSendingNewsletter } from '../../../utils/mail/lists'
import { errorResponse, handleOptions, jsonResponse } from '../../../utils/response'
import { deleteSupabaseUser } from '../../../utils/supabase'
import { ONLY_ADMIN_SQL } from '../../../utils/admin/members'
import { dropLostPlayerFollows } from '../../../utils/live/alertsDb'
import { escapeHtml, trySendEmail } from '../../../utils/email'
import { formatEventDate } from '../../../utils/emailLayout'
import { centralToday } from '../../../utils/search'
import {
  MEMBER_DELETE_MAX_CHILDREN,
  MEMBER_DELETE_NAMED,
  MEMBER_DELETE_WORDS as WORDS,
  dollars,
  type MemberDeleteBlockers,
  type MemberDeleteChoices,
  type MemberDeleteCounts,
} from '../../../../domain/membership/memberDelete'

/** The one log line for a newsletter's rows the delete could not read; it names no address and no member. */
export const NEWSLETTER_ROWS_UNREAD_LOG = 'member delete: the newsletter that is sending could not be read; its rows are left as they were'

/** The one log line for the club references of migration 0066 the delete could not clear; it names no member. */
export const CLUB_REFERENCES_UNCLEARED_LOG = 'member delete: the club tables of migration 0066 could not be read; the delete goes on without them'

/** The one log line for the run record of migration 0068 the delete could not clear; it names no member. */
export const RUN_MARKS_UNCLEARED_LOG = 'member delete: the run record of migration 0068 could not be read; the delete goes on without it'

/** The one log line for the club photos of migration 0077 the delete could not clear; it names no member. */
export const PHOTOS_UNCLEARED_LOG = 'member delete: the club photos of migration 0077 could not be read; the delete goes on without them'

/** The one log line for the News columns of migration 0097 the delete could not clear; it names no member. */
export const NEWS_UNCLEARED_LOG = 'member delete: the News columns of migration 0097 could not be read; the delete goes on without them'

/** The one log line for the approval column of migration 0070 the delete could not clear; it names no member. */
export const APPROVALS_UNCLEARED_LOG = 'member delete: the approval column of migration 0070 could not be read; the delete goes on without it'

/** The one log line for a delete or a turn off that failed for a reason other than its guard; it names no member. */
export const MEMBER_DELETE_FAILED_LOG = 'member delete: the batch failed and nothing was changed'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

/** An LCA admin changes a member's sign-in email for them (functions/utils/admin/changeMemberEmail.ts). */
export const onRequestPatch: PagesFunction<Env> = changeMemberEmail

// ── What the delete reads and checks ─────────────────────────────────────────
//
// Every statement below binds the member's id as ?1. The checks and the guard
// also bind the admin's choices as one JSON value (?2), read with json_each,
// so any number of choices fits in D1's 100 bound values, and the fingerprint
// the list was read with (?3).

/** Which of the later migrations' tables and columns this database has, each asked by a read that changes nothing. */
interface Present {
  issues: boolean // 0061: newsletter_issues
  clubs: boolean // 0066: the club pages' names and club_rep_requests
  runs: boolean // 0068: automation_runs.seen_by
  checkMarks: boolean // 0069: club_check_marks
  approvals: boolean // 0070: tournaments.approved_by
  announce: boolean // 0076: announce_requests
  campaignSchedules: boolean // 0090: email_campaign_schedules
  keep: boolean // 0075: admin_audit_log.actor_label, payments.payer_name and payments.checkout_at
}

/**
 * A payment still in progress: an open checkout. Every paid entry writes a pending row when its checkout starts, and
 * one whose checkout was left is never moved on, so only a row with a checkout session begun in the last three days
 * counts: a checkout session lasts at most a day, and Stripe retries a late webhook for up to three. "Pay now" and a
 * place from the waiting list reuse an older row, so the time is checkout_at, which every checkout writes (0075), and
 * created_at for a row with none or before 0075 has run. An older pending row is kept as a record, as completed and
 * failed ones are.
 */
const OPEN_CHECKOUT_WINDOW = "datetime('now', '-3 days')"
const openCheckout = (p: string, keep: boolean) =>
  keep
    // Pay now marks checkout_at before Stripe answers, so a row marked recently counts even before its session is written.
    ? `(${p}.status = 'pending' AND CASE WHEN ${p}.checkout_at IS NOT NULL THEN ${p}.checkout_at > ${OPEN_CHECKOUT_WINDOW} ELSE ${p}.stripe_session_id IS NOT NULL AND ${p}.created_at > ${OPEN_CHECKOUT_WINDOW} END)`
    : `(${p}.status = 'pending' AND ${p}.stripe_session_id IS NOT NULL AND ${p}.created_at > ${OPEN_CHECKOUT_WINDOW})`

/**
 * A payment `p` for entry `id`: the entry's own row, or a card charge recorded on its own for it
 * (functions/utils/payments/settleTournament.ts), whose reference_id is "extra:<entry id>".
 */
const forEntry = (p: string, id: string) => `(${p}.reference_id = ${id} OR ${p}.reference_id = 'extra:' || ${id})`

/**
 * A paid entry of the member's in an event still to come: the delete removes it, and a refund may be owed, so the admin
 * says so in the dialog and the organizers are told of each one paid by card. A free entry is written as paid with a
 * completed payment of nothing, so only an entry with a completed payment of more than nothing counts. `today` is the
 * date in Central time, checked to be a plain date before it is written into the statement.
 */
const paidUpcoming = (r: string, today: string) =>
  `(${r}.member_id = ?1 AND ${r}.payment_status = 'paid' AND EXISTS (SELECT 1 FROM tournaments u WHERE u.id = ${r}.tournament_id AND COALESCE(u.end_date, u.date) >= '${today}')
    AND EXISTS (SELECT 1 FROM payments q WHERE ${forEntry('q', `${r}.id`)} AND q.type = 'tournament' AND q.status = 'completed' AND q.amount > 0))`

/** One kind of row that names the member: where it is, and whether it counts as a name emptied on a record that stays. */
interface Part {
  key: string
  table: string
  where: string
  name?: true
}

/** Every kind of row that names the member, in a fixed order, on the tables this database has. */
function partsOf(present: Present, today: string): Part[] {
  const parts: Part[] = [
    { key: 'games', table: 'tournament_games', where: 'x.white_member_id = ?1 OR x.black_member_id = ?1' },
    { key: 'pending', table: 'payments', where: `x.member_id = ?1 AND ${openCheckout('x', present.keep)}` },
    { key: 'unfinished', table: 'payments', where: `x.member_id = ?1 AND x.status = 'pending' AND NOT ${openCheckout('x', present.keep)}` },
    { key: 'completed', table: 'payments', where: "x.member_id = ?1 AND x.status = 'completed'" },
    { key: 'failed', table: 'payments', where: "x.member_id = ?1 AND x.status = 'failed'" },
    { key: 'events', table: 'tournaments', where: 'x.created_by = ?1' },
    { key: 'children', table: 'members', where: 'x.guardian_id = ?1' },
    { key: 'logLines', table: 'admin_audit_log', where: 'x.actor_id = ?1' },
    { key: 'logLinesAbout', table: 'admin_audit_log', where: 'x.target_member_id = ?1' },
    { key: 'registrations', table: 'registrations', where: 'x.member_id = ?1' },
    { key: 'paidUpcoming', table: 'registrations', where: paidUpcoming('x', today) },
    { key: 'ownTickets', table: 'support_tickets', where: 'x.member_id = ?1' },
    { key: 'repliesKept', table: 'support_messages', where: 'x.sender_id = ?1 AND x.ticket_id NOT IN (SELECT s.id FROM support_tickets s WHERE s.member_id = ?1)' },
    { key: 'ratingHistory', table: 'uscf_rating_history', where: 'x.member_id = ?1' },
    { key: 'scanUsage', table: 'scan_usage', where: 'x.member_id = ?1' },
    { key: 'reminders', table: 'tournament_reminders', where: 'x.member_id = ?1' },
    { key: 'attendeeReminders', table: 'tournament_attendee_reminders', where: 'x.member_id = ?1' },
    { key: 'directing', table: 'tournament_directors', where: 'x.member_id = ?1' },
    { key: 'clubOfficer', table: 'club_officers', where: 'x.member_id = ?1' },
    { key: 'boardSeats', table: 'board_seat_assignments', where: 'x.member_id = ?1' },
    { key: 'campaignRecipients', table: 'email_campaign_recipients', where: 'x.member_id = ?1' },
    { key: 'campaignsMade', table: 'email_campaigns', where: 'x.created_by = ?1', name: true },
    { key: 'postsMade', table: 'lca_posts', where: 'x.created_by = ?1', name: true },
    { key: 'postsChanged', table: 'lca_posts', where: 'x.updated_by = ?1', name: true },
    { key: 'seatsGiven', table: 'board_seat_assignments', where: 'x.appointed_by = ?1', name: true },
    { key: 'notesLogged', table: 'support_messages', where: 'x.logged_by = ?1', name: true },
    { key: 'bannerSaved', table: 'site_announcement', where: 'x.updated_by = ?1', name: true },
    { key: 'bannersSaved', table: 'site_announcements', where: 'x.updated_by = ?1', name: true },
  ]
  if (present.approvals) parts.push({ key: 'eventsApproved', table: 'tournaments', where: 'x.approved_by = ?1', name: true })
  if (present.clubs) {
    parts.push(
      { key: 'clubsTold', table: 'clubs', where: 'x.told_by = ?1', name: true },
      { key: 'clubsConfirmed', table: 'clubs', where: 'x.confirmed_by = ?1', name: true },
      { key: 'reportsResolved', table: 'club_reports', where: 'x.resolved_by = ?1', name: true },
      { key: 'requestsDecided', table: 'club_rep_requests', where: 'x.decided_by = ?1', name: true },
      { key: 'repRequests', table: 'club_rep_requests', where: 'x.member_id = ?1' },
    )
  }
  if (present.runs) parts.push({ key: 'runsSeen', table: 'automation_runs', where: 'x.seen_by = ?1', name: true })
  if (present.issues) {
    parts.push(
      { key: 'issuesMade', table: 'newsletter_issues', where: 'x.created_by = ?1', name: true },
      { key: 'issuesChanged', table: 'newsletter_issues', where: 'x.updated_by = ?1', name: true },
      { key: 'issuesScheduled', table: 'newsletter_issues', where: 'x.scheduled_by = ?1', name: true },
    )
  }
  if (present.announce) {
    parts.push(
      { key: 'announceAsked', table: 'announce_requests', where: 'x.requested_by = ?1', name: true },
      { key: 'announceStarted', table: 'announce_requests', where: 'x.started_by = ?1', name: true },
      { key: 'announceClosed', table: 'announce_requests', where: 'x.closed_by = ?1', name: true },
    )
  }
  if (present.checkMarks) parts.push({ key: 'checkMarks', table: 'club_check_marks', where: 'x.member_id = ?1' })
  // One part for both names, so a letter the member both wrote and gave its time counts once.
  if (present.campaignSchedules) {
    parts.push({ key: 'campaignSchedules', table: 'email_campaign_schedules', where: '(x.created_by = ?1 OR x.scheduled_by = ?1)', name: true })
  }
  return parts
}

/**
 * The fingerprint as one SQL expression: the member's role, then for each
 * kind the count of its rows and the largest rowid. The read and the guard
 * use the same text, so a row added, removed or moved between the list and
 * the delete changes it. One json_array, not a chain of ||, since D1 refuses
 * an expression more than 100 deep.
 */
function fingerprintSql(parts: Part[]): string {
  return `json_array(${[
    "IFNULL((SELECT m.role FROM members m WHERE m.id = ?1), '')",
    ...parts.map((p) => `(SELECT COUNT(*) || '.' || IFNULL(MAX(x.rowid), 0) FROM ${p.table} x WHERE ${p.where})`),
  ].join(', ')})`
}

/** The counts of each kind, read back from the fingerprint's text. */
function countsOf(fingerprint: string, parts: Part[]): Record<string, number> {
  let pieces: unknown[] = []
  try {
    pieces = (JSON.parse(fingerprint) as unknown[]).slice(1)
  } catch {
    pieces = []
  }
  const counts: Record<string, number> = {}
  parts.forEach((p, i) => {
    counts[p.key] = Number(String(pieces[i] ?? '0').split('.')[0]) || 0
  })
  return counts
}

/** The conditions that stop a delete, each a SQL truth value, read once for the words and again by the guard inside the batch. */
function conditions(parts: Part[], present: Present, today: string) {
  return {
    gone: 'NOT EXISTS (SELECT 1 FROM members WHERE id = ?1)',
    changed: `(${fingerprintSql(parts)}) IS NOT ?3`,
    games: 'EXISTS (SELECT 1 FROM tournament_games WHERE white_member_id = ?1 OR black_member_id = ?1)',
    // Decision 111: a member who made an event, or whom the activity log names, is never deleted; their account is
    // turned off instead, so the event and the log keep the person they name.
    events: 'EXISTS (SELECT 1 FROM tournaments WHERE created_by = ?1)',
    history: 'EXISTS (SELECT 1 FROM admin_audit_log WHERE actor_id = ?1 OR target_member_id = ?1)',
    pending: `EXISTS (SELECT 1 FROM payments p WHERE p.member_id = ?1 AND ${openCheckout('p', present.keep)})`,
    // Each paid entry in an event still to come is removed, so the admin says a refund may be owed before it goes.
    refunds: `(EXISTS (SELECT 1 FROM registrations r WHERE ${paidUpcoming('r', today)}) AND IFNULL(json_extract(?2, '$.refundsNoted'), 0) <> 1)`,
    // Every child account has a new guardian: a member who is neither the member nor the child, and who may be a
    // guardian, as the family pages allow: not a child's profile and not a walk-in.
    guardian: `EXISTS (SELECT 1 FROM members c WHERE c.guardian_id = ?1 AND NOT EXISTS (SELECT 1 FROM json_each(?2, '$.children') j JOIN members g ON g.id = json_extract(j.value, '$.guardian') WHERE json_extract(j.value, '$.id') = c.id AND g.id <> ?1 AND g.id <> c.id AND g.guardian_id IS NULL AND g.role <> 'guest'))`,
  }
}
type Conditions = ReturnType<typeof conditions>
type Flags = Record<keyof Conditions, number>

/** What a guard raises: json_extract with a malformed path, as draftGuard does, with a path of its own. */
const GUARD_PATH = '$member delete changed'
const GUARD_ERROR = `bad JSON path: '${GUARD_PATH}`

/**
 * The first statement of a batch. It reads from no table, so it runs once
 * even when the member is already gone, and it fails the batch, so nothing
 * changes, when any of the conditions holds as the batch runs.
 */
function guard(db: D1Database, conds: string[], memberId: string, choices: string, fingerprint: string): D1PreparedStatement {
  return db.prepare(
    `SELECT json_extract('{}', CASE WHEN ${conds.map((c) => `(${c})`).join(' OR ')} THEN '${GUARD_PATH}' ELSE '$' END)`,
  ).bind(memberId, choices, fingerprint)
}

/** True when a batch failed because its guard raised. The error's causes are read too. */
function isGuard(err: unknown): boolean {
  return said(err).includes(GUARD_ERROR)
}
function said(err: unknown): string {
  const out: string[] = []
  for (let e: unknown = err, depth = 0; e != null && depth < 5; depth++) {
    out.push(typeof e === 'object' && typeof (e as { message?: unknown }).message === 'string' ? (e as { message: string }).message : String(e))
    e = typeof e === 'object' ? (e as { cause?: unknown }).cause : undefined
  }
  return out.join(' ')
}

/** The list the dialog draws, and the fingerprint it is read with. */
async function readBlockers(db: D1Database, member: MemberRow, parts: Part[], today: string): Promise<{ blockers: MemberDeleteBlockers; fingerprint: string; counts: Record<string, number> }> {
  const id = member.id
  const fingerprint = (await db.prepare(`SELECT ${fingerprintSql(parts)} AS f`).bind(id).first<{ f: string }>())?.f ?? ''
  const c = countsOf(fingerprint, parts)
  const all = async <T>(sql: string, ...binds: unknown[]) => (await db.prepare(sql).bind(...binds).all<T>()).results ?? []
  const n = MEMBER_DELETE_NAMED

  const games = c.games
    ? await all<{ id: string; name: string; date: string; games: number }>(
      `SELECT t.id, t.name, t.date, COUNT(*) AS games FROM tournament_games g JOIN tournaments t ON t.id = g.tournament_id
        WHERE g.white_member_id = ?1 OR g.black_member_id = ?1 GROUP BY t.id ORDER BY t.date DESC, t.id LIMIT ${n}`, id)
    : []
  const events = c.events
    ? await all<{ id: string; name: string; date: string }>(
      `SELECT x.id, x.name, x.date FROM tournaments x WHERE x.created_by = ?1 ORDER BY x.date DESC, x.id LIMIT ${n}`, id)
    : []
  const children = c.children
    ? await all<{ id: string; full_name: string }>(`SELECT id, full_name FROM members WHERE guardian_id = ?1 ORDER BY full_name, id LIMIT ${MEMBER_DELETE_MAX_CHILDREN}`, id)
    : []
  // Every line that names the member, as the one who acted or the one acted on.
  const logCount = c.logLines || c.logLinesAbout
    ? (await db.prepare('SELECT COUNT(*) AS n FROM admin_audit_log WHERE actor_id = ?1 OR target_member_id = ?1').bind(id).first<{ n: number }>())?.n ?? 0
    : 0
  const logLines = logCount
    ? await all<{ id: string; action: string; created_at: string; target_label: string | null }>(
      `SELECT id, action, created_at, target_label FROM admin_audit_log WHERE actor_id = ?1 OR target_member_id = ?1 ORDER BY created_at DESC, id DESC LIMIT ${n}`, id)
    : []
  const registrations = c.registrations
    ? await all<{ id: string; name: string; date: string }>(
      `SELECT r.id, t.name, t.date FROM registrations r JOIN tournaments t ON t.id = r.tournament_id WHERE r.member_id = ?1 ORDER BY t.date DESC, r.id LIMIT ${n}`, id)
    : []

  const upcoming = c.paidUpcoming
    ? await all<{ id: string; name: string; date: string; amount: number | null }>(
      `SELECT r.id, t.name, t.date, (SELECT SUM(p.amount) FROM payments p WHERE ${forEntry('p', 'r.id')} AND p.type = 'tournament' AND p.status = 'completed' AND p.amount > 0) AS amount
         FROM registrations r JOIN tournaments t ON t.id = r.tournament_id WHERE ${paidUpcoming('r', today)} ORDER BY t.date, r.id LIMIT ${n}`, id)
    : []

  const counts: MemberDeleteCounts = {
    ownTickets: c.ownTickets,
    ratingHistory: c.ratingHistory,
    scanUsage: c.scanUsage,
    reminders: c.reminders + c.attendeeReminders,
    directing: c.directing,
    clubOfficer: c.clubOfficer,
    boardSeats: c.boardSeats,
    campaignRecipients: c.campaignRecipients,
    repRequests: c.repRequests ?? 0,
    checkMarks: c.checkMarks ?? 0,
    repliesKept: c.repliesKept,
    namesCleared: parts.filter((p) => p.name).reduce((sum, p) => sum + (c[p.key] ?? 0), 0),
  }
  const blockers: MemberDeleteBlockers = {
    member: { id, fullName: member.full_name, role: member.role },
    games: { count: c.games, items: games.map((g) => ({ ...g, games: Number(g.games) })) },
    pendingPayments: c.pending,
    events: { count: c.events, items: events },
    children: { count: c.children, items: children.map((k) => ({ id: k.id, fullName: k.full_name })) },
    logLines: { count: Number(logCount), items: logLines.map((l) => ({ id: l.id, action: l.action, date: l.created_at, words: l.target_label })) },
    payments: { completed: c.completed, failed: c.failed, unfinished: c.unfinished },
    registrations: { count: c.registrations, items: registrations },
    paidUpcoming: { count: c.paidUpcoming, items: upcoming.map((u) => ({ ...u, amount: u.amount === null ? null : Number(u.amount) })) },
    counts,
  }
  return { blockers, fingerprint, counts: c }
}

/** The most choices of one kind a request may hold, far past any one member's children. */
const MAX_CHOICES = 2000

/** Reads the request's body: null for none, 'bad' for one that cannot be read, or what it asks. */
type Asked = { turnOff: true; fingerprint: string } | { turnOff: false; fingerprint: string; choices: MemberDeleteChoices }
async function readBody(request: Request): Promise<Asked | null | 'bad'> {
  const text = await request.text().catch(() => '')
  if (!text.trim()) return null
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return 'bad'
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'bad'
  const b = body as Record<string, unknown>
  if (typeof b.fingerprint !== 'string' || b.fingerprint.length > 4000) return 'bad'
  if (b.turnOff !== undefined && typeof b.turnOff !== 'boolean') return 'bad'
  if (b.turnOff === true) return { turnOff: true, fingerprint: b.fingerprint }
  const raw = (b.choices ?? {}) as Record<string, unknown>
  if (typeof raw !== 'object' || Array.isArray(raw)) return 'bad'
  const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 200
  const choices: MemberDeleteChoices = {}
  if (raw.children !== undefined) {
    if (!Array.isArray(raw.children) || raw.children.length > MAX_CHOICES) return 'bad'
    choices.children = []
    for (const k of raw.children as Array<Record<string, unknown>>) {
      if (!k || !isText(k.id) || !isText(k.guardian)) return 'bad'
      choices.children.push({ id: k.id, guardian: k.guardian })
    }
    if (new Set(choices.children.map((k) => k.id)).size !== choices.children.length) return 'bad'
  }
  if (raw.refundsNoted !== undefined) {
    if (typeof raw.refundsNoted !== 'boolean') return 'bad'
    if (raw.refundsNoted) choices.refundsNoted = true
  }
  return { turnOff: false, fingerprint: b.fingerprint, choices }
}

/** A 409 with the words and, while the member is still there, the list read again. */
async function refusal(db: D1Database, memberId: string, parts: Part[], today: string, error: string): Promise<Response> {
  const member = await db.prepare('SELECT * FROM members WHERE id = ?').bind(memberId).first<MemberRow>()
  if (!member) return jsonResponse({ error: WORDS.gone }, 409)
  const { blockers, fingerprint } = await readBlockers(db, member, parts, today)
  return jsonResponse({ error, blockers, fingerprint }, 409)
}

/** The words for the first condition that holds, in the order a person meets them. */
function wordsFor(flags: Flags): string | null {
  if (flags.gone) return WORDS.gone
  if (flags.changed) return WORDS.changed
  if (flags.games) return WORDS.games
  if (flags.events) return WORDS.events
  if (flags.history) return WORDS.history
  if (flags.pending) return WORDS.pending
  if (flags.refunds) return WORDS.refunds
  if (flags.guardian) return WORDS.guardian
  return null
}

async function readFlags(db: D1Database, conds: Conditions, memberId: string, choices: string, fingerprint: string): Promise<Flags> {
  const keys = Object.keys(conds) as Array<keyof Conditions>
  const row = await db.prepare(`SELECT ${keys.map((k) => `(${conds[k]}) AS ${k}`).join(', ')}`).bind(memberId, choices, fingerprint).first<Flags>()
  return Object.fromEntries(keys.map((k) => [k, Number(row?.[k] ?? 0)])) as Flags
}

/** After a batch failed: the guard's words, or the words for any other failure. Nothing was changed either way. */
async function failedBatch(err: unknown, db: D1Database, conds: Conditions, memberId: string, choices: string, fingerprint: string, parts: Part[], today: string): Promise<Response> {
  if (isGuard(err)) {
    const words = wordsFor(await readFlags(db, conds, memberId, choices, fingerprint)) ?? WORDS.changed
    if (words === WORDS.gone) return jsonResponse({ error: words }, 409)
    return refusal(db, memberId, parts, today, words)
  }
  console.warn(MEMBER_DELETE_FAILED_LOG)
  if (isMissingTableOrColumn(err)) return errorResponse(WORDS.notReady, 409)
  if (/FOREIGN KEY constraint failed/i.test(said(err))) return errorResponse(WORDS.otherRecord, 409)
  return errorResponse(WORDS.failed, 409)
}

/** One note to the organizers for each entry paid by card that went with the member, as a player's withdrawal sends. */
async function noteRefunds(env: Env, fullName: string, entries: Array<{ name: string; date: string; end_date: string | null; card: number | null }>): Promise<void> {
  if (!env.CONTACT_EMAIL) return
  for (const entry of entries) {
    if (entry.card === null) continue
    const player = `${fullName} (${entry.name})`
    const when = formatEventDate(entry.date, entry.end_date)
    const paid = dollars(entry.card)
    await trySendEmail(env, {
      to: env.CONTACT_EMAIL,
      subject: `Member deleted: ${player}, paid ${paid}`,
      html: `<p>An LCA admin deleted the account of ${escapeHtml(fullName)}, and with it their entry in ${escapeHtml(entry.name)} on ${escapeHtml(when)}, paid ${paid} by card.</p><p>Decide on a refund in the Stripe dashboard. The payment stays on the site as a record with their name.</p>`,
      text: `An LCA admin deleted the account of ${fullName}, and with it their entry in ${entry.name} on ${when}, paid ${paid} by card. Decide on a refund in Stripe; the payment stays on the site as a record with their name.`,
    })
  }
}

/**
 * A second activity line when the sign-in could not be removed, so it can be found and removed by hand later: the
 * member's name and id, which is the sign-in's own id, and the step it followed. A turned off member is still there and
 * is named as the target; a deleted one only by name. Never an email address. Written by recordAdminAction, which
 * never throws.
 */
async function signInLeft(db: D1Database, actor: MemberRow, member: MemberRow, after: 'delete' | 'turn_off'): Promise<void> {
  await recordAdminAction(db, actor, {
    action: 'member_signin_left',
    targetMemberId: after === 'turn_off' ? member.id : null,
    targetLabel: member.full_name,
    detail: { member_id: member.id, after },
  })
}

/** The sign-in account goes last. A child's profile and a guest have none, so there is nothing to remove. */
async function removeSignIn(env: Env, member: MemberRow): Promise<boolean> {
  if (member.id.startsWith('child-') || member.role === 'guest') return true
  return deleteSupabaseUser(env, member.id)
}

/**
 * Deletes a member (LCA admins with a second factor only), in one
 * all-or-nothing batch, or answers 409 with what stands in the way and
 * changes nothing (decisions 95 and 111).
 *
 * A DELETE with no body deletes a member when nothing needs a choice: no
 * games, no event they made, no activity log line that names them, no
 * payment in progress and no child account. Otherwise it answers 409 with
 * the list (MemberDeleteBlockers) and a fingerprint. The page sends DELETE
 * again with { choices, fingerprint }, or with { turnOff: true, fingerprint }
 * for a member who has played, made an event or is in the activity log,
 * none of whom is ever deleted (decision 111). The
 * batch's first statement, the guard, checks the fingerprint and every
 * choice again as the batch runs.
 */
export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const authResult = await requireAdmin(context.request, context.env)
  if (isResponse(authResult)) return authResult
  // Any failure before or in the batch changes nothing, and says so.
  try {
    return await deleteOrTurnOff(context, authResult)
  } catch {
    console.warn(MEMBER_DELETE_FAILED_LOG)
    return errorResponse(WORDS.failed, 409)
  }
}

async function deleteOrTurnOff(context: EventContext<Env, string, unknown>, authResult: { member: MemberRow }): Promise<Response> {
  const memberId = context.params.id as string

  const existing = await context.env.DB.prepare(
    'SELECT * FROM members WHERE id = ?'
  ).bind(memberId).first<MemberRow>()

  if (!existing) return errorResponse('Member not found', 404)
  // The activity line names the admin who deletes, so an admin's own account is never deleted here.
  if (authResult.member.id === memberId) return errorResponse(WORDS.ownAccount, 409)

  const asked = await readBody(context.request)
  if (asked === 'bad') return errorResponse(WORDS.badRequest, 400)

  // The later migrations' tables and columns, each asked about by a read
  // that changes nothing, before anything is written: a database the site's
  // build reached before the migration run leaves that group out, with one
  // log line where the delete once cleared it.
  //
  // Migration 0068's one reference to a member, automation_runs.seen_by,
  // with no delete action: a run this member marked as seen keeps its row
  // and its seen_at and loses the name, in the batch below. Before 0068 has
  // run the table is not there, and the delete goes on with one log line.
  let runMarksClear: D1PreparedStatement[] = []
  try {
    await context.env.DB.prepare('SELECT seen_by FROM automation_runs LIMIT 0').all()
    runMarksClear = [context.env.DB.prepare('UPDATE automation_runs SET seen_by = NULL WHERE seen_by = ?').bind(memberId)]
  } catch (err) {
    if (!isMissingTableOrColumn(err)) throw err
    console.warn(RUN_MARKS_UNCLEARED_LOG)
  }
  // Migration 0070's one reference to a member, tournaments.approved_by, with
  // no delete action: an event this member approved keeps its approved_at
  // and loses the name. Before 0070 has run the column is not there, the
  // clear is left out and the delete goes on with one log line.
  let approvalsClear: D1PreparedStatement[] = []
  try {
    await context.env.DB.prepare('SELECT approved_by FROM tournaments LIMIT 0').all()
    approvalsClear = [context.env.DB.prepare('UPDATE tournaments SET approved_by = NULL WHERE approved_by = ?').bind(memberId)]
  } catch (err) {
    if (!isMissingTableOrColumn(err)) throw err
    console.warn(APPROVALS_UNCLEARED_LOG)
  }
  // Migration 0077's one reference to a member, club_photos.added_by, with no
  // delete action: a photo this member added stays on its club's page and
  // loses the name. The clear goes in the batch below with the approvals'
  // clear, so a member whose delete fails keeps it. A read that changes
  // nothing asks first whether the table is there: before 0077 has run it is
  // not, the clear is left out and the delete goes on with one log line.
  let photosClear: D1PreparedStatement[] = []
  try {
    await context.env.DB.prepare('SELECT added_by FROM club_photos LIMIT 0').all()
    photosClear = [context.env.DB.prepare('UPDATE club_photos SET added_by = NULL WHERE added_by = ?').bind(memberId)]
  } catch (err) {
    if (!isMissingTableOrColumn(err)) throw err
    console.warn(PHOTOS_UNCLEARED_LOG)
  }
  // Migration 0097's two references to a member on lca_posts, none with a delete action: a Facebook post this member gave
  // a page of its own keeps its date and loses the name, and one this member hid stays hidden, now in the name of the
  // admin who deletes, so a later sync never takes it for a post the site took off by itself. Before 0097 has run the
  // columns are not there, the clears are left out and the delete goes on with one log line.
  let newsClear: D1PreparedStatement[] = []
  try {
    await context.env.DB.prepare('SELECT promoted_by, hidden_by FROM lca_posts LIMIT 0').all()
    newsClear = [
      context.env.DB.prepare('UPDATE lca_posts SET promoted_by = NULL WHERE promoted_by = ?').bind(memberId),
      context.env.DB.prepare('UPDATE lca_posts SET hidden_by = ? WHERE hidden_by = ?').bind(authResult.member.id, memberId),
    ]
  } catch (err) {
    if (!isMissingTableOrColumn(err)) throw err
    console.warn(NEWS_UNCLEARED_LOG)
  }
  // Migration 0066's references to a member, none with a delete action: the
  // club pages' last save and last check keep their dates and lose the name,
  // a report or a rep request this member decided keeps its outcome, and the
  // member's own rep requests go. Before 0066 has run the columns and tables
  // are not there, and the delete goes on without them, with one log line.
  let clubClears: D1PreparedStatement[] = []
  try {
    await context.env.DB.prepare('SELECT c.told_by, c.confirmed_by, r.resolved_by, q.decided_by, q.member_id FROM clubs c, club_reports r, club_rep_requests q LIMIT 0').all()
    clubClears = [
      context.env.DB.prepare('UPDATE clubs SET told_by = NULL WHERE told_by = ?').bind(memberId),
      context.env.DB.prepare('UPDATE clubs SET confirmed_by = NULL WHERE confirmed_by = ?').bind(memberId),
      context.env.DB.prepare('UPDATE club_reports SET resolved_by = NULL WHERE resolved_by = ?').bind(memberId),
      context.env.DB.prepare('UPDATE club_rep_requests SET decided_by = NULL WHERE decided_by = ?').bind(memberId),
      context.env.DB.prepare('DELETE FROM club_rep_requests WHERE member_id = ?').bind(memberId),
    ]
  } catch (err) {
    if (!isMissingTableOrColumn(err)) throw err
    console.warn(CLUB_REFERENCES_UNCLEARED_LOG)
  }
  // Read only to count rows for the list: newsletter_issues (0061) and
  // announce_requests (0076) name a member with ON DELETE SET NULL, as
  // email_campaign_schedules (0090) does, and
  // club_check_marks (0069) goes by its cascade, so none needs a statement of
  // its own. 0075 adds the columns
  // that keep the member's name on the activity log and on payments.
  const has = async (sql: string) => {
    try {
      await context.env.DB.prepare(sql).all()
      return true
    } catch (err) {
      if (!isMissingTableOrColumn(err)) throw err
      return false
    }
  }
  const present: Present = {
    issues: await has('SELECT created_by, updated_by, scheduled_by FROM newsletter_issues LIMIT 0'),
    clubs: clubClears.length > 0,
    runs: runMarksClear.length > 0,
    checkMarks: await has('SELECT member_id FROM club_check_marks LIMIT 0'),
    approvals: approvalsClear.length > 0,
    announce: await has('SELECT requested_by, started_by, closed_by FROM announce_requests LIMIT 0'),
    campaignSchedules: await has('SELECT created_by, scheduled_by FROM email_campaign_schedules LIMIT 0'),
    keep: await has('SELECT a.actor_label, p.payer_name, p.checkout_at FROM admin_audit_log a, payments p LIMIT 0'),
  }
  const today = centralToday(Date.now())
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return errorResponse(WORDS.failed, 409)
  const parts = partsOf(present, today)
  const conds = conditions(parts, present, today)
  const { blockers, fingerprint, counts } = await readBlockers(context.env.DB, existing, parts, today)
  const db = context.env.DB

  // ── Turn off their account instead ─────────────────────────────────────────
  if (asked?.turnOff) {
    if (asked.fingerprint !== fingerprint) return jsonResponse({ error: WORDS.changed, blockers, fingerprint }, 409)
    const detail = {
      member_id: memberId, role: existing.role,
      counts: {
        games: counts.games, events: counts.events, log_lines: blockers.logLines.count,
        board_seats: counts.boardSeats, club_officer: counts.clubOfficer, directing: counts.directing,
      },
    }
    try {
      await db.batch([
        // Two admins turning each other off at once must not leave the site with no LCA admin. A delete cannot: the
        // first one's activity line already stops the second.
        guard(db, [conds.gone, conds.changed, ONLY_ADMIN_SQL], memberId, '{}', fingerprint),
        // A walk-in keeps the guest role, which keeps them off the member list and its mail.
        db.prepare("UPDATE members SET role = CASE WHEN role = 'guest' THEN role ELSE 'member' END WHERE id = ?").bind(memberId),
        db.prepare("UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE member_id = ? AND ended_at IS NULL").bind(memberId),
        db.prepare('DELETE FROM club_officers WHERE member_id = ?').bind(memberId),
        db.prepare('DELETE FROM tournament_directors WHERE member_id = ?').bind(memberId),
        db.prepare(
          `INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_member_id, target_label, detail)
           SELECT ?, a.id, a.email, 'member_turn_off', ?, ?, ? FROM members a WHERE a.id = ?`,
        ).bind(auditId(), memberId, existing.full_name, JSON.stringify(detail), authResult.member.id),
      ])
    } catch (err) {
      return failedBatch(err, db, conds, memberId, '{}', fingerprint, parts, today)
    }
    const authDeleted = await removeSignIn(context.env, existing)
    if (!authDeleted) await signInLeft(context.env.DB, authResult.member, existing, 'turn_off')
    return jsonResponse({ success: true, turnedOff: true, authDeleted })
  }

  // ── The delete ─────────────────────────────────────────────────────────────
  // With no body, nothing may need a choice: games, an event they made, a
  // line in the activity log, a payment in progress or a child account
  // answers 409 with the list.
  if (!asked) {
    const error = counts.games ? WORDS.games
      : counts.events ? WORDS.events
        : blockers.logLines.count ? WORDS.history
          : counts.pending ? WORDS.pending
            : counts.children + counts.paidUpcoming ? WORDS.needsChoice
              : null
    if (error) return jsonResponse({ error, blockers, fingerprint }, 409)
  }
  const choices: MemberDeleteChoices = asked ? asked.choices : {}
  const choicesJson = JSON.stringify(choices)
  const expected = asked ? asked.fingerprint : fingerprint
  if (asked) {
    // More children than the list names can never all be chosen for, so this comes before the guardian's words.
    if (counts.children > MEMBER_DELETE_MAX_CHILDREN) return errorResponse(WORDS.tooMany, 409)
    const words = wordsFor(await readFlags(db, conds, memberId, choicesJson, expected))
    if (words) return words === WORDS.gone ? jsonResponse({ error: words }, 409) : jsonResponse({ error: words, blockers, fingerprint }, 409)
  }
  // The payments are kept with the member's name, in 0075's column; a
  // database the build reached first waits for it.
  if (!present.keep && counts.completed + counts.failed + counts.unfinished > 0) return errorResponse(WORDS.notReady, 409)

  const eventPayments = counts.registrations && counts.completed + counts.failed + counts.unfinished
    ? ((await db.prepare(
      `SELECT p.id AS payment_id, r.tournament_id AS event_id FROM payments p JOIN registrations r ON ${forEntry('p', 'r.id')}
        WHERE p.member_id = ? AND p.type = 'tournament' ORDER BY p.id`,
    ).bind(memberId).all<{ payment_id: string; event_id: string }>()).results ?? [])
    : []
  // Each paid entry in an event still to come, read before it goes, for the activity line and the organizers' note.
  const upcomingPaid = counts.paidUpcoming
    ? ((await db.prepare(
      `SELECT r.id, t.name, t.date, t.end_date,
              (SELECT SUM(p.amount) FROM payments p WHERE ${forEntry('p', 'r.id')} AND p.type = 'tournament' AND p.status = 'completed' AND p.amount > 0 AND p.stripe_payment_intent IS NOT NULL) AS card
         FROM registrations r JOIN tournaments t ON t.id = r.tournament_id WHERE ${paidUpcoming('r', today)} ORDER BY t.date, r.id`,
    ).bind(memberId).all<{ id: string; name: string; date: string; end_date: string | null; card: number | null }>()).results ?? [])
    : []
  const detail = {
    member_id: memberId,
    role: existing.role,
    counts: {
      entries: counts.registrations, payments_kept: counts.completed + counts.failed + counts.unfinished,
      children: counts.children, own_tickets: counts.ownTickets,
      replies_kept: counts.repliesKept, rating_history: counts.ratingHistory, scan_usage: counts.scanUsage,
      reminders: counts.reminders + counts.attendeeReminders, directing: counts.directing, club_officer: counts.clubOfficer,
      board_seats: counts.boardSeats, campaign_recipients: counts.campaignRecipients, rep_requests: counts.repRequests ?? 0,
      check_marks: counts.checkMarks ?? 0, names_cleared: blockers.counts.namesCleared,
    },
    children: (choices.children ?? []).map((k) => ({ id: k.id, guardian: k.guardian })),
    // A payment for an event names its entry, which goes; the event of each one kept is recorded here.
    event_payments: eventPayments,
    // Paid entries in events still to come: the admin said a refund may be owed, and the organizers are told of each.
    paid_upcoming: upcomingPaid.map((u) => u.id),
  }

  // A child's profile holds its guardian's email, so the mail for its entries goes to the person who manages them:
  // a child that holds the member's email takes the new guardian's.
  const newGuardian = "(SELECT json_extract(j.value, '$.guardian') FROM json_each(?2, '$.children') j WHERE json_extract(j.value, '$.id') = members.id LIMIT 1)"
  const childMoves = counts.children
    ? [db.prepare(
      `UPDATE members SET guardian_id = ${newGuardian},
          email = CASE WHEN lower(trim(email)) = lower(trim((SELECT m.email FROM members m WHERE m.id = ?1)))
            THEN IFNULL((SELECT g.email FROM members g WHERE g.id = ${newGuardian}), email) ELSE email END
        WHERE guardian_id = ?1`,
    ).bind(memberId, choicesJson)]
    : []
  // Their completed and failed payments stay, with their name. The activity log names no member deleted here: the guard
  // refused any line that names them (decision 111).
  const kept = present.keep
    ? [
      // Every payment left is a record by now: the guard refused an open checkout.
      db.prepare('UPDATE payments SET payer_name = (SELECT full_name FROM members WHERE id = ?1), member_id = NULL WHERE member_id = ?1').bind(memberId),
    ]
    : []
  const line = db.prepare(
    `INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_member_id, target_label, detail)
     SELECT ?, a.id, a.email, 'member_delete', NULL, ?, ? FROM members a WHERE a.id = ?`,
  ).bind(auditId(), existing.full_name, JSON.stringify(detail), authResult.member.id)

  // The scanner's rows and photos of this member go first (removeScansOf): none has a delete action of its own, so a
  // member who had ever scanned a sheet could not be deleted, and the photos had no way out of the bucket. Every
  // refusal that needs no write has been answered by now; the guard below can still refuse, and then the scans are
  // gone while the member stays, which a second try completes.
  await removeScansOf(context.env, memberId)

  // One batch, all or nothing, led by the guard.
  try {
    await context.env.DB.batch([
      guard(db, Object.values(conds), memberId, choicesJson, expected),
      ...childMoves,
      ...kept,
      db.prepare('DELETE FROM registrations WHERE member_id = ?').bind(memberId),
      // The member's own tickets go with the messages on them (by the cascade); replies and notes on other people's stay.
      db.prepare('DELETE FROM support_tickets WHERE member_id = ?').bind(memberId),
      db.prepare('UPDATE support_messages SET sender_id = NULL WHERE sender_id = ?').bind(memberId),
      db.prepare('UPDATE support_messages SET logged_by = NULL WHERE logged_by = ?').bind(memberId),
      db.prepare('DELETE FROM uscf_rating_history WHERE member_id = ?').bind(memberId),
      db.prepare('DELETE FROM scan_usage WHERE member_id = ?').bind(memberId),
      db.prepare('DELETE FROM tournament_reminders WHERE member_id = ?').bind(memberId),
      db.prepare('DELETE FROM tournament_attendee_reminders WHERE member_id = ?').bind(memberId),
      db.prepare('DELETE FROM tournament_directors WHERE member_id = ?').bind(memberId),
      db.prepare('DELETE FROM club_officers WHERE member_id = ?').bind(memberId),
      db.prepare('DELETE FROM board_seat_assignments WHERE member_id = ?').bind(memberId),
      db.prepare('DELETE FROM email_campaign_recipients WHERE member_id = ?').bind(memberId),
      // Names on records that stay: each record keeps its dates and loses the name. A sent campaign is never deleted.
      db.prepare('UPDATE email_campaigns SET created_by = NULL WHERE created_by = ?').bind(memberId),
      db.prepare('UPDATE lca_posts SET created_by = NULL WHERE created_by = ?').bind(memberId),
      db.prepare('UPDATE lca_posts SET updated_by = NULL WHERE updated_by = ?').bind(memberId),
      db.prepare('UPDATE board_seat_assignments SET appointed_by = NULL WHERE appointed_by = ?').bind(memberId),
      db.prepare('UPDATE site_announcement SET updated_by = NULL WHERE updated_by = ?').bind(memberId),
      db.prepare('UPDATE site_announcements SET updated_by = NULL WHERE updated_by = ?').bind(memberId),
      ...runMarksClear,
      ...clubClears,
      ...approvalsClear,
      ...photosClear,
      ...newsClear,
      line,
      context.env.DB.prepare('DELETE FROM members WHERE id = ?').bind(memberId),
    ])
  } catch (err) {
    return failedBatch(err, db, conds, memberId, choicesJson, expected, parts, today)
  }

  // A guardian's follow of a child's profile deleted here goes too; the member's own follows, those of children moved to
  // another guardian among them, went with the member (migration 0101's cascade).
  await dropLostPlayerFollows(context.env.DB, [existing.uscf_id])

  // The member is gone: the portrait kept for the Board page leaves the bucket with them. Its address was public
  // (/api/officer-photos/member-<id>) and is served from the bucket alone, so a file left there would go on showing
  // a deleted person's face to anyone who kept the address. A bucket that cannot be reached leaves the delete as it
  // was, with one log line.
  try {
    await context.env.CLUB_LOGOS?.delete(`officers/member-${memberId}.jpg`)
  } catch {
    console.warn('member delete: the portrait could not be removed from the bucket')
  }

  // A list send's rows name no member, so the delete above leaves them: once the member is gone, the send in progress
  // on each of LCA's two lists, the newsletter's (WS16 step 7) and LCA tournament email's (WS16 part 3, change A), drops
  // their address's untried row unless another account in that list's audience still holds the address, as a family's
  // does. The same batch removes the address's mail contact once no account holds the address and the contact holds no
  // choice, no stop-all and no report's mark (checkpoint M's review). A send that cannot be read leaves the delete as it
  // was, with one log line.
  const email = existing.email ?? null
  try {
    await context.env.DB.batch([
      ...leaveSendingNewsletter(context.env.DB, email),
      ...leaveSendingList(context.env.DB, email, TOURNAMENTS_LIST_ID),
      forgetEmptyContact(context.env.DB, email),
    ])
  } catch {
    console.warn(NEWSLETTER_ROWS_UNREAD_LOG)
  }

  // "Email all entrants" sends (functions/utils/mail/entrantSends.ts) hold an address, not a member: the member's rows,
  // unless another account still holds the address, as a family's does, lose the address, and one still to go is
  // counted as not sent; a send the member started no longer names them. With the tables not there yet, one log line.
  try {
    await context.env.DB.batch(forgetEntrantSends(context.env.DB, memberId, email))
  } catch {
    console.warn(ENTRANT_SENDS_UNREAD_LOG)
  }

  // A paid entry in an event still to come went with the member: the organizers decide on a refund, as for a player's
  // own withdrawal (functions/api/registrations/[id].ts), with one note for each entry paid by card.
  await noteRefunds(context.env, existing.full_name, upcomingPaid)

  // The sign-in account last, so a failure here leaves a sign-in with no
  // account rather than an account pointing at nothing. The page says so in
  // words when it could not be removed.
  const authDeleted = await removeSignIn(context.env, existing)
  if (!authDeleted) await signInLeft(context.env.DB, authResult.member, existing, 'delete')

  return jsonResponse({ success: true, authDeleted })
}
