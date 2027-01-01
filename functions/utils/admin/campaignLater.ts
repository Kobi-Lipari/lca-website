// functions/utils/admin/campaignLater.ts
//
// A letter to chosen people sent later (Group email, migration 0090), the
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
//   close. Giving a time and changing it are refused as the same email twice
//   by send now's own rule and words (repeatSql, repeatWords), a letter of
//   the same person's still waiting counting as an earlier send; the worker
//   does not ask again when it starts the letter. Each is one batch: the write, then its activity row only when
//   changes() = 1, so a write that changed nothing leaves no row. A change
//   requires the time read, so two changes cannot both land. A stop takes any
//   open, waiting letter, whatever its time now, and its activity row reads
//   the time from the row it stopped. A stopped letter is never sent.
// - The five-minute run (workers/daily-emails/src/index.ts). campaignDue is
//   one indexed read that writes nothing; only when it says yes does the run
//   call sendDueCampaigns inside recordRun. Each due letter is checked in
//   this order and held, with the reason in words and nothing sent, when:
//   more than GIVE_UP_HOURS past its time, time in which email was paused
//   not counted; sending later (MAIL_LATER_ON) is
//   now off; the account of the person who gave the time is gone, or that
//   person may no longer send one, by the rule requireListMailer asks of a
//   person who sends now since decision 110 (an LCA admin, the President
//   seat's holder, or, while MAIL_LISTS_ON is set, the Media manager seat's);
//   when it holds typed addresses, the person who typed them, its writer
//   (created_by), is gone or no longer an LCA admin or the President seat's
//   holder, the only people who may type addresses, as the newsletter judges
//   typed addresses by the person who added them (decision 91); nobody it was to go to is left; or
//   its start has thrown in three runs in a row (start_tries). A second
//   factor cannot be checked without a session, as the newsletter's worker
//   says too. A hold is final: one batch makes the row 'held' with the
//   reason and writes group_email_held in the scheduler's name, or, with
//   that account gone, with no actor and GONE_ACTOR as its label, as the
//   member delete leaves the rows of a deleted member. Then, as the
//   newsletter's worker tells of a held letter (groupEmailHeldEmail): the
//   scheduler, when the account is there, gets one email; and when the hold
//   is about who may send (WHO_MAY_SEND_CAUSES), so does each LCA admin and
//   the President seat's holder now (newsletterMailers with the list switch
//   off), nobody twice. A telling that throws leaves the hold final: the
//   letter counts as held, never failed or tried again, and everyone not
//   reached counts as not told.
// - Otherwise the letter goes. Its people are resolved now, exactly as Send
//   resolves them (pickedRecipients in ./campaigns), so each member's address
//   is the one they hold now. Then one batch marks the row 'sent' with the new
//   send's id, only while it still waits at the time read, and, only when it
//   did, writes the send, 'sending', as made by the letter's writer (so the
//   Media manager seat's holder sees their own letter's send, decision 109),
//   every recipient row (one statement, over json_each) and group_email_sent
//   in the scheduler's name. Two runs over
//   the same letter make one send: the second batch finds the row no longer
//   waiting and writes nothing. A run cut off before its batch has written
//   nothing, and the next run tries again. The phase sends no email of the
//   letter itself: the campaign sweep, the next phase of the same five-minute
//   run, sends it within its budget (functions/utils/mail/plan.ts), so the
//   phase adds only its own few queries to the run.
// - Each letter is tried on its own: one that throws is counted in
//   start_tries and the phase goes on to the next, so one bad letter never
//   blocks the rest; at three runs in a row it is held.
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
import { listMailerStanding, maySendNewsletter, newsletterMailers } from '../mail/listMailers'
import { MAIL_LATER_ON, MAIL_LISTS_ON } from '../mail/switches'
import { resolveSiteUrl } from '../site'
import type { RunReport } from './automations'
import { auditId } from './auditId'
import {
  SAME_EMAIL_MINUTES,
  SAME_GROUP_EMAIL_SENDING_WORDS,
  SAME_GROUP_EMAIL_WORDS,
  STOPPED_WORDS,
  pickedFilterJson,
  pickedRecipients,
  recipientRowId,
  type CampaignEnv,
} from './campaigns'
import { emailPaused } from '../siteSettingsRead'
import { giveUpModifier } from '../mail/emailPauses'

/** The phase's job in automation_runs, by the five-minute run's own naming. */
export const CAMPAIGN_LATER_JOB = 'five_minute:group_email_later'

/** The label of a hold's activity row whose scheduler's account is gone, as the Admin activity page names one. */
export const GONE_ACTOR = 'a deleted member'

/** How many due letters one five-minute run takes; the rest are the next run's. */
export const DUE_PER_RUN = 5

