// functions/utils/admin/campaignLater.ts
//
// A letter to chosen people sent later (Group email, migration 0084), the
// stored side and the scheduled-jobs worker's half. The newsletter's letter
// is sent later by functions/utils/mail/schedule.ts and later.ts; this reuses
// their rules (domain/mail/sendLater.ts) for a send made by
// POST /api/admin/campaigns with a time.
//
// - How one is stored. The status keeps its CHECK of migration 0021, so a
//   letter waiting for its time is a row with send_at set, the status
//   'failed' and no completed_at, a mix no send made at once ever has
//   (waitingSql). The POST writes the row inert first, with completed_at
//   set, then its recipient rows as Send writes them, and only then, in one
//   batch with its activity row, empties completed_at (activateStatements),
//   so a request cut off part way leaves a send that is never sent and never
//   reads as scheduled. The rows wait 'pending': the sweep reads only sends
//   whose status is 'sending', so it never touches them. The answers read a
//   waiting row as 'scheduled' (statusSql), until it is more than
//   GIVE_UP_HOURS past its time, when it reads as 'failed' with the too late
//   words (heldReasonSql), whether or not the worker has run, as the
//   newsletter's timeStanding does.
// - Changing the time and stopping it (changeCampaignTime and stopCampaign,
//   for functions/api/admin/campaigns/[id]/schedule.ts). Each is refused once
//   the letter has closed, CLOSE_MINUTES before its time, as the newsletter's
//   close. Each is one batch: the write, then its activity row only when
//   changes() = 1, so a write that changed nothing leaves no row. A change
//   requires the time read, so two changes cannot both land. A stop takes
//   any open, waiting letter, whatever its time now, and its activity row
//   reads the time from the row it stopped. It ends the letter as Stop ends a
//   newsletter (stopListCampaign in ../mail/lists): its untried rows failed
//   with STOPPED_WORDS and counted in failed_count, the send 'failed', and
//   held_reason the same words.
// - The five-minute run (workers/daily-emails/src/index.ts). campaignDue is
//   one indexed read that writes nothing; only when it says yes does the run
//   call sendDueCampaigns inside recordRun. Each due letter is checked in
//   this order and held, with the reason in words and nothing sent, when:
//   more than GIVE_UP_HOURS past its time; sending later (MAIL_LATER_ON) is
//   now off; the account of the person who gave the time is gone, or that
//   person is no longer an LCA admin or the President seat's holder, the
//   rule requireMailer asks of a person who sends now (listMailerStanding
//   with the list switch off, so the Media manager seat never counts); and,
//   when the letter holds typed addresses, the same of the person who typed
//   them, its maker (created_by), as the newsletter judges typed addresses
//   by the person who added them (decision 91). A second factor cannot be
//   checked without a session, as the newsletter's worker says too. A hold
//   ends the letter as a stop does, with CAMPAIGN_HELD_WORDS, and writes
//   group_email_held in the scheduler's name, or, with that account gone,
//   with no actor and GONE_ACTOR as its label, as the member delete leaves
//   the rows of a deleted member. Otherwise the letter becomes 'sending',
//   with group_email_sent in the scheduler's name, and each untried row of a
//   member takes the member's address as it is now, in the same batch; then
//   it is drained as Send drains one (drainCampaign), and the sweep after it
//   finishes the rest.
//
// It imports nothing of the audit log's helpers or of the answers', so the
// worker takes in no more than it already has; the activity rows are written
// with auditId inside each batch.

import {
  CAMPAIGN_HELD_WORDS,
  CLOSE_MODIFIER,
  GIVE_UP_MODIFIER,
  centralDayTime,
  type CampaignHeldCause,
} from '../../../domain/mail/sendLater'
import { listMailerStanding } from '../mail/listMailers'
import { MAIL_LATER_ON } from '../mail/switches'
import type { RunReport } from './automations'
import { auditId } from './auditId'
import { STOPPED_WORDS, drainCampaign, type CampaignEnv } from './campaigns'

