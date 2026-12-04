// functions/utils/admin/campaignLater.ts
//
// A letter to chosen people sent later (Group email, migration 0084), the
// stored side and the scheduled-jobs worker's half. The newsletter's letter
// is sent later by functions/utils/mail/schedule.ts and later.ts; this reuses
// their rules (domain/mail/sendLater.ts) for a letter that
// POST /api/admin/campaigns is given a time.
//
// - How one is stored. A letter waiting for its time is a row of
//   email_campaign_schedules alone: what it says, the members picked by id,
//   the addresses typed in, its time, who gave it and who wrote it, and where
//   it stands ('waiting', 'sent', 'held' or 'stopped'). No email_campaigns
//   row and no recipient row exists for it until it goes, so nothing that
//   reads email_campaigns, the sweep included, ever sees one. The POST writes
//   the row and its activity row in one batch (scheduleStatements).
// - Changing the time and stopping it (changeCampaignTime and stopCampaign,
//   for functions/api/admin/campaigns/[id]/schedule.ts). Each is refused once
//   the letter has closed, CLOSE_MINUTES before its time, as the newsletter's
//   close. Each is one batch: the write, then its activity row only when
//   changes() = 1, so a write that changed nothing leaves no row. A change
//   requires the time read, so two changes cannot both land. A stop takes any
//   open, waiting letter, whatever its time now, and its activity row reads
//   the time from the row it stopped. A stopped letter is never sent.
// - The five-minute run (workers/daily-emails/src/index.ts). campaignDue is
//   one indexed read that writes nothing; only when it says yes does the run
//   call sendDueCampaigns inside recordRun. Each due letter is checked in
//   this order and held, with the reason in words and nothing sent, when:
//   more than GIVE_UP_HOURS past its time; sending later (MAIL_LATER_ON) is
//   now off; the account of the person who gave the time is gone, or that
//   person is no longer an LCA admin or the President seat's holder, the
//   rule requireMailer asks of a person who sends now (listMailerStanding
//   with the list switch off, so the Media manager seat never counts); when
//   it holds typed addresses, the same of the person who typed them, its
//   writer (created_by), as the newsletter judges typed addresses by the
//   person who added them (decision 91); or nobody it was to go to is left.
//   A second factor cannot be checked without a session, as the newsletter's
//   worker says too. A hold is final: one batch makes the row 'held' with
//   the reason and writes group_email_held in the scheduler's name, or, with
//   that account gone, with no actor and GONE_ACTOR as its label, as the
//   member delete leaves the rows of a deleted member; then the scheduler,
//   when the account is there, is told by one email (groupEmailHeldEmail),
//   as the newsletter's worker tells of a held letter.
// - Otherwise the letter goes. Its people are resolved now, exactly as Send
//   resolves them (pickedRecipients in ./campaigns), so each member's address
//   is the one they hold now. Then one batch marks the row 'sent' with the new
//   send's id, only while it still waits at the time read, and, only when it
//   did, writes the send, every recipient row (one statement, over json_each)
//   and group_email_sent in the scheduler's name. Two runs over the same
//   letter make one send: the second batch finds the row no longer waiting
//   and writes nothing. A run cut off before its batch has written nothing,
//   and the next run tries again. Then the send is drained as Send drains one
//   (drainCampaign), and the sweep after it finishes the rest.
//
// It imports nothing of the audit log's helpers or of the answers', so the
// worker takes in no more than it already has; the activity rows are written
// with auditId inside each batch.

import {
  CAMPAIGN_HELD_WORDS,
  CLOSE_MODIFIER,
  GIVE_UP_MODIFIER,
  centralDayTime,
  sendAtWords,
  type CampaignHeldCause,
} from '../../../domain/mail/sendLater'
import { groupEmailHeldEmail, trySendEmail } from '../email'
import { listMailerStanding } from '../mail/listMailers'
import { MAIL_LATER_ON } from '../mail/switches'
import { resolveSiteUrl } from '../site'
import type { RunReport } from './automations'
import { auditId } from './auditId'
import { STOPPED_WORDS, drainCampaign, pickedFilterJson, pickedRecipients, recipientRowId, type CampaignEnv } from './campaigns'

/** The phase's job in automation_runs, by the five-minute run's own naming. */
export const CAMPAIGN_LATER_JOB = 'five_minute:group_email_later'

/** The label of a hold's activity row whose scheduler's account is gone, as the Admin activity page names one. */
export const GONE_ACTOR = 'a deleted member'