/**
 * SQL for a waiting letter more than GIVE_UP_HOURS past its time: the worker will only hold it, so Sent reads it as not
 * sent, with the too late words, whether or not the worker has run. `s` is the table's alias with its dot, and
 * `modifier` how far back its time may be, giveUpModifier's answer. Holds only constants and that modifier.
 */
export const staleScheduleSql = (s = '', modifier: string = GIVE_UP_MODIFIER): string => `(${s}status = 'waiting' AND ${s}send_at < datetime('now', '${modifier}'))`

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

/**
 * SQL for "this would be the same email twice", by send now's own rule (POST /api/admin/campaigns, PR 254): the person
 * `by` has a Group email (no list) with the same subject and words that is still sending, or that finished in the last
 * SAME_EMAIL_MINUTES minutes without failing for everyone; or, for a letter given a time, the same letter of theirs
 * waiting for its time, other than the one named `except`. `by`, `subject`, `body`, `minutes` and `except` are the
 * statement's own parameter names, such as "?8".
 */
const repeatSql = (p: { by: string; subject: string; body: string; minutes: string; except: string }): string =>
  `(EXISTS (SELECT 1 FROM email_campaigns WHERE created_by = ${p.by} AND list_id IS NULL AND subject = ${p.subject} AND body_html = ${p.body}
             AND (status = 'sending' OR (status = 'completed' AND created_at > datetime('now', ${p.minutes}))))
    OR EXISTS (SELECT 1 FROM email_campaign_schedules WHERE created_by = ${p.by} AND status = 'waiting' AND subject = ${p.subject}
                AND body_html = ${p.body} AND id <> ${p.except}))`

/**
 * Why a letter would be the same email twice, in send now's words, or null: still going out, already waiting, or just
 * sent. `except` is the letter itself when its time is being changed. One query.
 */
export async function repeatWords(db: D1Database, args: { by: string; subject: string; bodyHtml: string; except?: string }): Promise<string | null> {
  const row = await db
    .prepare(
      `SELECT EXISTS (SELECT 1 FROM email_campaigns WHERE created_by = ?1 AND list_id IS NULL AND subject = ?2 AND body_html = ?3 AND status = 'sending') AS sending,
              ${repeatSql({ by: '?1', subject: '?2', body: '?3', minutes: '?4', except: '?5' })} AS repeat`,
    )
    .bind(args.by, args.subject, args.bodyHtml, `-${SAME_EMAIL_MINUTES} minutes`, args.except ?? '')
    .first<{ sending: number; repeat: number }>()
  if (!row || row.repeat !== 1) return null
  // Send now's words: still going out, or else just sent, which a letter still waiting counts as.
  return row.sending === 1 ? SAME_GROUP_EMAIL_SENDING_WORDS : SAME_GROUP_EMAIL_WORDS
}

/**
 * The POST's one batch for a letter given a time: its row, waiting, written only when it is not the same email twice
 * (repeatSql), and group_email_scheduled only when the row was written.
 */