/** The phase's job in automation_runs, by the five-minute run's own naming. */
export const CAMPAIGN_LATER_JOB = 'five_minute:group_email_later'

/** The status a letter waiting for its time is written with: the CHECK of migration 0021 allows no new value. */
export const WAITING_STATUS = 'failed'

/** The label of a hold's activity row whose scheduler's account is gone, as the Admin activity page names one. */
export const GONE_ACTOR = 'a deleted member'

/** SQL for "this send waits for its time". `c` is the table's alias with its dot, such as "c.", or empty. Holds only constants. */
export const waitingSql = (c = ''): string => `(${c}send_at IS NOT NULL AND ${c}status = '${WAITING_STATUS}' AND ${c}completed_at IS NULL)`

/** SQL for a waiting send more than GIVE_UP_HOURS past its time: the worker will only hold it, so it no longer reads as scheduled. */
export const staleSql = (c = ''): string => `(${waitingSql(c)} AND ${c}send_at < datetime('now', '${GIVE_UP_MODIFIER}'))`

/** SQL for the status the answers give: 'scheduled' for a send that waits for a time not yet 6 hours past, else the stored one. */
export const statusSql = (c = ''): string => `CASE WHEN ${waitingSql(c)} AND NOT ${staleSql(c)} THEN 'scheduled' ELSE ${c}status END`

/** SQL for the held reason the answers give: the too late words for a stale waiting send, else the stored reason. */
export const heldReasonSql = (c = ''): string =>
  `CASE WHEN ${staleSql(c)} THEN '${CAMPAIGN_HELD_WORDS.tooLate.replace(/'/g, "''")}' ELSE ${c}held_reason END`

/** How many due letters one five-minute run takes; the rest are the next run's. */
export const DUE_PER_RUN = 5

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

/** The row a change or a stop reads first. */
interface ReadRow {
  subject: string
  send_at: string | null
  scheduled_by_name: string | null
  scheduled_at: string | null
  waiting: number
  closed: number
}

const nameOf = (name: string | null | undefined): string | null => (typeof name === 'string' && name.trim() !== '' ? name : null)

const readStatement = (db: D1Database, id: string) =>
  db
    .prepare(
      `SELECT c.subject, c.send_at, k.full_name AS scheduled_by_name, c.scheduled_at, ${waitingSql('c.')} AS waiting,
              (c.send_at IS NOT NULL AND c.send_at <= datetime('now', ?2)) AS closed
         FROM email_campaigns c LEFT JOIN members k ON k.id = c.scheduled_by
        WHERE c.id = ?1`,
    )
    .bind(id, CLOSE_MODIFIER)

function scheduleOf(row: ReadRow): CampaignSchedule | null {
  if (row.send_at === null || row.scheduled_at === null) return null
  return { sendAt: row.send_at, scheduledBy: nameOf(row.scheduled_by_name), scheduledAt: row.scheduled_at }
}