/** How many due letters one five-minute run takes; the rest are the next run's. */
export const DUE_PER_RUN = 5

/**
 * SQL for a waiting letter more than GIVE_UP_HOURS past its time: the worker will only hold it, so Sent reads it as not
 * sent, with the too late words, whether or not the worker has run. `s` is the table's alias with its dot. Holds only
 * constants.
 */
export const staleScheduleSql = (s = ''): string => `(${s}status = 'waiting' AND ${s}send_at < datetime('now', '${GIVE_UP_MODIFIER}'))`

/** Eight random hex characters, for an id. */
function hex8(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4))
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** A new letter's id: "schedule-", the time in base 36, "-" and 8 hex characters. */
export const newScheduleId = (): string => `schedule-${Date.now().toString(36)}-${hex8()}`

/** A send the worker makes: "campaign-", the time in base 36, "-" and 8 hex characters, as the newsletter page's sends are named. */
const newCampaignId = (): string => `campaign-${Date.now().toString(36)}-${hex8()}`

/** A member as an activity row names them. */
interface Actor {
  id: string
  email: string
}

/** A letter's time as the answers give it. */
export interface CampaignSchedule {
  sendAt: string
  /** Who gave or last changed the time, by name; null once that account is gone or holds no name. */
  scheduledBy: string | null
  scheduledAt: string
}

/** An activity row, in the actor's name, written only when the statement just before it in the batch changed one row. */
const auditWhenChanged = (db: D1Database, actor: Actor, action: string, label: string, detail: Record<string, unknown>) =>
  db
    .prepare(
      `INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_member_id, target_label, detail)
       SELECT ?1, ?2, ?3, ?4, NULL, ?5, ?6 WHERE changes() = 1`,
    )
    .bind(auditId(), actor.id, actor.email, action, label, JSON.stringify(detail))

/** The time in an activity row: in UTC as send_at holds it, and as the Central day and time. */
const timeDetail = (sendAt: string) => ({ sendAt, ...(centralDayTime(sendAt) ?? {}) })

/** What the POST stores of a letter given a time. */
export interface NewSchedule {
  id: string
  subject: string
  bodyHtml: string
  /** The members picked by hand, by id, each once. */
  memberIds: string[]
  /** The typed addresses, through typedAddresses. */
  extras: string[]
  /** How many people it would go to now, for Sent. */
  totalRecipients: number
  sendAt: string
  actor: Actor
}

/** The POST's one batch for a letter given a time: its row, waiting, and group_email_scheduled only when the row was written. */
export function scheduleStatements(db: D1Database, letter: NewSchedule): D1PreparedStatement[] {
  return [
    db
      .prepare(
        `INSERT INTO email_campaign_schedules (id, subject, body_html, member_ids, extra_emails, total_recipients, send_at, scheduled_by, created_by)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)`,
      )
      .bind(letter.id, letter.subject, letter.bodyHtml, JSON.stringify(letter.memberIds), JSON.stringify(letter.extras), letter.totalRecipients, letter.sendAt, letter.actor.id),
    auditWhenChanged(db, letter.actor, 'group_email_scheduled', letter.subject, {
      schedule_id: letter.id,
      recipients: letter.totalRecipients,
      ...timeDetail(letter.sendAt),
    }),
  ]
}

/** The row a change or a stop reads first, and again in its own batch. */
interface ReadRow {
  subject: string
  send_at: string
  scheduled_by_name: string | null
  scheduled_at: string
  total_recipients: number
  waiting: number
  closed: number
}

const nameOf = (name: string | null | undefined): string | null => (typeof name === 'string' && name.trim() !== '' ? name : null)

const readStatement = (db: D1Database, id: string) =>
  db
    .prepare(
      `SELECT s.subject, s.send_at, k.full_name AS scheduled_by_name, s.scheduled_at, s.total_recipients, (s.status = 'waiting') AS waiting,
              (s.send_at <= datetime('now', ?2)) AS closed
         FROM email_campaign_schedules s LEFT JOIN members k ON k.id = s.scheduled_by
        WHERE s.id = ?1`,
    )
    .bind(id, CLOSE_MODIFIER)

const scheduleOf = (row: ReadRow): CampaignSchedule => ({ sendAt: row.send_at, scheduledBy: nameOf(row.scheduled_by_name), scheduledAt: row.scheduled_at })