export function scheduleStatements(db: D1Database, letter: NewSchedule): D1PreparedStatement[] {
  return [
    db
      .prepare(
        `INSERT INTO email_campaign_schedules (id, subject, body_html, member_ids, extra_emails, total_recipients, send_at, scheduled_by, created_by)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8
          WHERE NOT ${repeatSql({ by: '?8', subject: '?2', body: '?3', minutes: '?9', except: '?1' })}`,
      )
      .bind(
        letter.id, letter.subject, letter.bodyHtml, JSON.stringify(letter.memberIds), JSON.stringify(letter.extras), letter.totalRecipients, letter.sendAt,
        letter.actor.id, `-${SAME_EMAIL_MINUTES} minutes`,
      ),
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
  body_html: string
  created_by: string | null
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
      `SELECT s.subject, s.body_html, s.created_by, s.send_at, k.full_name AS scheduled_by_name, s.scheduled_at, s.total_recipients, (s.status = 'waiting') AS waiting,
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
  /** The letter would now be the same email twice, by send now's rule (repeatWords); nothing was written. */
  | { repeat: string }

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
  // Judged for the person who wrote it, the one whose sends the rule reads; the changer when that account is gone.
  const repeat = await repeatWords(db, { by: before.created_by ?? args.actor.id, subject: before.subject, bodyHtml: before.body_html, except: args.id })
  if (repeat) return { repeat }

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
  // Paused in Site settings: a letter whose time has come waits, and goes at the first run after sends are back on.
  if (await emailPaused(db)) return false
  const row = await db.prepare(`SELECT 1 AS due FROM email_campaign_schedules WHERE status = 'waiting' AND send_at <= datetime('now') LIMIT 1`).first()
  return row !== null
}

/** A due letter as the phase reads it, with the person who gave its time and the person who wrote it. */
interface DueRow {
  id: string
  subject: string
  member_ids: string
  extra_emails: string
  send_at: string
  start_tries: number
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

/**
 * Whether the person who gave the time may still send a letter to chosen people, by requireListMailer's rule since
 * decision 110: an LCA admin, the President seat's holder, or, while MAIL_LISTS_ON is set, the Media manager seat's.
 */
async function schedulerMaySend(db: D1Database, id: string, role: string): Promise<boolean> {
  return maySendNewsletter(await listMailerStanding(db, { id, role }, MAIL_LISTS_ON))
}

/** Whether the person who typed a letter's addresses may still type them: an LCA admin, or the President seat's holder. */
async function mayStillType(db: D1Database, id: string, role: string): Promise<boolean> {
  const standing = await listMailerStanding(db, { id, role }, false)
  return standing === 'lca_admin' || standing === 'president'
}

/** Why the letter cannot go, before its people are read, in the order the header gives; or null. */
async function heldCause(db: D1Database, row: DueRow, extras: string[]): Promise<CampaignHeldCause | null> {
  if (row.too_late === 1) return 'tooLate'
  if (!MAIL_LATER_ON) return 'laterOff'
  if (row.member_id === null || row.member_role === null) return 'schedulerGone'
  if (!(await schedulerMaySend(db, row.member_id, row.member_role))) return 'schedulerMayNotSend'
  if (extras.length > 0) {
    if (row.typer_id === null || row.typer_role === null) return 'typerGone'
    if (!(await mayStillType(db, row.typer_id, row.typer_role))) return 'typerMayNotSend'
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

/** The holds about who may send, of which each LCA admin and the President seat's holder is told as well as the scheduler. */
export const WHO_MAY_SEND_CAUSES: ReadonlySet<CampaignHeldCause> = new Set(['schedulerGone', 'schedulerMayNotSend', 'typerGone', 'typerMayNotSend'])

/** How many runs in a row a letter's start may throw before it is held. */
export const START_TRIES = 3

/**
 * Tells of a held letter: the scheduler, when the account is there, and, for a hold about who may send, each LCA
 * admin and the President seat's holder now, each address once. Keeps its count in `tally` as it goes: `planned` the
 * people it means to tell, once known (the scheduler alone until the list is read), and `told` the emails that went,
 * so that a throw part way still leaves how many were not told.
 */
async function tellOfHold(env: CampaignEnv, row: DueRow, cause: CampaignHeldCause, tally: { planned: number; told: number }): Promise<void> {
  const base = {
    siteUrl: resolveSiteUrl(env),
    subject: row.subject,
    due: sendAtWords(row.send_at)?.when ?? row.send_at,
    reason: CAMPAIGN_HELD_WORDS[cause],
  }
  const seen = new Set<string>()
  const out: Array<{ to: string; who: 'scheduler' | 'mailer' }> = []
  const add = (to: string | null, who: 'scheduler' | 'mailer') => {
    const key = to?.trim().toLowerCase() ?? ''
    if (key === '' || seen.has(key)) return
    seen.add(key)
    out.push({ to: to as string, who })
  }
  add(row.member_email, 'scheduler')
  if (WHO_MAY_SEND_CAUSES.has(cause)) for (const mailer of await newsletterMailers(env.DB, false)) add(mailer.email, 'mailer')
  tally.planned = out.length
  for (const { to, who } of out) {
    if (await trySendEmail(env, { ...groupEmailHeldEmail({ ...base, to: who }), to })) tally.told++
  }
}

/**
 * The start: one batch that marks the letter 'sent' with the new send's id, only while it still waits at the time read,
 * and, only when that took, writes the send as made by its writer, every recipient row in one statement over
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
         SELECT ?1, s.subject, s.body_html, ?3, ?4, COALESCE(s.created_by, s.scheduled_by) FROM email_campaign_schedules s WHERE s.id = ?2 AND s.campaign_id = ?1`,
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
  /** The sends made, by their campaign ids, with how many people each goes to. */
  started: Array<{ campaignId: string; recipients: number }>
  held: Array<{ id: string; cause: CampaignHeldCause }>
  /** The letters whose start threw this run, by their ids; each is tried again next run, or held at START_TRIES. */
  failed: string[]
}

/** One more run whose start threw, counted on the letter while it still waits; answers the count, or null when it no longer waits. */
async function countFailedStart(db: D1Database, id: string): Promise<number | null> {
  const row = await db
    .prepare(`UPDATE email_campaign_schedules SET start_tries = start_tries + 1 WHERE id = ?1 AND status = 'waiting' RETURNING start_tries`)
    .bind(id)
    .first<{ start_tries: number }>()
  return row ? row.start_tries : null
}

/** One due letter: held, told of, or made a send for the sweep; answers what became of it. */
async function oneLetter(env: CampaignEnv, row: DueRow): Promise<
  | { held: CampaignHeldCause; told: number; notTold: number }
  | { started: string; recipients: number }
  | { lost: true }
> {
  const db = env.DB
  const memberIds = stringsOf(row.member_ids)
  const extras = stringsOf(row.extra_emails)
  let cause = row.start_tries >= START_TRIES ? 'notStarted' : await heldCause(db, row, extras)
  const recipients = cause ? [] : await pickedRecipients(db, memberIds, extras)
  if (!cause && recipients.length === 0) cause = 'nobody'
  if (cause) {
    if (!(await hold(db, row, cause))) return { lost: true }
    // The hold is final once it took: a tell that throws must not report the letter unfinished or tried again, so it
    // is caught here and everyone it had not reached counts as not told.
    const tally = { planned: row.member_email?.trim() ? 1 : 0, told: 0 }
    try {
      await tellOfHold(env, row, cause, tally)
    } catch (err) {
      // One plain line, naming no person and no address.
      console.warn('scheduled group email: a held letter could not be told of:', err instanceof Error ? err.message : String(err))
    }
    return { held: cause, told: tally.told, notTold: tally.planned - tally.told }
  }
  const campaignId = await start(db, row, recipients, memberIds.length, extras.length)
  return campaignId === null ? { lost: true } : { started: campaignId, recipients: recipients.length }
}

/**
 * The phase: up to DUE_PER_RUN due letters, oldest time first, each held or made a send, as the header says. Call only
 * once campaignDue said yes, inside recordRun, before the campaign sweep, which sends what this makes. A hold or a
 * start that lost to a write made after the read does nothing this run. A letter whose handling throws is counted and
 * left for the next run, and the phase goes on. `afterRead` runs between the read and the first letter, for the tests
 * that make a write land there. sentCount and failedCount count the emails telling of holds; detail gives counts only,
 * the sends made and how many people they go to, never a subject.
 */
export async function sendDueCampaigns(env: CampaignEnv, hooks: { afterRead?: () => Promise<void> } = {}): Promise<CampaignLaterReport> {
  const db = env.DB
  const { results } = await db
    .prepare(
      `SELECT s.id, s.subject, s.member_ids, s.extra_emails, s.send_at, s.start_tries, (s.send_at < datetime('now', ?1)) AS too_late,
              k.id AS member_id, k.email AS member_email, k.role AS member_role, t.id AS typer_id, t.role AS typer_role
         FROM email_campaign_schedules s
         LEFT JOIN members k ON k.id = s.scheduled_by
         LEFT JOIN members t ON t.id = s.created_by
        WHERE s.status = 'waiting' AND s.send_at <= datetime('now')
        ORDER BY s.send_at, s.rowid
        LIMIT ?2`,
    )
    .bind(await giveUpModifier(db), DUE_PER_RUN)
    .all<DueRow>()
  await hooks.afterRead?.()

  const report: CampaignLaterReport = { outcome: 'ok', started: [], held: [], failed: [] }
  let told = 0
  let notTold = 0
  for (const row of results ?? []) {
    try {
      const done = await oneLetter(env, row)
      if ('held' in done) {
        report.held.push({ id: row.id, cause: done.held })
        told += done.told
        notTold += done.notTold
      } else if ('started' in done) {
        report.started.push({ campaignId: done.started, recipients: done.recipients })
      }
    } catch (err) {
      report.failed.push(row.id)
      // One plain line, naming no person and no address; the count is what holds the letter at START_TRIES.
      console.warn('scheduled group email: a letter could not be handled this run:', err instanceof Error ? err.message : String(err))
      try {
        await countFailedStart(db, row.id)
      } catch {
        // The count could not be written either; the 6 hours' hold still ends the letter.
      }
    }
  }

  // Counts only: the run's record and the worker's log name no subject, no person and no address.
  const startedN = report.started.length
  const people = report.started.reduce((sum, s) => sum + s.recipients, 0)
  const parts = [
    ...(startedN > 0
      ? [`Started ${startedN} scheduled group email${startedN === 1 ? '' : 's'} to ${people} ${people === 1 ? 'person' : 'people'}.`]
      : []),
    ...(report.held.length > 0 ? [`${report.held.length} held, not sent.`] : []),
    ...(report.failed.length > 0 ? [`${report.failed.length} could not be handled and will be tried again.`] : []),
  ]
  return {
    ...report,
    outcome: report.held.length > 0 || report.failed.length > 0 ? 'partial' : 'ok',
    sentCount: told,
    failedCount: notTold,
    detail: parts.length > 0 ? parts.join(' ') : 'No scheduled group email was due.',
  }
}
