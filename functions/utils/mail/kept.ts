// functions/utils/mail/kept.ts
//
// Mail set off by a person's action is kept and tried again when the service
// turns it away for a passing reason: a registration's confirmation, a reply
// to a support message, a waitlist offer, the notes to the organizers, and
// the event reminders whose day would otherwise pass.
//
// sendKept sends once, as trySendEmail does. What came of it is read by
// classifyOnce in ./outcome, whatever the engine's switch says, since it is
// the rule under which nothing is sent twice: only an answer that proves the
// service did not take the email (sending too fast, the service unavailable,
// a fault in the key or the account's setup) is kept. Kept, the email is
// written to mail_retries as it was first tried, and the daily-emails
// worker's five-minute run (runKeptMail) sends it again, the same words to
// the same address, after a wait that grows (RETRY_WAITS_MIN).
//
// Any other failure is final at once: a verdict on the address (the
// do-not-send list, not a real address), a refusal another try would meet
// the same way, or an answer that does not say whether the email went (no
// answer, a 500, a 502, a 504), which is never tried again so it cannot
// arrive twice. A final failure, and a kept email still turned away after
// its last try, writes one activity row an LCA admin can read
// (email_not_sent), with the kind, the reason, the tries and the address
// with most of it hidden, never the subject. A verdict on the address
// writes nothing: addressRefused in ./outcome lets nothing store or tell
// that a mailbox is refused. A kept row is deleted once its email goes or
// finally fails, so no address stays.
//
// The stored words are sent as they were, even if what they say has moved
// since (an entry withdrawn, a spot taken) in the hours a row may wait.
//
// A run claims each row before its send. A claim older than CLAIM_LOST_MIN
// means a run stopped between its claim and its answer, so the email may
// have gone: it is never sent again, and is written down as not sent with
// the reason "unknown".

import { KEPT_KIND_WORDS, notSentDetail, type KeptKind, type NotSentReason } from '../../../domain/mail/keptMail'
import { auditId } from '../admin/auditId'
import { deliverOne, failureWords, type EmailEnv, type EmailMessage } from '../email'
import type { MailGate } from './gate'
import { addressRefused, classifyOnce } from './outcome'
import type { SendResult } from './send'
import { WORKERS_PLAN } from './switches'

/** The wait before each try after the first, in minutes: 5, then 15, then 45, then 120. Five sends at most. */
export const RETRY_WAITS_MIN = [5, 15, 45, 120] as const

/**
 * The most kept rows one five-minute run sends, so the run keeps its outside calls and queries for its other phases:
 * 10 on the paid plan, and 3 on the free plan, whose 50 queries the sweep after it counts on (./plan).
 */
export function keptPerRun(): number {
  return WORKERS_PLAN === 'free' ? 3 : 10
}

/** A claim older than this means its run stopped mid-send; the email may have gone and is never sent again. */
export const CLAIM_LOST_MIN = 15

/** The name an activity row of this file carries in place of a person's: the site sent the email, nobody pressed a button. */
export const SITE_ACTOR = 'the site'

/** What came of a send: sent, kept to be tried again, or not sent and written down. */
export type KeptOutcome = 'sent' | 'kept' | 'failed'

const MINUTE_MS = 60_000

const at = (ms: number) => new Date(ms).toISOString()

/**
 * Why a final failure did not go, from the seam's answer, or null for a verdict on the address (addressRefused in
 * ./outcome), which nothing may store or tell anyone about: such an email is not kept and not written down.
 */
export function notSentReason(result: Exclude<SendResult, { ok: true }>): NotSentReason | null {
  if (addressRefused(result)) return null
  if (classifyOnce(result) === 'later') return 'still_refused'
  const status = result.status
  if (result.noAnswer || status === 408 || (status !== undefined && status >= 500)) return 'unknown'
  return 'refused'
}

/** Sends one email through the seam and logs a failure as trySendEmail does. Never throws. */
export async function deliverLogged(env: EmailEnv, message: EmailMessage, gate?: MailGate): Promise<SendResult> {
  const result = await deliverOne(env, message, gate)
  if (!result.ok) console.warn(failureWords(result))
  return result
}

/**
 * Writes the activity row of an email that finally did not go: the kind of email, its reason and tries, and the address
 * with most of it hidden. Never the subject, which can carry a name or an address someone typed. Writes nothing for a
 * null reason, a verdict on the address. Never throws: the row is a record, not the send.
 */
export async function recordNotSent(
  db: D1Database,
  kind: KeptKind,
  message: { to: string },
  reason: NotSentReason | null,
  tries: number,
): Promise<void> {
  if (reason === null) return
  try {
    await db
      .prepare(
        `INSERT INTO admin_audit_log (id, actor_id, actor_email, actor_label, action, target_label, detail)
         VALUES (?, NULL, NULL, ?, 'email_not_sent', ?, ?)`,
      )
      .bind(
        auditId(),
        SITE_ACTOR,
        KEPT_KIND_WORDS[kind],
        JSON.stringify(notSentDetail(kind, message.to, reason, tries)),
      )
      .run()
  } catch (err) {
    console.warn(`email not sent, and its activity row was not written (${KEPT_KIND_WORDS[kind]}):`, err instanceof Error ? err.message : String(err))
  }
}