/** Why a change or a stop was not made, read from the row as it stands; null when it still waits and is open. */
function refusalOf(row: ReadRow | null): { notFound: true } | { notScheduled: true } | { closed: string } | null {
  if (!row) return { notFound: true }
  if (row.waiting !== 1) return { notScheduled: true }
  if (row.closed === 1) return { closed: row.send_at }
  return null
}

export type ChangeResult =
  | { changed: CampaignSchedule }
  | { unchanged: CampaignSchedule }
  | { notFound: true }
  | { notScheduled: true }
  | { closed: string }
  /** Another write changed the time between the read and this one; nothing was written. */
  | { lost: true }

/**
 * Gives a waiting letter a new time, already checked by checkSendAt: one batch that writes it, with who gave it and
 * when, only while the letter still waits, is still open and holds the time read; then group_email_time_changed, only
 * when that write changed the row. The same time again changes nothing and writes no activity row.
 */
export async function changeCampaignTime(db: D1Database, args: { id: string; sendAt: string; actor: Actor }): Promise<ChangeResult> {
  const read = await readStatement(db, args.id).first<ReadRow>()
  const refused = refusalOf(read)
  if (refused) return refused
  const before = read as ReadRow
  if (before.send_at === args.sendAt) return { unchanged: scheduleOf(before) }

  const [update, , after] = await db.batch([
    db
      .prepare(
        `UPDATE email_campaign_schedules SET send_at = ?2, scheduled_by = ?3, scheduled_at = datetime('now')
          WHERE id = ?1 AND status = 'waiting' AND send_at = ?4 AND send_at > datetime('now', ?5)`,
      )
      .bind(args.id, args.sendAt, args.actor.id, before.send_at, CLOSE_MODIFIER),
    auditWhenChanged(db, args.actor, 'group_email_time_changed', before.subject, { schedule_id: args.id, ...timeDetail(args.sendAt), from: before.send_at }),
    readStatement(db, args.id),
  ])
  const now = ((after?.results ?? []) as ReadRow[])[0] ?? null
  if (update?.meta.changes === 1 && now) return { changed: scheduleOf(now) }
  return refusalOf(now) ?? { lost: true }
}

export type StopResult =
  | { stopped: { notSent: number } }
  | { notFound: true }
  | { notScheduled: true }
  | { closed: string }
  /** The stop changed nothing, yet the letter still waits and is open: another write came between. Nothing was written. */
  | { lost: true }

/**
 * "Stop it": a waiting letter, still open, made 'stopped' with STOPPED_WORDS, whatever its time now, in one batch with
 * group_email_unscheduled written only when the stop changed the row, its time read from the row it stopped, so a time
 * changed between the read and the stop is the one recorded. Answers how many people it would have gone to. `afterRead`
 * runs between the first read and the batch, for the tests that make a write land there.
 */
export async function stopCampaign(db: D1Database, args: { id: string; actor: Actor; afterRead?: () => Promise<void> }): Promise<StopResult> {
  const read = await readStatement(db, args.id).first<ReadRow>()
  const refused = refusalOf(read)
  if (refused) return refused
  await args.afterRead?.()

  const [update, , after] = await db.batch([
    db
      .prepare(
        `UPDATE email_campaign_schedules SET status = 'stopped', held_reason = ?2, ended_at = datetime('now')
          WHERE id = ?1 AND status = 'waiting' AND send_at > datetime('now', ?3)`,
      )
      .bind(args.id, STOPPED_WORDS, CLOSE_MODIFIER),
    db
      .prepare(
        `INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_member_id, target_label, detail)
         SELECT ?1, ?2, ?3, 'group_email_unscheduled', NULL, s.subject, json_object('schedule_id', s.id, 'sendAt', s.send_at)
           FROM email_campaign_schedules s WHERE s.id = ?4 AND changes() = 1`,
      )
      .bind(auditId(), args.actor.id, args.actor.email, args.id),
    readStatement(db, args.id),
  ])
  const now = ((after?.results ?? []) as ReadRow[])[0] ?? null
  if (update?.meta.changes === 1) return { stopped: { notSent: now?.total_recipients ?? (read as ReadRow).total_recipients } }
  return refusalOf(now) ?? { lost: true }
}

// ── The five-minute run ──────────────────────────────────────────────────────

/** Whether a letter to chosen people waits for a time that has come: one indexed read, nothing written. */
export async function campaignDue(db: D1Database): Promise<boolean> {
  const row = await db.prepare(`SELECT 1 AS due FROM email_campaign_schedules WHERE status = 'waiting' AND send_at <= datetime('now') LIMIT 1`).first()
  return row !== null
}