/** Why a change or a stop was not made, read from the row as it stands; null when it still waits and is open. */
function refusalOf(row: ReadRow | null): { notFound: true } | { notScheduled: true } | { closed: string } | null {
  if (!row) return { notFound: true }
  if (row.waiting !== 1 || row.send_at === null) return { notScheduled: true }
  if (row.closed === 1) return { closed: row.send_at }
  return null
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

/**
 * The POST's last batch for a letter given a time: the inert row it wrote first (completed_at set, so waitingSql does
 * not match it) made a waiting letter, once every recipient row is written, then group_email_scheduled only when that
 * changed the row. A request cut off before this leaves a send that is never sent and never reads as scheduled.
 */
export function activateStatements(db: D1Database, args: { id: string; actor: Actor; subject: string; sendAt: string; recipients: number }): D1PreparedStatement[] {
  return [
    db
      .prepare(
        `UPDATE email_campaigns SET completed_at = NULL
          WHERE id = ?1 AND completed_at IS NOT NULL AND status = '${WAITING_STATUS}' AND send_at IS NOT NULL AND held_reason IS NULL`,
      )
      .bind(args.id),
    auditWhenChanged(db, args.actor, 'group_email_scheduled', args.subject, { campaign_id: args.id, recipients: args.recipients, ...timeDetail(args.sendAt) }),
  ]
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
  const from = before.send_at as string
  if (from === args.sendAt) return { unchanged: scheduleOf(before) as CampaignSchedule }

  const [update, , after] = await db.batch([
    db
      .prepare(
        `UPDATE email_campaigns SET send_at = ?2, scheduled_by = ?3, scheduled_at = datetime('now'), held_reason = NULL
          WHERE id = ?1 AND ${waitingSql()} AND send_at = ?4 AND send_at > datetime('now', ?5)`,
      )
      .bind(args.id, args.sendAt, args.actor.id, from, CLOSE_MODIFIER),
    auditWhenChanged(db, args.actor, 'group_email_time_changed', before.subject, { campaign_id: args.id, ...timeDetail(args.sendAt), from }),
    readStatement(db, args.id),
  ])
  const now = ((after?.results ?? []) as ReadRow[])[0] ?? null
  if (update?.meta.changes === 1 && now) return { changed: scheduleOf(now) as CampaignSchedule }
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
 * The one statement that ends a waiting letter, held or stopped: 'failed', its untried rows counted, the reason kept.
 * A hold names the time it read (`sendAt`); a stop takes the letter whatever its time now, while it is still open.
 */
const endStatement = (db: D1Database, id: string, reason: string, guard: { sendAt: string } | { open: true }) =>
  db
    .prepare(
      `UPDATE email_campaigns
          SET status = 'failed', completed_at = datetime('now'), held_reason = ?2,
              failed_count = failed_count + (SELECT COUNT(*) FROM email_campaign_recipients r
                                              WHERE r.campaign_id = email_campaigns.id AND r.status = 'pending' AND r.sending_at IS NULL)
        WHERE id = ?1 AND ${waitingSql()} AND ${'sendAt' in guard ? 'send_at = ?3' : `send_at > datetime('now', ?3)`}`,
    )
    .bind(id, reason, 'sendAt' in guard ? guard.sendAt : CLOSE_MODIFIER)

/** The untried rows of a send just ended, failed with the reason; a send still waiting or sending keeps its rows. */
const failRowsStatement = (db: D1Database, id: string, reason: string) =>
  db
    .prepare(
      `UPDATE email_campaign_recipients SET status = 'failed', error = ?2
        WHERE campaign_id = ?1 AND status = 'pending' AND sending_at IS NULL
          AND EXISTS (SELECT 1 FROM email_campaigns c WHERE c.id = ?1 AND c.status = 'failed' AND c.completed_at IS NOT NULL)`,
    )
    .bind(id, reason)

/**
 * "Stop it": a waiting letter, still open, ended as a stopped send ends, in one batch with group_email_unscheduled
 * written only when the stop changed the row, its time read from the row it stopped, so a time changed between the read
 * and the stop is the one recorded. Answers how many people it was not sent to. `afterRead` runs between the first read
 * and the batch, for the tests that make a write land there.
 */
export async function stopCampaign(db: D1Database, args: { id: string; actor: Actor; afterRead?: () => Promise<void> }): Promise<StopResult> {
  const refused = refusalOf(await readStatement(db, args.id).first<ReadRow>())
  if (refused) return refused
  await args.afterRead?.()

  const [update, , rows, after] = await db.batch([
    endStatement(db, args.id, STOPPED_WORDS, { open: true }),
    db
      .prepare(
        `INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_member_id, target_label, detail)
         SELECT ?1, ?2, ?3, 'group_email_unscheduled', NULL, c.subject, json_object('campaign_id', c.id, 'sendAt', c.send_at)
           FROM email_campaigns c WHERE c.id = ?4 AND changes() = 1`,
      )
      .bind(auditId(), args.actor.id, args.actor.email, args.id),
    failRowsStatement(db, args.id, STOPPED_WORDS),
    readStatement(db, args.id),
  ])
  if (update?.meta.changes === 1) return { stopped: { notSent: rows?.meta.changes ?? 0 } }
  return refusalOf(((after?.results ?? []) as ReadRow[])[0] ?? null) ?? { lost: true }
}

// ── The five-minute run ──────────────────────────────────────────────────────

/** Whether a letter to chosen people waits for a time that has come: one indexed read, nothing written. */
export async function campaignDue(db: D1Database): Promise<boolean> {
  const row = await db.prepare(`SELECT 1 AS due FROM email_campaigns WHERE ${waitingSql()} AND send_at <= datetime('now') LIMIT 1`).first()
  return row !== null
}

/** A due letter as the phase reads it, with the person who gave its time and the person who typed its addresses. */
interface DueRow {
  id: string
  subject: string
  send_at: string
  total_recipients: number
  too_late: number
  member_id: string | null
  member_email: string | null
  member_role: string | null
  has_typed: number
  typer_id: string | null
  typer_role: string | null
}

/** Whether a member still passes requireMailer's rule: an LCA admin, or the President seat's holder. */
async function mayStillSend(db: D1Database, id: string, role: string): Promise<boolean> {
  const standing = await listMailerStanding(db, { id, role }, false)
  return standing === 'lca_admin' || standing === 'president'
}

/** Why waiting will not send the letter, in the order the header gives, or null when it may go. */
async function heldCause(db: D1Database, row: DueRow): Promise<CampaignHeldCause | null> {
  if (row.too_late === 1) return 'tooLate'
  if (!MAIL_LATER_ON) return 'laterOff'
  if (row.member_id === null || row.member_role === null) return 'schedulerGone'
  if (!(await mayStillSend(db, row.member_id, row.member_role))) return 'schedulerMayNotSend'
  if (row.has_typed === 1) {
    if (row.typer_id === null || row.typer_role === null) return 'typerGone'
    if (!(await mayStillSend(db, row.typer_id, row.typer_role))) return 'typerMayNotSend'
  }
  return null
}

/**
 * A hold: the letter ended with the reason, at the time read, and its activity row in the scheduler's name, or with no
 * actor and GONE_ACTOR as its label when that account is gone. Answers whether it took.
 */
async function hold(db: D1Database, row: DueRow, cause: CampaignHeldCause): Promise<boolean> {
  const reason = CAMPAIGN_HELD_WORDS[cause]
  const detail = { campaign_id: row.id, ...timeDetail(row.send_at), cause, reason }
  const [update] = await db.batch([
    endStatement(db, row.id, reason, { sendAt: row.send_at }),
    // changes() is the hold's own count, the statement just before this one in the batch's one transaction.
    db
      .prepare(
        `INSERT INTO admin_audit_log (id, actor_id, actor_email, actor_label, action, target_member_id, target_label, detail)
         SELECT ?1, m.id, m.email, CASE WHEN m.id IS NULL THEN ?5 END, 'group_email_held', NULL, ?2, ?3
           FROM (SELECT 1) AS one LEFT JOIN members m ON m.id = ?4
          WHERE changes() = 1`,
      )
      .bind(auditId(), row.subject, JSON.stringify(detail), row.member_id, GONE_ACTOR),
    failRowsStatement(db, row.id, reason),
  ])
  return update?.meta.changes === 1
}

/**
 * The start: the letter becomes 'sending', with group_email_sent in the scheduler's name, only when it still waits at
 * the time read; and in the same batch each untried row of a member takes the member's address as it is now, so an
 * address changed since the time was given is the one written to. A new address already on the letter's list keeps the
 * row as it was, so nobody gets the letter twice.
 */
async function start(db: D1Database, row: DueRow, actor: Actor): Promise<boolean> {
  const detail = { campaign_id: row.id, recipients: row.total_recipients, by: 'schedule', ...timeDetail(row.send_at) }
  const [update] = await db.batch([
    db.prepare(`UPDATE email_campaigns SET status = 'sending' WHERE id = ?1 AND ${waitingSql()} AND send_at = ?2`).bind(row.id, row.send_at),
    auditWhenChanged(db, actor, 'group_email_sent', row.subject, detail),
    db
      .prepare(
        `UPDATE email_campaign_recipients
            SET email = (SELECT m.email FROM members m WHERE m.id = email_campaign_recipients.member_id)
          WHERE campaign_id = ?1 AND status = 'pending' AND sending_at IS NULL AND member_id IS NOT NULL
            AND EXISTS (SELECT 1 FROM email_campaigns c WHERE c.id = ?1 AND c.status = 'sending')
            AND EXISTS (SELECT 1 FROM members m WHERE m.id = email_campaign_recipients.member_id AND m.email <> email_campaign_recipients.email)
            AND NOT EXISTS (SELECT 1 FROM email_campaign_recipients o JOIN members m ON m.id = email_campaign_recipients.member_id
                             WHERE o.campaign_id = ?1 AND o.id <> email_campaign_recipients.id AND lower(trim(o.email)) = lower(trim(m.email)))`,
      )
      .bind(row.id),
  ])
  return update?.meta.changes === 1
}

/** What the phase did, for the run's record, the worker's log and the tests. */
export interface CampaignLaterReport extends RunReport {
  started: string[]
  held: Array<{ id: string; cause: CampaignHeldCause }>
}

/**
 * The phase: up to DUE_PER_RUN due letters, oldest time first, each held or started and drained, as the header says.
 * Call only once campaignDue said yes, inside recordRun. A hold or a start that lost to a write made after the read
 * does nothing this run. `afterRead` runs between the read and the first hold or start, for the tests that make a write
 * land there.
 */
export async function sendDueCampaigns(env: CampaignEnv, hooks: { afterRead?: () => Promise<void> } = {}): Promise<CampaignLaterReport> {
  const db = env.DB
  const { results } = await db
    .prepare(
      `SELECT c.id, c.subject, c.send_at, c.total_recipients, (c.send_at < datetime('now', ?1)) AS too_late,
              k.id AS member_id, k.email AS member_email, k.role AS member_role,
              EXISTS (SELECT 1 FROM email_campaign_recipients r WHERE r.campaign_id = c.id AND r.member_id IS NULL) AS has_typed,
              t.id AS typer_id, t.role AS typer_role
         FROM email_campaigns c
         LEFT JOIN members k ON k.id = c.scheduled_by
         LEFT JOIN members t ON t.id = c.created_by
        WHERE ${waitingSql('c.')} AND c.send_at <= datetime('now')
        ORDER BY c.send_at, c.rowid
        LIMIT ?2`,
    )
    .bind(GIVE_UP_MODIFIER, DUE_PER_RUN)
    .all<DueRow>()
  await hooks.afterRead?.()

  const started: string[] = []
  const held: CampaignLaterReport['held'] = []
  for (const row of results ?? []) {
    const cause = await heldCause(db, row)
    if (cause) {
      if (await hold(db, row, cause)) held.push({ id: row.id, cause })
      continue
    }
    if (row.member_id === null || row.member_email === null) continue
    if (!(await start(db, row, { id: row.member_id, email: row.member_email }))) continue
    started.push(row.id)
    await drainCampaign(env, row.id)
  }

  const parts = [
    ...(started.length > 0 ? [`${started.length} scheduled group email${started.length === 1 ? '' : 's'} started.`] : []),
    ...(held.length > 0 ? [`${held.length} held, not sent.`] : []),
  ]
  return {
    outcome: held.length > 0 ? 'partial' : 'ok',
    detail: parts.length > 0 ? parts.join(' ') : 'No scheduled group email was due.',
    started,
    held,
  }
}