/**
 * Keeps an email the service turned away for a passing reason, after `tries` sends (0 for one kept unsent), to be sent
 * again after the wait those sends call for. Answers false when it could not be kept: no wait is left, or the write
 * failed.
 */
export async function keepForLater(env: Pick<EmailEnv, 'DB' | 'REPLY_TO_EMAIL'>, kind: KeptKind, message: EmailMessage, tries: number, now = Date.now()): Promise<boolean> {
  const wait = RETRY_WAITS_MIN[Math.max(tries, 1) - 1]
  if (wait === undefined) return false
  try {
    await env.DB
      .prepare(
        `INSERT INTO mail_retries (id, kind, to_address, reply_to, subject, html, body_text, tries, next_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        crypto.randomUUID(),
        kind,
        message.to,
        message.replyTo ?? env.REPLY_TO_EMAIL ?? null,
        message.subject,
        message.html,
        message.text ?? null,
        tries,
        at(now + wait * MINUTE_MS),
      )
      .run()
    return true
  } catch (err) {
    console.warn(`email could not be kept to try again (${KEPT_KIND_WORDS[kind]}):`, err instanceof Error ? err.message : String(err))
    return false
  }
}

/**
 * Sends one email set off by a person's action. Never throws. Sent the first time, nothing else happens. Turned away
 * for a passing reason, it is kept for the worker. Any other failure, or a kept email that could not be written, is
 * written down in the activity log.
 */
export async function sendKept(env: EmailEnv, kind: KeptKind, message: EmailMessage, gate?: MailGate): Promise<KeptOutcome> {
  const result = await deliverLogged(env, message, gate)
  if (result.ok) return 'sent'
  if (classifyOnce(result) === 'later' && (await keepForLater(env, kind, message, 1))) return 'kept'
  await recordNotSent(env.DB, kind, message, notSentReason(result), 1)
  return 'failed'
}

interface KeptRow {
  id: string
  kind: KeptKind
  to_address: string
  reply_to: string | null
  subject: string
  html: string
  body_text: string | null
  tries: number
  claimed_at: string | null
}

/** What one run did: emails sent, kept for another try, and not sent. */
export interface KeptRunReport {
  sent: number
  kept: number
  failed: number
}

/**
 * The worker's five-minute phase: one read of up to keptPerRun() rows whose time has come, oldest first. A row a
 * stopped run left claimed is written down as not sent and deleted, never sent. A row another run claimed just now is
 * left to it. Every other row is claimed before its send. Sent: the row goes. Turned away again for a passing reason:
 * back with its next wait, or written down and gone after the last. Any other answer: written down and gone. The run
 * stops at its first passing refusal, so the rest wait for the next run.
 */
export async function runKeptMail(env: EmailEnv, now = Date.now()): Promise<KeptRunReport> {
  const report: KeptRunReport = { sent: 0, kept: 0, failed: 0 }
  const due = await env.DB
    .prepare('SELECT * FROM mail_retries WHERE next_at <= ? ORDER BY next_at, id LIMIT ?')
    .bind(at(now), keptPerRun())
    .all<KeptRow>()
  const lostBefore = at(now - CLAIM_LOST_MIN * MINUTE_MS)
  for (const row of due.results ?? []) {
    if (row.claimed_at !== null) {
      if (row.claimed_at >= lostBefore) continue
      const gone = await env.DB.prepare('DELETE FROM mail_retries WHERE id = ? AND claimed_at = ?').bind(row.id, row.claimed_at).run()
      if (gone.meta.changes !== 1) continue
      // Its claimed send may have gone, so it counts.
      await recordNotSent(env.DB, row.kind, { to: row.to_address }, 'unknown', row.tries + 1)
      report.failed++
      continue
    }
    const claimedAt = at(now)
    const claim = await env.DB
      .prepare('UPDATE mail_retries SET claimed_at = ? WHERE id = ? AND claimed_at IS NULL AND tries = ? AND next_at <= ?')
      .bind(claimedAt, row.id, row.tries, at(now))
      .run()
    // Another run has the row, or sent it since this run read it and put it back to wait: this one does not send it.
    if (claim.meta.changes !== 1) continue
    const message: EmailMessage = {
      to: row.to_address,
      subject: row.subject,
      html: row.html,
      ...(row.body_text !== null ? { text: row.body_text } : {}),
      ...(row.reply_to !== null ? { replyTo: row.reply_to } : {}),
    }
    const tries = row.tries + 1
    const result = await deliverLogged(env, message)
    // Each write below names this run's claim, so a row another run has since swept is not touched.
    const mine = (sql: string, ...binds: unknown[]) => env.DB.prepare(sql).bind(...binds, row.id, claimedAt).run()
    if (result.ok) {
      await mine('DELETE FROM mail_retries WHERE id = ? AND claimed_at = ?')
      report.sent++
      continue
    }
    const wait = RETRY_WAITS_MIN[tries - 1]
    if (classifyOnce(result) === 'later' && wait !== undefined) {
      await mine('UPDATE mail_retries SET tries = ?, next_at = ?, claimed_at = NULL WHERE id = ? AND claimed_at = ?', tries, at(now + wait * MINUTE_MS))
      report.kept++
      // The service is pushing back: the rest wait for the next run.
      return report
    }
    await mine('DELETE FROM mail_retries WHERE id = ? AND claimed_at = ?')
    await recordNotSent(env.DB, row.kind, message, notSentReason(result), tries)
    report.failed++
  }
  return report
}