/** A due letter as the phase reads it, with the person who gave its time and the person who wrote it. */
interface DueRow {
  id: string
  subject: string
  body_html: string
  member_ids: string
  extra_emails: string
  send_at: string
  too_late: number
  member_id: string | null
  member_email: string | null
  member_role: string | null
  typer_id: string | null
  typer_role: string | null
}

/** A JSON text column's array of strings, read back; empty for anything else. */
function stringsOf(text: string): string[] {
  try {
    const value: unknown = JSON.parse(text)
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
  } catch {
    return []
  }
}

/** Whether a member still passes requireMailer's rule: an LCA admin, or the President seat's holder. */
async function mayStillSend(db: D1Database, id: string, role: string): Promise<boolean> {
  const standing = await listMailerStanding(db, { id, role }, false)
  return standing === 'lca_admin' || standing === 'president'
}

/** Why the letter cannot go, before its people are read, in the order the header gives; or null. */
async function heldCause(db: D1Database, row: DueRow, extras: string[]): Promise<CampaignHeldCause | null> {
  if (row.too_late === 1) return 'tooLate'
  if (!MAIL_LATER_ON) return 'laterOff'
  if (row.member_id === null || row.member_role === null) return 'schedulerGone'
  if (!(await mayStillSend(db, row.member_id, row.member_role))) return 'schedulerMayNotSend'
  if (extras.length > 0) {
    if (row.typer_id === null || row.typer_role === null) return 'typerGone'
    if (!(await mayStillSend(db, row.typer_id, row.typer_role))) return 'typerMayNotSend'
  }
  return null
}

/**
 * A hold: the letter made 'held' with the reason, at the time read, and its activity row in the scheduler's name, or
 * with no actor and GONE_ACTOR as its label when that account is gone, in one batch. Answers whether it took.
 */
async function hold(db: D1Database, row: DueRow, cause: CampaignHeldCause): Promise<boolean> {
  const reason = CAMPAIGN_HELD_WORDS[cause]
  const detail = { schedule_id: row.id, ...timeDetail(row.send_at), cause, reason }
  const [update] = await db.batch([
    db
      .prepare(
        `UPDATE email_campaign_schedules SET status = 'held', held_reason = ?2, ended_at = datetime('now')
          WHERE id = ?1 AND status = 'waiting' AND send_at = ?3`,
      )
      .bind(row.id, reason, row.send_at),
    // changes() is the hold's own count, the statement just before this one in the batch's one transaction.
    db
      .prepare(
        `INSERT INTO admin_audit_log (id, actor_id, actor_email, actor_label, action, target_member_id, target_label, detail)
         SELECT ?1, m.id, m.email, CASE WHEN m.id IS NULL THEN ?5 END, 'group_email_held', NULL, ?2, ?3
           FROM (SELECT 1) AS one LEFT JOIN members m ON m.id = ?4
          WHERE changes() = 1`,
      )
      .bind(auditId(), row.subject, JSON.stringify(detail), row.member_id, GONE_ACTOR),
  ])
  return update?.meta.changes === 1
}

/** Tells the person who scheduled a held letter, when the account is there: one email. Answers whether it went. */
async function tellScheduler(env: CampaignEnv, row: DueRow, cause: CampaignHeldCause): Promise<boolean | null> {
  if (row.member_email === null) return null
  const message = groupEmailHeldEmail({
    siteUrl: resolveSiteUrl(env),
    subject: row.subject,
    due: sendAtWords(row.send_at)?.when ?? row.send_at,
    reason: CAMPAIGN_HELD_WORDS[cause],
  })
  return trySendEmail(env, { ...message, to: row.member_email })
}

/**
 * The start: one batch that marks the letter 'sent' with the new send's id, only while it still waits at the time read,
 * and, only when that took, writes the send in the scheduler's name, every recipient row in one statement over
 * json_each, and group_email_sent. Answers the send's id, or null when another write came first and nothing was written.
 */
async function start(db: D1Database, row: DueRow, recipients: Awaited<ReturnType<typeof pickedRecipients>>, picked: number, typed: number): Promise<string | null> {
  const campaignId = newCampaignId()
  const rows = recipients.map((r, i) => ({ id: recipientRowId(campaignId, r, i), member_id: r.id, email: r.email }))
  const linked = `EXISTS (SELECT 1 FROM email_campaign_schedules s WHERE s.id = ?2 AND s.campaign_id = ?1)`
  const detail = { campaign_id: campaignId, schedule_id: row.id, recipients: rows.length, by: 'schedule', ...timeDetail(row.send_at) }
  const [flip] = await db.batch([
    db
      .prepare(
        `UPDATE email_campaign_schedules SET status = 'sent', campaign_id = ?2, ended_at = datetime('now')
          WHERE id = ?1 AND status = 'waiting' AND send_at = ?3`,
      )
      .bind(row.id, campaignId, row.send_at),
    db
      .prepare(
        `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, created_by)
         SELECT ?1, s.subject, s.body_html, ?3, ?4, s.scheduled_by FROM email_campaign_schedules s WHERE s.id = ?2 AND s.campaign_id = ?1`,
      )
      .bind(campaignId, row.id, pickedFilterJson(picked, typed), rows.length),
    db
      .prepare(
        `INSERT INTO email_campaign_recipients (id, campaign_id, member_id, email)
         SELECT json_extract(r.value, '$.id'), ?1, json_extract(r.value, '$.member_id'), json_extract(r.value, '$.email')
           FROM json_each(?3) AS r WHERE ${linked}`,
      )
      .bind(campaignId, row.id, JSON.stringify(rows)),
    db
      .prepare(
        `INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_member_id, target_label, detail)
         SELECT ?3, m.id, m.email, 'group_email_sent', NULL, ?4, ?5 FROM members m WHERE m.id = ?6 AND ${linked}`,
      )
      .bind(campaignId, row.id, auditId(), row.subject, JSON.stringify(detail), row.member_id),
  ])
  return flip?.meta.changes === 1 ? campaignId : null
}

/** What the phase did, for the run's record, the worker's log and the tests. */
export interface CampaignLaterReport extends RunReport {
  /** The sends made, by their campaign ids. */
  started: string[]
  held: Array<{ id: string; cause: CampaignHeldCause }>
}

/**
 * The phase: up to DUE_PER_RUN due letters, oldest time first, each held or sent and drained, as the header says. Call
 * only once campaignDue said yes, inside recordRun. A hold or a start that lost to a write made after the read does
 * nothing this run. `afterRead` runs between the read and the first hold or start, for the tests that make a write land
 * there. sentCount and failedCount count the emails to the schedulers of held letters.
 */
export async function sendDueCampaigns(env: CampaignEnv, hooks: { afterRead?: () => Promise<void> } = {}): Promise<CampaignLaterReport> {
  const db = env.DB
  const { results } = await db
    .prepare(
      `SELECT s.id, s.subject, s.body_html, s.member_ids, s.extra_emails, s.send_at, (s.send_at < datetime('now', ?1)) AS too_late,
              k.id AS member_id, k.email AS member_email, k.role AS member_role, t.id AS typer_id, t.role AS typer_role
         FROM email_campaign_schedules s
         LEFT JOIN members k ON k.id = s.scheduled_by
         LEFT JOIN members t ON t.id = s.created_by
        WHERE s.status = 'waiting' AND s.send_at <= datetime('now')
        ORDER BY s.send_at, s.rowid
        LIMIT ?2`,
    )
    .bind(GIVE_UP_MODIFIER, DUE_PER_RUN)
    .all<DueRow>()
  await hooks.afterRead?.()

  const started: string[] = []
  const held: CampaignLaterReport['held'] = []
  let told = 0
  let notTold = 0
  for (const row of results ?? []) {
    const memberIds = stringsOf(row.member_ids)
    const extras = stringsOf(row.extra_emails)
    let cause = await heldCause(db, row, extras)
    const recipients = cause ? [] : await pickedRecipients(db, memberIds, extras)
    if (!cause && recipients.length === 0) cause = 'nobody'
    if (cause) {
      if (!(await hold(db, row, cause))) continue
      held.push({ id: row.id, cause })
      const sent = await tellScheduler(env, row, cause)
      if (sent === true) told++
      else if (sent === false) notTold++
      continue
    }
    const campaignId = await start(db, row, recipients, memberIds.length, extras.length)
    if (campaignId === null) continue
    started.push(campaignId)
    await drainCampaign(env, campaignId)
  }

  const parts = [
    ...(started.length > 0 ? [`${started.length} scheduled group email${started.length === 1 ? '' : 's'} started.`] : []),
    ...(held.length > 0 ? [`${held.length} held, not sent.`] : []),
  ]
  return {
    outcome: held.length > 0 ? 'partial' : 'ok',
    sentCount: told,
    failedCount: notTold,
    detail: parts.length > 0 ? parts.join(' ') : 'No scheduled group email was due.',
    started,
    held,
  }
}
