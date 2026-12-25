// functions/utils/admin/campaigns.ts
//
// Group email's sender, and the LCA newsletter's (WS16). Today's path sends
// a campaign as it always has. Under the mail engine's rules
// (engineRulesOn() in ../mail/rules) every campaign takes the rules path
// instead, and a campaign that names a list (email_campaigns.list_id) takes
// it whatever the constants say: the row decides, so a revert of the change
// that switches the newsletter on, or a worker running this file whose
// deploy lags the site's, can never send the rest of a newsletter the old
// way, without its footer, its headers and its gate. A worker still on the
// code from before WS16 step 4 takes a campaign's rows by their status
// alone, so the newsletter is switched on only once the worker runs this
// file. Under the rules no message is sent twice: a row is marked just
// before its send and never claimed again once marked; an answer that does
// not prove the service refused the message is never tried again; and an
// answer that proves it (a throttle, an account on hold, a key fault) ends
// the run and puts the untried rows back. The sizes are ../mail/plan's, by
// the hosting plan.
import { LIST_SENDERS } from '../../../domain/mail/addresses'
import { centralDate, isEventFacts, isPast, storedFacts, type EventFacts } from '../../../domain/mail/eventFacts'
import { listFooterWords } from '../../../domain/mail/footer'
import { TOURNAMENTS_LIST_ID } from '../../../domain/mail/lists'
import { tooManyTypedWords } from '../../../domain/mail/typedAddresses'
import { tidyAddress } from '../../../domain/mail/pastedAddresses'
import { newsletterPlainText, renderNewsletter } from '../../../domain/mail/newsletterLayout'
import { holdsPicture } from '../../../domain/mail/letterPictures'
import { renderTournament } from '../../../domain/mail/tournamentLayout'
import { DEFAULT_FROM, DEFAULT_REPLY_TO } from '../email'
import { renderEmail, writtenBody } from '../emailLayout'
import { listMailParts } from '../mail/footer'
import { GATE_UNREAD_LOG, GateUnread, openGate, openLoopGate, type MailGate } from '../mail/gate'
import { requestCloseStatement, tellRequesters } from '../mail/announceClose'
import { letterEvent } from '../mail/eventFacts'
import { linkKeyCheck, MailLinkKeyMissing } from '../mail/links'
import { classifyOnce, classifyToday, configFault, type OutcomeKind } from '../mail/outcome'
import { SEND_INTERVAL_MS, sizes } from '../mail/plan'
import { engineRulesOn } from '../mail/rules'
import { deliver, GATE_UNREAD_WORDS, type MailHeader, type OutgoingMail, type SendResult } from '../mail/send'
import { MAIL_TOURNAMENTS_ON } from '../mail/switches'
import { resolveSiteUrl, type SiteEnv } from '../site'
import { EMAIL_ADDRESS } from '../../../domain/format/emailAddress'
import { emailPaused } from '../siteSettingsRead'

/**
 * The bindings the campaign send path needs.
 *
 * Same trick as EmailEnv in ./email: both the Pages Functions Env and the
 * cron Worker Env satisfy this structurally, so the sweep can live here and
 * be called from either side without the two learning about each other.
 * The two link keys are read for list mail only: the key its links are
 * signed with, and while it is being changed, the one before it. The two
 * keys of Amazon SES are read by its transport, once it sends.
 */
export interface CampaignEnv extends SiteEnv {
  DB: D1Database
  RESEND_API_KEY: string
  FROM_EMAIL?: string
  REPLY_TO_EMAIL?: string
  MAIL_LINK_SECRET?: string
  MAIL_LINK_SECRET_PREVIOUS?: string
  SES_ACCESS_KEY_ID?: string
  SES_SECRET_ACCESS_KEY?: string
}

export interface CampaignFilter {
  all?: boolean
  roles?: string[]
  /** Read only while CLUB_PAGES_ON is unset: players are not tied to clubs once the club pages are on (decision 19). */
  clubIds?: string[]
  membershipStatuses?: string[]
}

/**
 * Group email's refusal of a send that is not to people picked by hand (decision 107): no member groups are offered,
 * since a send to every member a filter matched was account mail with no unsubscribe. The newsletter goes to its list.
 */
export const PICKED_PEOPLE_ONLY = 'Group email sends only to people you add by name or by email address. To reach every member, send the LCA newsletter.'

export interface ResolvedRecipient {
  id: string
  email: string
  full_name: string
}

/**
 * One person for each address among the people picked by hand for Group email. A child's profile (family accounts)
 * carries its parent's email, so picking a parent and two children would otherwise send the household three copies.
 * Addresses are compared trimmed and in lower case, as the typed addresses are; for each address the row with no
 * guardian (the parent's own) is kept, or else the first row read (the database's order, not the order picked);
 * the kept rows stay in the order they were read. The send in functions/api/admin/campaigns.ts calls this once,
 * before the typed addresses are checked against the result. Group email's page counts one entry per address the
 * same way, so the number it shows is the number sent.
 */
export function onePickedPerAddress(rows: Array<ResolvedRecipient & { guardian_id?: string | null }>): ResolvedRecipient[] {
  const chosen = new Map<string, ResolvedRecipient & { guardian_id?: string | null }>()
  for (const r of rows) {
    const key = r.email.trim().toLowerCase()
    const held = chosen.get(key)
    if (!held || (held.guardian_id && !r.guardian_id)) chosen.set(key, r)
  }
  const kept = new Set([...chosen.values()].map((r) => r.id))
  return rows.filter((r) => kept.has(r.id)).map(({ id, email, full_name }) => ({ id, email, full_name }))
}

// ── Branded template ─────────────────────────────────────────────────────────
// Group email uses the same layout as every other email the site sends
// (utils/emailLayout). There's no fixed button: the admin's own message,
// including any links they add in the editor, is the body.

export function wrapBrandedEmail(
  env: SiteEnv,
  subject: string,
  bodyHtml: string,
  /** One person's footer on a list (listMailParts in ../mail/footer); without it the page is today's, byte for byte. */
  listFooter?: string,
): string {
  return renderEmail({
    siteUrl: resolveSiteUrl(env),
    heading: subject,
    // The letter is someone's own words and links: a long link breaks inside the message, not past a phone's edge.
    body: writtenBody(bodyHtml),
    ...(listFooter === undefined ? {} : { listFooter }),
  })
}

// ── Sending ───────────────────────────────────────────────────────────────────

/**
 * How many recipients the request path sends before handing off.
 *
 * Kept small on purpose. This work runs in waitUntil() on the admin request
 * that created the campaign, and waitUntil is the least durable place in the
 * system — the isolate can be evicted out from under it. At the pacing below
 * a full batch is about 16 seconds, so a modest campaign still finishes
 * before the admin has looked away, and anything larger is the sweep's.
 */
const REQUEST_PATH_BATCH = 40

/**
 * How many recipients one cron sweep sends.
 *
 * Much larger, because a scheduled invocation has real headroom and the
 * work is almost entirely waiting on the mail service rather than burning CPU. At 150
 * per five-minute run, a stalled send of any size the LCA actually has
 * finishes on the next sweep rather than trickling out over an hour.
 */
const SWEEP_BATCH = 150

/** A claim older than this is assumed to belong to a run that died. */
const CLAIM_TIMEOUT = '-15 minutes'

/**
 * Under the engine's rules, how long a run keeps sending on one claim: two thirds of CLAIM_TIMEOUT's 15 minutes, so a
 * run ends itself, its unmarked rows put back, before another run may take its claim, with 5 minutes left for the one
 * send in flight, hundreds of times a normal send's time, while a run that is only slow keeps most of its claim's life.
 */
const CLAIM_HELD_MS = 10 * 60_000

/** Transient failures are retried by later sweeps, but not forever. */
const MAX_ATTEMPTS = 3

/**
 * How long a Group email campaign may stay sending under the engine's rules: once it was made more than a day ago, the
 * sweep fails what it has left (GAVE_UP_WORDS) and closes it, so a send that cannot get through stops being tried.
 * This is the one bound on a stuck send under the rules: a later answer (a throttle, an account on hold) is about the
 * whole account, not the row, so no row is failed for how many times it was put back.
 */
const GIVE_UP_AFTER_MS = 24 * 60 * 60_000

/** Pacing between sends, stays comfortably under the mail service's rate limit; kept in ../mail/plan with the other group sends'. */
export { SEND_INTERVAL_MS }

type SendOutcome =
  | { ok: true }
  /** Worth another go later: rate limits, upstream 5xx, network errors. */
  | { ok: false; retryable: true; error: string; fromSes?: true }
  /** Will never succeed: malformed or rejected address, bad payload. */
  | { ok: false; retryable: false; error: string; fromSes?: true }

/**
 * Sends one campaign email through the mail seam, in the request shape Group
 * email has always sent, and reads the answer as this sender always has:
 * whether a failure is worth another try is classifyToday's rule in
 * ../mail/outcome, and the error keeps the words the recipients' error
 * column and the history show.
 */
async function sendOne(
  env: CampaignEnv,
  to: string,
  subject: string,
  html: string,
): Promise<SendOutcome> {
  // reply_to matters: the From address has no mailbox behind it, so
  // without it every reply to a group email was lost.
  const result = await deliver(env, {
    from: env.FROM_EMAIL ?? DEFAULT_FROM,
    to,
    replyTo: env.REPLY_TO_EMAIL ?? DEFAULT_REPLY_TO,
    subject,
    html,
    shape: 'campaign',
  })
  if (result.ok) return { ok: true }
  // A thrown fetch is a network problem, not a verdict on the address.
  if (result.noAnswer) return { ok: false, retryable: true, error: result.error }
  // Under the mail engine's rules a message can also reach no service, and then carries the seam's own words: the
  // gate's refusal is never tried again, while a gate that could not be read or a call the runtime refused waits for
  // another run.
  if (result.refused) return { ok: false, retryable: false, error: result.error }
  if (result.gateUnread || result.limitRefused) return { ok: false, retryable: true, error: result.error }
  // Amazon SES's answers, and a message for it on a deployment without its keys, carry their own words, which name the
  // service; only Resend's answers take today's form, word for word.
  if (result.fromSes || result.keyMissing) return { ok: false, retryable: classifyToday(result) === 'later', error: result.error, ...(result.fromSes ? { fromSes: true as const } : {}) }
  return {
    ok: false,
    retryable: classifyToday(result) === 'later',
    error: `Resend ${result.status}: ${result.error}`,
  }
}

/** Sends a single one-off email through the same branded template a real
 *  campaign uses, without touching the campaigns/recipients tables at all —
 *  used by the "send test email" tool so admins can check formatting before
 *  committing to a real send. Not tied to a member; any address works. */
export async function sendTestEmail(
  env: CampaignEnv,
  to: string,
  subject: string,
  bodyHtml: string,
): Promise<{ ok: true } | { ok: false; error: string; fromSes?: true }> {
  const html = wrapBrandedEmail(env, subject, bodyHtml)
  const result = await sendOne(env, to, subject, html)
  return result.ok ? { ok: true } : { ok: false, error: result.error, ...(result.fromSes ? { fromSes: true as const } : {}) }
}

export interface CampaignRunResult {
  /** Handed to Resend successfully on this run. */
  sent: number
  /** Given up on during this run. */
  failed: number
  /** Still pending afterwards — non-zero means a sweep should come back. */
  remaining: number
  /** True once the campaign has no pending recipients left. */
  done: boolean
}

interface ClaimedRecipient {
  id: string
  email: string
  attempts: number
  /** The recipient's mail contact, which a list campaign's links are signed for; null on Group email's rows. */
  contact_id: string | null
}

/**
 * Atomically takes ownership of up to `limit` pending recipients.
 *
 * This is the whole reason a sweep is safe to run alongside the original
 * send. D1 serializes writes, so the UPDATE either claims a row or finds it
 * already claimed — two runs can never come away holding the same recipient
 * and mail somebody twice. Rows whose claim has gone stale are fair game
 * again, which is what lets a killed run's batch be finished by someone else.
 * A row marked sending (sending_at, written under the engine's rules just
 * before its send) is never claimed again, by any run on either path:
 * today's path never marks a row, so it claims exactly what it always did.
 */
async function claimRecipients(
  db: D1Database,
  campaignId: string,
  limit: number,
): Promise<ClaimedRecipient[]> {
  const { results } = await db
    .prepare(
      `UPDATE email_campaign_recipients
          SET claimed_at = datetime('now'), attempts = attempts + 1
        WHERE id IN (
          SELECT id FROM email_campaign_recipients
           WHERE campaign_id = ?1
             AND status = 'pending'
             AND sending_at IS NULL
             AND (claimed_at IS NULL OR claimed_at <= datetime('now', ?2))
           ORDER BY rowid
           LIMIT ?3
        )
        RETURNING id, email, attempts, contact_id`,
    )
    .bind(campaignId, CLAIM_TIMEOUT, limit)
    .all<ClaimedRecipient>()
  return results ?? []
}

/** A campaign as a run reads it: what it says, and the list it goes out on, with the link key's check, for a list campaign. */
interface CampaignRow {
  subject: string
  body_html: string
  list_id: string | null
  filter_json: string | null
}

/** One run of a campaign as the sweep and the request path read it: CampaignRunResult, and whether the whole run must end. */
interface CampaignRun extends CampaignRunResult {
  /**
   * No more sends in this invocation: an answer that proves the service refused for now and that every send would meet
   * (a throttle, an account on hold, a key fault, the limit of outside calls), or the request path's deadline.
   */
  endRun: boolean
}

/**
 * Sends the next batch of pending recipients for a campaign.
 *
 * Deliberately does *not* try to finish the whole campaign in one call. It
 * claims a bounded batch, sends it, and reports what is left; the caller
 * decides whether to come back. Safe to call concurrently with itself — see
 * claimRecipients — and safe to call on a campaign with nothing outstanding,
 * which is what makes the cron sweep harmless when there is no work to do.
 * The batch is `limit` rows, or by default today's 40, and under the
 * engine's rules the request path's size of ../mail/plan.
 */
export async function processCampaign(
  env: CampaignEnv,
  campaignId: string,
  limit?: number,
): Promise<CampaignRunResult> {
  const { sent, failed, remaining, done } = await runCampaign(env, campaignId, limit)
  return { sent, failed, remaining, done }
}

/**
 * One batch of a campaign, on the path its row and the rules decide: a campaign that names a list, or any campaign
 * under the engine's rules, takes the rules path below; any other takes today's, statement for statement as before.
 */
async function runCampaign(
  env: CampaignEnv,
  campaignId: string,
  limit?: number,
  deadline?: number,
): Promise<CampaignRun> {
  const db = env.DB

  const campaign = await db
    .prepare(`SELECT subject, body_html, list_id, filter_json FROM email_campaigns WHERE id = ?`)
    .bind(campaignId)
    .first<CampaignRow>()

  if (!campaign) return { sent: 0, failed: 0, remaining: 0, done: true, endRun: false }

  // While Site settings pause all newsletter and group email, nothing is claimed or sent: every row waits, pending,
  // for the first run after sends are turned back on.
  if (await emailPaused(db)) {
    const left = await db
      .prepare(`SELECT COUNT(*) AS n FROM email_campaign_recipients WHERE campaign_id = ? AND status = 'pending'`)
      .bind(campaignId)
      .first<{ n: number }>()
    return { sent: 0, failed: 0, remaining: left?.n ?? 0, done: false, endRun: true }
  }

  // The row decides: a list campaign is sent only under the rules, whatever MAIL_LISTS_ON says.
  if (campaign.list_id != null || engineRulesOn()) {
    return runUnderRules(env, campaignId, campaign, limit ?? sizes().requestBatch, deadline)
  }

  const html = wrapBrandedEmail(env, campaign.subject, campaign.body_html)
  const claimed = await claimRecipients(db, campaignId, limit ?? REQUEST_PATH_BATCH)

  let sent = 0
  let failed = 0

  for (const [index, recipient] of claimed.entries()) {
    // Pace between sends, not before the first — an idle wait on a
    // one-recipient batch is pure latency.
    if (index > 0) await new Promise((r) => setTimeout(r, SEND_INTERVAL_MS))

    const result = await sendOne(env, recipient.email, campaign.subject, html)

    if (result.ok) {
      sent++
      await db.batch([
        db
          .prepare(`UPDATE email_campaign_recipients SET status = 'sent', sent_at = datetime('now'), error = NULL WHERE id = ?`)
          .bind(recipient.id),
        db
          .prepare(`UPDATE email_campaigns SET sent_count = sent_count + 1 WHERE id = ?`)
          .bind(campaignId),
      ])
      continue
    }

    if (result.retryable && recipient.attempts < MAX_ATTEMPTS) {
      // Stays pending and goes back in the pool. The error is recorded so a
      // campaign that is quietly struggling is visible before it gives up.
      await db
        .prepare(`UPDATE email_campaign_recipients SET claimed_at = NULL, error = ? WHERE id = ?`)
        .bind(result.error, recipient.id)
        .run()
      continue
    }

    failed++
    await db.batch([
      db
        .prepare(`UPDATE email_campaign_recipients SET status = 'failed', error = ? WHERE id = ?`)
        .bind(result.error, recipient.id),
      db
        .prepare(`UPDATE email_campaigns SET failed_count = failed_count + 1 WHERE id = ?`)
        .bind(campaignId),
    ])
  }

  const remaining = await remainingAfterRun(env, campaignId)
  return { sent, failed, remaining, done: remaining === 0, endRun: false }
}

/**
 * What a campaign has left after a run, and its close once nothing is: one statement when something is left, and when
 * nothing is, one batch that closes it and, since change F, the request it was sent for (requestCloseStatement), even when
 * a stop closed the campaign first and this run's rows were the last in flight; then the requester's one email.
 */
async function remainingAfterRun(env: CampaignEnv, campaignId: string): Promise<number> {
  const db = env.DB
  const remainingRow = await db
    .prepare(`SELECT COUNT(*) as count FROM email_campaign_recipients WHERE campaign_id = ? AND status = 'pending'`)
    .bind(campaignId)
    .first<{ count: number }>()
  const remaining = remainingRow?.count ?? 0

  if (remaining === 0) {
    // A campaign where every single send failed is not "completed" in any
    // sense the admin cares about, and the schema already has a status for
    // it. Guarding on status = 'sending' keeps this idempotent, so a sweep
    // arriving late cannot reopen or relabel a finished campaign.
    const [, requests] = await db.batch([
      db
        .prepare(
          `UPDATE email_campaigns
              SET status = CASE
                    WHEN sent_count = 0 AND failed_count > 0 THEN 'failed'
                    ELSE 'completed'
                  END,
                  completed_at = datetime('now')
            WHERE id = ? AND status = 'sending'`,
        )
        .bind(campaignId),
      // Change F: in the same batch, the request this campaign was sent for takes its count, once.
      requestCloseStatement(db, campaignId),
    ])
    await tellRequesters(env, requests)
  }

  return remaining
}

// ── Under the engine's rules ─────────────────────────────────────────────────
//
// The words below go into a recipient's error column, which Group email's
// history shows. None of them names an address.

/** A row written off because its run died between its mark and its outcome: the service may have the message. */
export const WRITTEN_OFF_WORDS = 'Not sent again: the mail service may have taken it, and a second try could send it twice.'

/** A row whose request had no answer, which is never tried again. */
export const NO_CLEAR_ANSWER_WORDS = 'No clear answer from the mail service; not sent again so it cannot arrive twice.'

/** On the next row of a list campaign whose deployment holds another link key than the one the campaign was made with. */
export const LINK_KEY_DIFFERS_WORDS = 'Not sent yet: the link key on this deployment is not the one this email was made with.'

/** On the next row of a list campaign on a deployment with no link key, and on a row the service refused for its key. */
export const MAIL_KEY_MISSING_WORDS = 'Not sent yet: the mail key is missing on this deployment.'

/** On the next row of a list campaign whose list this deployment holds no sender or no footer words for. */
export const NO_LIST_SENDER_WORDS = 'Not sent yet: this deployment has no sender for this list.'

/** A list row with no contact to sign its links for, which the list's own send never writes. */
export const NO_LINK_WORDS = 'Not sent: no unsubscribe link could be made for this address.'

/**
 * The words of a stopped newsletter's row that was not sent, counted in failed_count: each untried row the stop fails
 * (stopListCampaign in ../mail/lists, which gives the words under the same name), and, since WS16 step 7, a row a run
 * puts back on a send the stop has closed. They live here, since the daily-emails worker runs this file and never
 * reaches that one.
 */
export const STOPPED_WORDS = 'Not sent: the send was stopped.'

/** On each row a Group email campaign still had to send when the sweep gave it up, a day after it was made. */
export const GAVE_UP_WORDS = 'Not sent: it could not be sent within a day.'

/**
 * The 409 of POST /api/admin/campaigns for a second press: the same person sent a Group email with the same subject and
 * words in the last 10 minutes, and it has finished, not failed for everyone.
 */
export const SAME_GROUP_EMAIL_WORDS = 'This email was just sent. Wait 10 minutes to send it again, or change it.'

/** The same 409, when the same person's Group email with the same subject and words is still going out. */
export const SAME_GROUP_EMAIL_SENDING_WORDS = 'This email is still going out. Wait for it to finish, or change it.'

/** How long a second press of the same Group email by the same person is refused, beside while the first is sending. */
export const SAME_EMAIL_MINUTES = 10

/**
 * The 409 of a stop while the mail engine's rules are off: the old path does not mark a row before its send, so a stop
 * could not keep a row it had already taken from going.
 */
export const STOP_NEEDS_RULES_WORDS = 'Group email cannot be stopped on this site while the new mail rules are off.'

/** The 409 of a stop for a Group email campaign that is not sending. */
export const NOT_SENDING_WORDS = 'This email is not sending now, so there is nothing to stop.'

/**
 * The most addresses one Group email may be sent to by typing them in. The newsletter's Send and schedule pass their
 * own, NEWSLETTER_MAX_EXTRA_EMAILS in domain/mail/typedAddresses.ts.
 */
export const MAX_EXTRA_EMAILS = 200

/**
 * Addresses typed in by hand, as Group email takes them (POST /api/admin/campaigns) and the newsletter's Send since
 * decision 85: each tidied as a pasted address is (tidyAddress: trimmed, lowercased, the brackets and quotes around
 * it and the comma after it taken off), empties dropped, once each. Answers them, or the words of the 400 for more
 * than `max` (Group email's MAX_EXTRA_EMAILS unless given) or for text that is no address, naming at most three.
 */
export function typedAddresses(raw: readonly string[] | undefined, max: number = MAX_EXTRA_EMAILS): { extras: string[] } | { error: string } {
  const extras = [...new Set((raw ?? []).map(tidyAddress).filter(Boolean))]
  if (extras.length > max) return { error: tooManyTypedWords(max) }
  const invalid = extras.filter((e) => !EMAIL_ADDRESS.test(e))
  if (invalid.length > 0) return { error: `Not a valid email address: ${invalid.slice(0, 3).join(', ')}` }
  return { extras }
}

/** A person a letter to chosen people goes to: a member picked by hand, or an address typed in, with no account. */
export type PickedRecipient = ResolvedRecipient | { id: null; email: string; full_name: string }

/** How many picked members one statement reads, under D1's 100 bound values. */
const PICKED_CHUNK = 90

/**
 * The people a letter to chosen people goes to, resolved as Send resolves them (POST /api/admin/campaigns): each member
 * picked by hand who still has an account, by id, read in chunks, one for each address (onePickedPerAddress, so a
 * family gets one copy); then each typed address (already through
 * typedAddresses), skipped when it already belongs to someone on the list, so nobody is emailed twice. The
 * scheduled-jobs worker resolves a letter given a time the same way, through this, when its time comes, so a member's
 * address is the one they hold then.
 *
 * A typed address that is a member's own (members.email, case blind) is that member: their row carries their id, so it
 * is linked as a pick is and goes with the account, and a member both picked and typed is on the list once. Since the
 * Email page's people picker finds members by name alone and never sees an address, it cannot make that match itself.
 */
export async function pickedRecipients(db: D1Database, memberIds: readonly string[], extras: readonly string[]): Promise<PickedRecipient[]> {
  let rows: Array<ResolvedRecipient & { guardian_id: string | null }> = []
  const picked = [...new Set(memberIds)]
  for (let i = 0; i < picked.length; i += PICKED_CHUNK) {
    const chunk = picked.slice(i, i + PICKED_CHUNK)
    const { results } = await db
      .prepare(`SELECT id, email, full_name, guardian_id FROM members WHERE id IN (${chunk.map(() => '?').join(', ')})`)
      .bind(...chunk)
      .all<ResolvedRecipient & { guardian_id: string | null }>()
    rows = [...rows, ...(results ?? [])]
  }
  // One copy for each household: a child's profile carries its parent's address (onePickedPerAddress).
  const recipients: PickedRecipient[] = onePickedPerAddress(rows)
  const onList = new Set(recipients.map((r) => r.email.trim().toLowerCase()))
  const pickedIds = new Set(recipients.map((r) => r.id))
  // The members whose own address was typed, read in chunks by the address, lowercased as typedAddresses gives it. A
  // household's address is the parent's and its children's alike, so the parent's own row (no guardian) stands for it,
  // as onePickedPerAddress keeps it.
  const typedLeft = [...new Set(extras)].filter((email) => !onList.has(email))
  const owners = new Map<string, ResolvedRecipient & { guardian_id: string | null }>()
  for (let i = 0; i < typedLeft.length; i += PICKED_CHUNK) {
    const chunk = typedLeft.slice(i, i + PICKED_CHUNK)
    const { results } = await db
      .prepare(`SELECT id, email, full_name, guardian_id FROM members WHERE LOWER(email) IN (${chunk.map(() => '?').join(', ')}) ORDER BY id`)
      .bind(...chunk)
      .all<ResolvedRecipient & { guardian_id: string | null }>()
    for (const row of results ?? []) {
      const key = row.email.trim().toLowerCase()
      const held = owners.get(key)
      if (!held || (held.guardian_id && !row.guardian_id)) owners.set(key, row)
    }
  }
  for (const email of extras) {
    if (onList.has(email)) continue
    onList.add(email)
    const owner = owners.get(email)
    if (owner) {
      if (pickedIds.has(owner.id)) continue
      pickedIds.add(owner.id)
      recipients.push({ id: owner.id, email: owner.email, full_name: owner.full_name })
    } else {
      recipients.push({ id: null, email, full_name: email })
    }
  }
  return recipients
}

/**
 * The filter_json a letter to chosen people keeps: a record of how the people were chosen, in the shape the history has
 * always stored, picked by hand and none taken off a filter.
 */
export const pickedFilterJson = (picked: number, typed: number): string =>
  JSON.stringify({ excludedCount: 0, manuallyAddedCount: picked, onlySelected: true, typedInCount: typed })

/** A recipient row's id, as Send has always written it: the member's id, or "ext-" and the row's place in the list. */
export const recipientRowId = (campaignId: string, recipient: PickedRecipient, index: number): string =>
  `rcpt-${campaignId}-${recipient.id ?? `ext-${index}`}`

/** A list send made in a look this deployment cannot draw (lookOf answers 'unknown'): nothing is sent until it can. */
export const LOOK_UNKNOWN_WORDS = "Not sent yet: this deployment cannot draw this email's look."

/**
 * On the next row of any campaign on LCA tournament email while MAIL_TOURNAMENTS_ON is off (WS16 part 3, change C): it
 * stays pending, and goes once the switch is on.
 */
export const TOURNAMENTS_OFF_WORDS = 'Not sent yet: LCA tournament email is not switched on.'

/** On the next row of a campaign on LCA tournament email in any look but the tournament announcement's (change C). */
export const TOURNAMENT_LIST_LOOK_WORDS = 'Not sent: LCA tournament email sends only announcements started from an event.'

/** On the next row of a campaign in the tournament announcement's look on any other list (change C). */
export const TOURNAMENT_LOOK_ELSEWHERE_WORDS = 'Not sent: a tournament announcement goes on LCA tournament email alone.'

/**
 * On every row of an announcement still to go once its event's last day is before today's Central day (change C):
 * the campaign ends there, nothing more sent, so one held while the switch was off never goes out stale.
 */
export const EVENT_OVER_WORDS = 'Not sent: the event is over, so nothing more is sent for this announcement.'

/**
 * The words a failure is recorded with under the rules. An answer that reached no service carries the seam's own words
 * (a refusal's, list mail held back while Resend sends or while the gate cannot be read, a call the runtime would not
 * make, a message for Amazon SES on a deployment without its keys); a request with no answer, NO_CLEAR_ANSWER_WORDS;
 * an answer from Amazon SES, its own words, which name the service, its status and its code; for Resend, a refusal of
 * the key, MAIL_KEY_MISSING_WORDS; and any other refusal by Resend, its status and its words, as today's
 * "Resend <status>: <body>".
 */
export function wordsUnderRules(result: Exclude<SendResult, { ok: true }>): string {
  if (result.refused || result.gateUnread || result.waitForSes || result.limitRefused || result.keyMissing) return result.error
  if (result.noAnswer) return NO_CLEAR_ANSWER_WORDS
  if (result.fromSes) return result.error
  if (configFault(result)) return MAIL_KEY_MISSING_WORDS
  return result.status === undefined ? result.error : `Resend ${result.status}: ${result.error}`
}

/** The parts of one email on an LCA list for one person, as the seam takes them. */
export interface ListMessage {
  /** The list's own From address and display name, from LIST_SENDERS in domain/mail/addresses.ts. */
  from: string
  fromName: string
  /** Where replies go, as for Group email: REPLY_TO_EMAIL or DEFAULT_REPLY_TO. */
  replyTo: string
  /** List-Unsubscribe, then List-Unsubscribe-Post. */
  headers: MailHeader[]
  /** The page, with the person's own footer under the message. */
  html: string
  /**
   * The plain part: only for a newsletter letter that holds a picture, where each picture is named by its alt text
   * (newsletterPlainText); every other email goes as it always did, with no plain part.
   */
  text?: string
}

/**
 * One person's email on an LCA list: the list's sender, the page with the person's footer, and the two one-click
 * headers (listMailParts in ../mail/footer), which sign the person's two links. Throws MailLinkKeyMissing without the
 * link key, and an Error for a list with no sender or no footer words, or a contact no link can name. The page is
 * drawn in the look given: the navy newsletter's, the tournament announcement's (change C), or with none, Group
 * email's as it always was.
 */
export async function listMessage(
  env: CampaignEnv,
  args: { listId: string; contactId: string; subject: string; bodyHtml: string; look?: ListLook },
): Promise<ListMessage> {
  const sender = LIST_SENDERS[args.listId]
  if (!sender) throw new Error('No sender is written for this list.')
  const parts = await listMailParts(env, { contactId: args.contactId, listId: args.listId })
  const look = args.look
  const siteUrl = resolveSiteUrl(env)
  const base = { subject: args.subject, preheader: look?.preheader, bodyHtml: args.bodyHtml, footerHtml: parts.footerHtml }
  const text =
    look?.look === 'navy' && holdsPicture(args.bodyHtml)
      ? newsletterPlainText({ month: look.month, bodyHtml: args.bodyHtml, footerHtml: parts.footerHtml, logo: look.logo === true })
      : undefined
  return {
    from: sender.from,
    fromName: sender.name,
    replyTo: env.REPLY_TO_EMAIL ?? DEFAULT_REPLY_TO,
    headers: parts.headers,
    ...(text !== undefined ? { text } : {}),
    html:
      look?.look === 'tournament'
        ? renderTournament({ siteUrl, ...base, clubName: look.clubName, facts: look.facts })
        : look?.look === 'navy'
          ? renderNewsletter({ siteUrl, month: look.month, ...base, ...(look.logo === true ? { logo: true } : {}) })
          : wrapBrandedEmail(env, args.subject, args.bodyHtml, parts.footerHtml),
  }
}

/**
 * The look a list send made from the newsletter's own page is drawn in: the navy newsletter, its month and preview line,
 * and the official logo at the letter's end when the look holds 'logo' true (migration 0086): a letter shows it unless a
 * person turned it off. A send made before the logo existed holds no such key, and finishes as it started.
 */
export interface NavyLook {
  look: 'navy'
  month: string
  preheader: string
  logo?: true
}

/**
 * A club tournament announcement's look (change C): its preview line, the club's name as the mark read it from clubs
 * (none for one of LCA's own events), and the event's facts as the mark froze them.
 */
export interface TournamentLook {
  look: 'tournament'
  preheader: string
  clubName: string | null
  facts: EventFacts
}

/** The looks a list send can be drawn in, each tagged with its name. */
export type ListLook = NavyLook | TournamentLook

/**
 * The tournament look from its three parts, or null when they cannot be drawn: the preview line is text; the club is a
 * name or none; the facts pass isEventFacts; and the club is none exactly when the facts name no club, so an
 * announcement for a club is never drawn as LCA's, nor the other way.
 */
export function tournamentLook(preheader: unknown, club: unknown, event: unknown): TournamentLook | null {
  if (typeof preheader !== 'string' || (club !== null && typeof club !== 'string') || !isEventFacts(event)) return null
  if ((club === null) !== (event.clubId === null)) return null
  return { look: 'tournament', preheader, clubName: club, facts: event }
}

/**
 * The look a list campaign was made in (filter_json's look): null when it names none, as for every send made from
 * Group email; the navy look with its month and preview line; the tournament look with its preview line, club and
 * facts (change C); or 'unknown' for anything else with a look, a tournament look whose parts tournamentLook refuses
 * among it, which listFault stops before anything is sent. A filter that does not parse names no look.
 */
export function lookOf(filterJson: string | null): ListLook | null | 'unknown' {
  let filter: { look?: unknown; month?: unknown; preheader?: unknown; logo?: unknown; club?: unknown; event?: unknown } | null
  try {
    filter = JSON.parse(filterJson ?? 'null') as typeof filter
  } catch {
    return null
  }
  if (filter === null || typeof filter !== 'object' || !('look' in filter)) return null
  if (filter.look === 'navy' && typeof filter.month === 'string' && typeof filter.preheader === 'string') {
    return { look: 'navy', month: filter.month, preheader: filter.preheader, ...(filter.logo === true ? { logo: true as const } : {}) }
  }
  if (filter.look === 'tournament' && 'club' in filter) return tournamentLook(filter.preheader, filter.club, filter.event) ?? 'unknown'
  return 'unknown'
}

/**
 * The look a list's open letter is drawn in before it is marked, for the page's test and both size checks (send now
 * and the scheduled-jobs worker), so the size checked is the size sent: the navy look for any list but LCA tournament
 * email; for it, the tournament look from the letter's stored facts and its club's name read now from clubs by the
 * letter's club_id, the lookup the mark makes, never the facts' own copy of the name. When it cannot be drawn, the
 * announcement's cause that says why: no event or no stored facts ('noEvent'); stored facts isEventFacts refuses
 * ('eventUnusable'); or a club that does not match the facts ('noClub'). Send now and the worker ask change B's
 * announcementState first, which already answers each of these (a deleted club empties club_id, so it reads as noClub
 * there), so only the test send meets them here; a club_id set beside facts that name no club is the one case left,
 * which no Start writes.
 */
export async function letterLook(
  db: D1Database,
  listId: string,
  letter: { id: string; monthLabel: string; preheader: string; logo?: boolean },
  // logo: false only for a letter a person turned the official logo off for; left out or true, the newsletter shows it.
): Promise<{ look: ListLook } | { fault: 'noEvent' | 'eventUnusable' | 'noClub' }> {
  if (listId !== TOURNAMENTS_LIST_ID) {
    return { look: { look: 'navy', month: letter.monthLabel, preheader: letter.preheader, ...(letter.logo !== false ? { logo: true as const } : {}) } }
  }
  const row = await letterEvent(db, listId, letter.id)
  const stored = storedFacts(row?.event_json)
  if (!row || stored === null) return { fault: 'noEvent' }
  if (!isEventFacts(stored)) return { fault: 'eventUnusable' }
  const look = tournamentLook(letter.preheader, row.club_name, stored)
  return look ? { look } : { fault: 'noClub' }
}

/** The link key's check a list campaign was made with (filter_json's linkCheck), or null when it holds none. */
function linkCheckOf(filterJson: string | null): string | null {
  try {
    const filter = JSON.parse(filterJson ?? 'null') as { linkCheck?: unknown } | null
    return typeof filter?.linkCheck === 'string' ? filter.linkCheck : null
  } catch {
    return null
  }
}

/** Why a list campaign is not sent this run: held in words on its next row, or, with `end`, ended with its rows failed. */
interface ListFault {
  words: string
  end?: true
}

/**
 * Why this deployment cannot send a list campaign, in the words its history shows, or null when it can. First, since
 * change C, an announcement whose event is over by today's Central day, whatever the switch: it ends, nothing more sent
 * (EVENT_OVER_WORDS). Then the switch: any campaign on LCA tournament email while MAIL_TOURNAMENTS_ON is off, however it reached the
 * table, stays pending. Then, whatever the switch, the list and the look must match: LCA tournament email sends only
 * the tournament look, and the tournament look goes on no other list, so neither Group email nor a test can send a
 * plain email on that list. Then the list needs its sender and its footer words here, and this deployment's link key,
 * or the key before it while the key is being changed, must be the one the campaign was made with. A worker whose only
 * key was typed differently from the site's sends nothing. The match on the key before is safe only when a key change
 * sets the site's two keys first and the worker's after: every link is signed under this deployment's MAIL_LINK_SECRET
 * (listMailParts in ../mail/footer), never under the key before, so the site must already read that key. A worker given
 * the new key first, or a new key typed differently beside the right key before, would sign links that do not open for
 * a campaign made under the old key. Last, a look this deployment cannot draw.
 */
async function listFault(env: CampaignEnv, listId: string, filterJson: string | null): Promise<ListFault | null> {
  const onTournaments = listId === TOURNAMENTS_LIST_ID
  const look = lookOf(filterJson)
  if (onTournaments && look !== null && look !== 'unknown' && look.look === 'tournament' && isPast(look.facts.endDate, centralDate(Date.now()))) {
    return { words: EVENT_OVER_WORDS, end: true }
  }
  const held = (words: string): ListFault => ({ words })
  if (onTournaments && !MAIL_TOURNAMENTS_ON) return held(TOURNAMENTS_OFF_WORDS)
  if (look !== 'unknown') {
    const tournament = look?.look === 'tournament'
    if (onTournaments && !tournament) return held(TOURNAMENT_LIST_LOOK_WORDS)
    if (!onTournaments && tournament) return held(TOURNAMENT_LOOK_ELSEWHERE_WORDS)
  }
  if (!LIST_SENDERS[listId] || !listFooterWords(listId)) return held(NO_LIST_SENDER_WORDS)
  const key = await linkKeyFault(env, linkCheckOf(filterJson))
  if (key === 'missing') return held(MAIL_KEY_MISSING_WORDS)
  if (key === 'differs') return held(LINK_KEY_DIFFERS_WORDS)
  return look === 'unknown' ? held(LOOK_UNKNOWN_WORDS) : null
}

/**
 * The two statements that end a campaign whose event is over (change C): every row still pending and not marked is
 * failed with `words` and counted in failed_count, so the run finds nothing left and the campaign is closed. A row
 * marked sending is left to its run or to the write-off.
 */
function endUntried(db: D1Database, campaignId: string, words: string): D1PreparedStatement[] {
  const untried = `campaign_id = ?1 AND status = 'pending' AND sending_at IS NULL`
  return [
    db
      .prepare(`UPDATE email_campaigns SET failed_count = failed_count + (SELECT COUNT(*) FROM email_campaign_recipients WHERE ${untried}) WHERE id = ?1`)
      .bind(campaignId),
    db.prepare(`UPDATE email_campaign_recipients SET status = 'failed', error = ?2 WHERE ${untried}`).bind(campaignId, words),
  ]
}

/**
 * Whether this deployment's link key fits a send made with the key check `made`, as listFault asks it of a campaign
 * and the scheduled-jobs worker of a scheduled letter's link_check (ws16-sending-next.md, rule 18): 'missing' with no
 * key here, 'differs' when neither this deployment's key nor, while the key is being changed, the key before it is the
 * one `made` names (or `made` is null), and null when one is.
 */
export async function linkKeyFault(env: CampaignEnv, made: string | null): Promise<'missing' | 'differs' | null> {
  let current: string
  try {
    current = await linkKeyCheck(env.MAIL_LINK_SECRET)
  } catch (err) {
    if (err instanceof MailLinkKeyMissing) return 'missing'
    throw err
  }
  const keyFits = made !== null && (made === current || (!!env.MAIL_LINK_SECRET_PREVIOUS && made === (await linkKeyCheck(env.MAIL_LINK_SECRET_PREVIOUS))))
  return keyFits ? null : 'differs'
}

/** A stand-in contact id, as long as every real one (32 hex characters), so an email is measured as anyone's would be. */
const MEASURE_CONTACT = '0'.repeat(32)

/**
 * The size in UTF-8 bytes of a letter from the newsletter's own page as one person's email, drawn as listMessage draws
 * it for the send, in the look given (letterLook: the navy look, or since change C the tournament look for an
 * announcement), with a footer signed for a stand-in contact; no contact is written. The page's Send
 * (functions/api/admin/mail/newsletter/issue/send.ts) and the scheduled-jobs worker both hold it to EMAIL_MAX_BYTES, so
 * the two cannot drift. Throws MailLinkKeyMissing without the link key.
 */
export async function letterEmailBytes(env: CampaignEnv, listId: string, letter: { subject: string; bodyHtml: string }, look: ListLook): Promise<number> {
  const message = await listMessage(env, { listId, contactId: MEASURE_CONTACT, subject: letter.subject, bodyHtml: letter.bodyHtml, look })
  return new TextEncoder().encode(message.html).byteLength
}

/**
 * The two statements that write off a campaign's rows that are marked sending and whose claim has expired: their run
 * died between the mark and the outcome, so the service may have taken the message, and a second try could send it
 * twice. Each is failed with WRITTEN_OFF_WORDS and counted in failed_count. A run still alive whose one send outlived
 * its claim records that row only while it is still pending (recordOutcome), so whichever of the two writes lands
 * first decides the row, and the counts follow it: a row is counted once.
 */
function writeOff(db: D1Database, campaignId: string): D1PreparedStatement[] {
  const stale = `campaign_id = ?1 AND status = 'pending' AND sending_at IS NOT NULL AND (claimed_at IS NULL OR claimed_at <= datetime('now', ?2))`
  return [
    db
      .prepare(
        `UPDATE email_campaigns SET failed_count = failed_count + (SELECT COUNT(*) FROM email_campaign_recipients WHERE ${stale})
          WHERE id = ?1 AND EXISTS (SELECT 1 FROM email_campaign_recipients WHERE ${stale})`,
      )
      .bind(campaignId, CLAIM_TIMEOUT),
    db.prepare(`UPDATE email_campaign_recipients SET status = 'failed', error = ?3 WHERE ${stale}`).bind(campaignId, CLAIM_TIMEOUT, WRITTEN_OFF_WORDS),
  ]
}

/** The two statements that take the rows the gate refused out of a list campaign, counted in skipped_count and out of the total. */
function skipRefused(db: D1Database, campaignId: string, rows: ClaimedRecipient[]): D1PreparedStatement[] {
  const ids = JSON.stringify(rows.map((r) => r.id))
  const counted = `(SELECT COUNT(*) FROM email_campaign_recipients WHERE id IN (SELECT value FROM json_each(?2)) AND status = 'pending')`
  return [
    db
      .prepare(`UPDATE email_campaigns SET skipped_count = skipped_count + ${counted}, total_recipients = total_recipients - ${counted} WHERE id = ?1`)
      .bind(campaignId, ids),
    db.prepare(`DELETE FROM email_campaign_recipients WHERE id IN (SELECT value FROM json_each(?1)) AND status = 'pending'`).bind(ids),
  ]
}

/** A row's mark, just before its send. Only a row still pending and not marked takes it, so a row a stop failed meanwhile is never sent. */
function markSending(db: D1Database, id: string): D1PreparedStatement {
  return db
    .prepare(`UPDATE email_campaign_recipients SET sending_at = datetime('now') WHERE id = ? AND status = 'pending' AND sending_at IS NULL`)
    .bind(id)
}

/** What a put-back is told: the row a service answered later, the row and words the history shows, and this run's own mark. */
interface PutBackOpts {
  kept?: string
  noted?: string
  words?: string
  /** The one row this run marked and has not recorded, whose mark it clears; every other row's mark is another run's. */
  own?: string
}

/**
 * One statement that puts claimed rows back in the pool, unclaimed and unmarked, each with the attempt the claim counted
 * given back, but for `kept`, the row a service answered later; the words go on `noted`, so the history says why the
 * campaign waits. A row that is no longer pending, such as one a stop failed, is left as it is, and so is a row marked
 * by another run (checkpoint M's review): a run clears only its own mark, `own`, so a run that lost the race to mark a
 * row leaves it to the run that marked it.
 */
function putBack(db: D1Database, rows: ClaimedRecipient[], opts: PutBackOpts = {}): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE email_campaign_recipients
          SET claimed_at = NULL, sending_at = NULL,
              attempts = CASE WHEN id = ?2 THEN attempts ELSE attempts - 1 END,
              error = CASE WHEN id = ?3 THEN ?4 ELSE error END
        WHERE id IN (SELECT value FROM json_each(?1)) AND status = 'pending' AND (sending_at IS NULL OR id = ?5)`,
    )
    .bind(JSON.stringify(rows.map((r) => r.id)), opts.kept ?? null, opts.noted ?? null, opts.words ?? null, opts.own ?? null)
}

/**
 * The two statements that fail, with STOPPED_WORDS and counted in failed_count, the rows given that are still pending
 * and unmarked on a campaign whose send a stop has closed: a stopped newsletter's or Group email's rows a run put back,
 * so the send keeps no pending row and its counts add up, while a row another run has marked is left to that run, as
 * the stop leaves it. On a campaign that is sending they change nothing.
 */
function failStopped(db: D1Database, campaignId: string, rows: ClaimedRecipient[]): D1PreparedStatement[] {
  const ids = JSON.stringify(rows.map((r) => r.id))
  const pending = `id IN (SELECT value FROM json_each(?2)) AND status = 'pending' AND sending_at IS NULL`
  return [
    db
      .prepare(`UPDATE email_campaigns SET failed_count = failed_count + (SELECT COUNT(*) FROM email_campaign_recipients WHERE ${pending}) WHERE id = ?1 AND status <> 'sending'`)
      .bind(campaignId, ids),
    db
      .prepare(`UPDATE email_campaign_recipients SET status = 'failed', error = ?3 WHERE ${pending} AND EXISTS (SELECT 1 FROM email_campaigns WHERE id = ?1 AND status <> 'sending')`)
      .bind(campaignId, ids, STOPPED_WORDS),
  ]
}

/**
 * Puts claimed rows back, as putBack does, in one batch with failStopped, so a row put back on a send a stop (or, for
 * Group email, the sweep's give-up) has closed meanwhile is failed with the stop's words rather than left pending for
 * good, since no run reads a closed send again. Group email's campaigns take the same batch as a list's since Group
 * email has a stop of its own.
 */
async function putBackRows(
  db: D1Database,
  campaignId: string,
  rows: ClaimedRecipient[],
  opts: PutBackOpts = {},
): Promise<void> {
  await db.batch([putBack(db, rows, opts), ...failStopped(db, campaignId, rows)])
}

/**
 * The two statements that write off, with WRITTEN_OFF_WORDS and counted in failed_count, the rows of every campaign a
 * stop (or Group email's give-up) has closed that are still marked sending once their claim has expired: the stop
 * leaves a marked row to its run, and when that run dies between the mark and the outcome no run reads the closed send
 * again, so the sweep does, as the write-off of a sending campaign does in runUnderRules. A row still under a live claim
 * is left to its run. Since Group email has a stop of its own this covers its campaigns as well as the lists'.
 */
function writeOffClosed(db: D1Database): D1PreparedStatement[] {
  const stale = (row: string) =>
    `${row}status = 'pending' AND ${row}sending_at IS NOT NULL AND (${row}claimed_at IS NULL OR ${row}claimed_at <= datetime('now', ?1))`
  const closed = `status <> 'sending'`
  return [
    db
      .prepare(
        `UPDATE email_campaigns
            SET failed_count = failed_count + (SELECT COUNT(*) FROM email_campaign_recipients r WHERE r.campaign_id = email_campaigns.id AND ${stale('r.')})
          WHERE ${closed} AND EXISTS (SELECT 1 FROM email_campaign_recipients r WHERE r.campaign_id = email_campaigns.id AND ${stale('r.')})`,
      )
      .bind(CLAIM_TIMEOUT),
    db
      .prepare(`UPDATE email_campaign_recipients SET status = 'failed', error = ?2 WHERE ${stale('')} AND campaign_id IN (SELECT id FROM email_campaigns WHERE ${closed})`)
      .bind(CLAIM_TIMEOUT, WRITTEN_OFF_WORDS),
  ]
}

/** The Group email campaigns the sweep gives up: still sending, and made before the cutoff bound as ?1. */
const GIVEN_UP = `list_id IS NULL AND status = 'sending' AND created_at < ?1`

/** A time in created_at's form, "2026-12-04 18:00:00", in UTC as datetime('now') writes it. */
function storedStamp(ms: number): string {
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ')
}

/**
 * The three statements that give up every Group email campaign made more than a day ago that is still sending, as
 * stopListCampaign stops a newsletter: its untried rows (pending, and not marked sending) are failed with GAVE_UP_WORDS
 * and counted in failed_count, and the campaign is closed, 'failed' when nothing went and something failed, else
 * 'completed'. The cutoff is worked out once and bound to all three, so the count, the rows and the close always name
 * the same campaigns. A row already marked sending is left to its run, or to writeOffClosed once its claim has expired.
 * A list campaign is never given up here. Once closed, a campaign no longer matches, so a second sweep changes nothing.
 */
function giveUpGroupEmail(db: D1Database, now: number = Date.now()): D1PreparedStatement[] {
  const cutoff = storedStamp(now - GIVE_UP_AFTER_MS)
  const untried = (row: string) => `${row}status = 'pending' AND ${row}sending_at IS NULL`
  return [
    db
      .prepare(
        `UPDATE email_campaigns
            SET failed_count = failed_count + (SELECT COUNT(*) FROM email_campaign_recipients r WHERE r.campaign_id = email_campaigns.id AND ${untried('r.')})
          WHERE ${GIVEN_UP}`,
      )
      .bind(cutoff),
    db
      .prepare(`UPDATE email_campaign_recipients SET status = 'failed', error = ?2 WHERE ${untried('')} AND campaign_id IN (SELECT id FROM email_campaigns WHERE ${GIVEN_UP})`)
      .bind(cutoff, GAVE_UP_WORDS),
    db
      .prepare(
        `UPDATE email_campaigns
            SET status = CASE WHEN sent_count = 0 AND failed_count > 0 THEN 'failed' ELSE 'completed' END,
                completed_at = datetime('now')
          WHERE ${GIVEN_UP}`,
      )
      .bind(cutoff),
  ]
}

/** What a stop of a Group email campaign did: the rows it kept from going, and how many had gone before it. */
export interface GroupStopResult {
  stopped: number
  sent: number
}

/**
 * Stops one Group email campaign that is sending, in one db.batch, as stopListCampaign (../mail/lists) stops a
 * newsletter: its untried rows (pending, and not marked sending) are failed with STOPPED_WORDS and counted in
 * failed_count, and the campaign is closed, 'failed' when nothing went and something failed, else 'completed', so the
 * sweep passes over it. Every statement is keyed by the campaign's id, list_id IS NULL and status 'sending', so a list
 * campaign or a closed one is never touched. A row already marked sending is left to its run, which records it; a run
 * that holds rows it has not marked finds them failed and sends none of them, and a row it puts back is failed with the
 * same words (putBackRows). Answers the rows stopped and the campaign's sent_count at the stop, or null when the
 * campaign was not sending.
 */
export async function stopGroupCampaign(db: D1Database, campaignId: string): Promise<GroupStopResult | null> {
  const sending = `id = ?1 AND list_id IS NULL AND status = 'sending'`
  const results = await db.batch([
    db
      .prepare(
        `UPDATE email_campaigns
            SET failed_count = failed_count + (SELECT COUNT(*) FROM email_campaign_recipients r
                                                WHERE r.campaign_id = email_campaigns.id AND r.status = 'pending' AND r.sending_at IS NULL)
          WHERE ${sending}`,
      )
      .bind(campaignId),
    db
      .prepare(
        `UPDATE email_campaign_recipients SET status = 'failed', error = ?2
          WHERE status = 'pending' AND sending_at IS NULL
            AND campaign_id IN (SELECT id FROM email_campaigns WHERE ${sending})`,
      )
      .bind(campaignId, STOPPED_WORDS),
    db
      .prepare(
        `UPDATE email_campaigns
            SET status = CASE WHEN sent_count = 0 AND failed_count > 0 THEN 'failed' ELSE 'completed' END,
                completed_at = datetime('now')
          WHERE ${sending}`,
      )
      .bind(campaignId),
    db.prepare('SELECT sent_count FROM email_campaigns WHERE id = ?1').bind(campaignId),
  ])
  if (!results[2]?.meta.changes) return null
  const sent = (results[3]?.results as Array<{ sent_count: number }> | undefined)?.[0]?.sent_count ?? 0
  return { stopped: results[1]?.meta.changes ?? 0, sent }
}

/** The words on the next row a run would send, written without claiming it: how a list campaign that cannot go from here says why. */
function noteOnNext(db: D1Database, campaignId: string, words: string): D1PreparedStatement {
  // Written only when they differ from what the row holds (change C), so a campaign held for many runs writes once.
  return db
    .prepare(
      `UPDATE email_campaign_recipients SET error = ?2
        WHERE id = (SELECT id FROM email_campaign_recipients WHERE campaign_id = ?1 AND status = 'pending' AND sending_at IS NULL ORDER BY rowid LIMIT 1)
          AND error IS NOT ?2`,
    )
    .bind(campaignId, words)
}

/** What came of one send under the rules. */
interface RuledOutcome {
  kind: OutcomeKind
  /** For a row failed or put back: the words its error keeps. */
  words: string
  /** For 'later': an answer every later send would meet too (a throttle, an account on hold, a key fault, the limit), so the run ends. */
  endRun: boolean
  /** For 'later': no service took this row's request as a try (the key's fault, or the message reached none), so its attempt is given back. */
  untried: boolean
}

/** One send under the rules: Group email's message as today's, or a list's with the person's footer, headers and the list's sender. */
async function sendRuled(
  env: CampaignEnv,
  campaign: CampaignRow,
  recipient: ClaimedRecipient,
  html: string,
  gate: MailGate,
  look: ListLook | null,
): Promise<RuledOutcome> {
  const listId = campaign.list_id
  let mail: OutgoingMail
  if (listId == null) {
    mail = { from: env.FROM_EMAIL ?? DEFAULT_FROM, to: recipient.email, replyTo: env.REPLY_TO_EMAIL ?? DEFAULT_REPLY_TO, subject: campaign.subject, html, shape: 'campaign' }
  } else {
    try {
      if (recipient.contact_id === null) throw new Error('A list row names its contact.')
      const message = await listMessage(env, { listId, contactId: recipient.contact_id, subject: campaign.subject, bodyHtml: campaign.body_html, look: look ?? undefined })
      mail = {
        kind: 'optional', listId, headers: message.headers, from: message.from, fromName: message.fromName, to: recipient.email, replyTo: message.replyTo,
        subject: campaign.subject, html: message.html, ...(message.text !== undefined ? { text: message.text } : {}), shape: 'campaign',
      }
    } catch (err) {
      if (err instanceof MailLinkKeyMissing) return { kind: 'later', words: MAIL_KEY_MISSING_WORDS, endRun: false, untried: true }
      return { kind: 'never', words: NO_LINK_WORDS, endRun: false, untried: false }
    }
  }
  const result = await deliver(env, mail, gate)
  if (result.ok) return { kind: 'sent', words: '', endRun: false, untried: false }
  const kind = classifyOnce(result)
  const reachedNone = !!(result.waitForSes || result.gateUnread || result.limitRefused)
  return {
    kind,
    words: wordsUnderRules(result),
    // List mail held back, while Resend sends or while its gate cannot be read, waits on this campaign alone.
    endRun: kind === 'later' && !result.waitForSes && !result.gateUnread,
    untried: kind === 'later' && (reachedNone || configFault(result)),
  }
}

/**
 * The two statements that record one row's outcome under the rules, sent or failed with its words, each written only
 * while the row is still pending: the campaign's count first, then the row. A row the sweep wrote off while its run's
 * one send outlived the claim keeps that outcome and is not counted a second time, and the write-off skips a row
 * already recorded, so the counts follow the row's final state, whichever write lands first (checkpoint M's review).
 */
function recordOutcome(db: D1Database, campaignId: string, rowId: string, outcome: RuledOutcome): D1PreparedStatement[] {
  const pending = `EXISTS (SELECT 1 FROM email_campaign_recipients WHERE id = ?2 AND status = 'pending')`
  if (outcome.kind === 'sent') {
    return [
      db.prepare(`UPDATE email_campaigns SET sent_count = sent_count + 1 WHERE id = ?1 AND ${pending}`).bind(campaignId, rowId),
      db
        .prepare(`UPDATE email_campaign_recipients SET status = 'sent', sent_at = datetime('now'), error = NULL WHERE id = ? AND status = 'pending'`)
        .bind(rowId),
    ]
  }
  return [
    db.prepare(`UPDATE email_campaigns SET failed_count = failed_count + 1 WHERE id = ?1 AND ${pending}`).bind(campaignId, rowId),
    db.prepare(`UPDATE email_campaign_recipients SET status = 'failed', error = ? WHERE id = ? AND status = 'pending'`).bind(outcome.words, rowId),
  ]
}

/** What a run under the rules comes to, with what the campaign has left. */
async function finishRun(env: CampaignEnv, campaignId: string, sent: number, failed: number, endRun: boolean): Promise<CampaignRun> {
  const remaining = await remainingAfterRun(env, campaignId)
  return { sent, failed, remaining, done: remaining === 0, endRun }
}

/**
 * One batch under the engine's rules, for Group email's campaigns and, whatever the constants say, every list campaign:
 * a. the campaign's rows marked sending by a run that died are written off, never sent again;
 * b. a list campaign is checked before anything is claimed: its list's sender and footer words, and the link key it was
 *    made with (listFault); a fault sends nothing, claims nothing and puts its words on the next row;
 * c. the claim takes no row marked sending, and on the request path's deadline no more rows than fit in the time left;
 * d. the gate is read once for the batch: for a list, openGate on that list, and a gate that cannot be read puts every
 *    claimed row back untried, while the rows it refuses are taken out of the campaign as skipped, never sent; for
 *    Group email, openLoopGate, and a refused row is failed in the seam's words;
 * e. each row is marked just before its send, the first in a statement of its own and each later one in the batch that
 *    records the row before it, and a row that does not take its mark (a stop failed it) ends the batch;
 * f. each answer is read by classifyOnce: sent; never, failed with its words (a request with no answer among them); or
 *    later, which puts this row and every claimed row not yet tried back in one statement and ends the batch, and the
 *    whole run for an answer every send would meet; the deadline, checked before each send, puts back what it leaves;
 * g. since checkpoint M's review: before each send the run also reads how long it has held its claim, and past
 *    CLAIM_HELD_MS it puts back what it leaves and ends, so no other run can take its claim while it works; a put-back
 *    clears only this run's own mark, never a mark another run wrote; and an outcome is recorded, and counted, only on
 *    a row still pending, so a row the sweep wrote off is never also counted sent. No time limit is set on a send: a
 *    call cut short is a request with no answer, never tried again, so a limit would fail a slow send that would have
 *    arrived, while a send that hangs past its claim is still sent at most once, its row marked, and counted once.
 */
async function runUnderRules(
  env: CampaignEnv,
  campaignId: string,
  campaign: CampaignRow,
  limit: number,
  deadline?: number,
): Promise<CampaignRun> {
  const db = env.DB
  const listId = campaign.list_id
  let sent = 0
  // The rows written off are given up on during this run, so they count in its failed.
  let failed = (await db.batch(writeOff(db, campaignId)))[1]?.meta.changes ?? 0

  if (listId != null) {
    const fault = await listFault(env, listId, campaign.filter_json)
    if (fault?.end) {
      failed += (await db.batch(endUntried(db, campaignId, fault.words)))[1]?.meta.changes ?? 0
      return finishRun(env, campaignId, sent, failed, false)
    }
    if (fault !== null) {
      await noteOnNext(db, campaignId, fault.words).run()
      return finishRun(env, campaignId, sent, failed, false)
    }
  }
  // A look this deployment cannot draw has already stopped the run in listFault.
  const found = listId != null ? lookOf(campaign.filter_json) : null
  const look = found === 'unknown' ? null : found

  const room = deadline === undefined ? limit : Math.min(limit, Math.ceil((deadline - Date.now()) / SEND_INTERVAL_MS))
  // Read before the claim is written, so the time the run counts it held is never shorter than the database's.
  const claimedAt = Date.now()
  const claimed = room > 0 ? await claimRecipients(db, campaignId, room) : []
  if (claimed.length === 0) return finishRun(env, campaignId, sent, failed, false)

  let gate: MailGate
  let rows = claimed
  if (listId != null) {
    try {
      gate = await openGate(db, claimed.map((r) => r.email), listId)
    } catch (err) {
      if (!(err instanceof GateUnread)) throw err
      // The list waits, untried: no list mail goes while the do-not-send list cannot be read.
      console.warn(GATE_UNREAD_LOG)
      await putBackRows(db, campaignId, claimed, { noted: claimed[0].id, words: GATE_UNREAD_WORDS })
      return finishRun(env, campaignId, sent, failed, false)
    }
    const listGate = gate
    const refused = claimed.filter((r) => {
      const why = listGate.refusal(r.email, 'optional', listId)
      return why !== null && why !== undefined
    })
    if (refused.length > 0) {
      await db.batch(skipRefused(db, campaignId, refused))
      rows = claimed.filter((r) => !refused.includes(r))
    }
  } else {
    gate = await openLoopGate(db, claimed.map((r) => r.email))
  }
  if (rows.length === 0) return finishRun(env, campaignId, sent, failed, false)

  // Group email's page is the same for everyone; a list's carries each person's own footer.
  const html = listId == null ? wrapBrandedEmail(env, campaign.subject, campaign.body_html) : ''

  if (!(await markSending(db, rows[0].id).run()).meta.changes) {
    await putBackRows(db, campaignId, rows)
    return finishRun(env, campaignId, sent, failed, false)
  }

  for (const [index, recipient] of rows.entries()) {
    if (index > 0) await new Promise((r) => setTimeout(r, SEND_INTERVAL_MS))
    // Not reached before the deadline, or the claim has been held so long that another run could soon take it: this row,
    // marked by this run but not sent, and the rest go back, each attempt given back, and the run ends.
    if ((deadline !== undefined && Date.now() >= deadline) || Date.now() - claimedAt >= CLAIM_HELD_MS) {
      await putBackRows(db, campaignId, rows.slice(index), { own: recipient.id })
      return finishRun(env, campaignId, sent, failed, true)
    }

    const outcome = await sendRuled(env, campaign, recipient, html, gate, look)

    if (outcome.kind === 'later') {
      await putBackRows(db, campaignId, rows.slice(index), { kept: outcome.untried ? undefined : recipient.id, noted: recipient.id, words: outcome.words, own: recipient.id })
      return finishRun(env, campaignId, sent, failed, outcome.endRun)
    }

    const next = rows[index + 1]
    const statements = recordOutcome(db, campaignId, recipient.id, outcome)
    if (next) statements.push(markSending(db, next.id))
    const results = await db.batch(statements)
    // Counted only when this run's write recorded the row, so a row the sweep wrote off meanwhile is not counted twice.
    if (results[1]?.meta.changes) {
      if (outcome.kind === 'sent') sent++
      else failed++
    }

    if (next && !results[2]?.meta.changes) {
      // The next row did not take its mark, so a stop failed it or the member delete took it out: none of the rows after
      // this one is sent.
      await putBackRows(db, campaignId, rows.slice(index + 1))
      return finishRun(env, campaignId, sent, failed, false)
    }
  }

  return finishRun(env, campaignId, sent, failed, false)
}

/**
 * How long the request path keeps working before leaving the rest to cron.
 */
const REQUEST_DRAIN_MS = 60_000

/**
 * Sends as much of a fresh campaign as the request path reasonably can.
 *
 * Runs in waitUntil, so this is best-effort by construction: it stops at a
 * deadline rather than trying to see the campaign through, and whatever is
 * left is the sweep's problem. That split is the point — the request path
 * is fast when it works and costs nothing when it is cut off, because no
 * recipient is ever the responsibility of this run alone.
 */
export async function drainCampaign(env: CampaignEnv, campaignId: string): Promise<void> {
  if (engineRulesOn()) return drainUnderRules(env, campaignId)
  const deadline = Date.now() + REQUEST_DRAIN_MS
  while (Date.now() < deadline) {
    const run = await processCampaign(env, campaignId)
    if (run.done) return
    // Nothing claimed: either another run holds every pending row, or the
    // remainder is waiting out a retry backoff. Either way, not ours.
    if (run.sent + run.failed === 0) return
  }
}

/**
 * The request path under the engine's rules, by the plan's sizes (../mail/plan): on the free plan one batch, and the
 * rest is the sweep's; on Workers Paid, batches until the deadline, each checking it before every send and claiming no
 * more rows than fit in the time left, with the pause between two sends kept between two batches as well, so the
 * work ends well inside the 30 seconds waitUntil lasts after the answer. REQUEST_DRAIN_MS is not read here. Only the
 * two POSTs that start a campaign call this, and the newsletter's answers 404 unless MAIL_LISTS_ON, which turns the
 * rules on, so a list campaign is always drained here.
 */
async function drainUnderRules(env: CampaignEnv, campaignId: string): Promise<void> {
  const { requestBatch, requestDeadlineMs } = sizes()
  if (requestDeadlineMs === null) {
    await runCampaign(env, campaignId, requestBatch)
    return
  }
  const deadline = Date.now() + requestDeadlineMs
  while (Date.now() < deadline) {
    const run = await runCampaign(env, campaignId, requestBatch, deadline)
    if (run.done || run.endRun || run.sent + run.failed === 0) return
    await new Promise((r) => setTimeout(r, SEND_INTERVAL_MS))
  }
}

/**
 * Finishes any campaign that still has work left.
 *
 * Called from the cron worker. This is what turns "the send died halfway"
 * from a dead end into a few minutes of delay: every in-flight campaign gets
 * revisited until its recipients are all resolved one way or the other.
 *
 * Campaigns are taken oldest-first so a stalled send is not starved by newer
 * ones, and the total is capped per run so one enormous campaign cannot make
 * the sweep itself run long.
 */
export async function sweepPendingCampaigns(
  env: CampaignEnv,
  budget?: number,
): Promise<{ campaignsTouched: number; sent: number; failed: number }> {
  // Paused in Site settings: the sweep touches nothing, so no send is given up while it waits.
  if (await emailPaused(env.DB)) return { campaignsTouched: 0, sent: 0, failed: 0 }
  if (engineRulesOn()) return sweepUnderRules(env, budget)
  const { results } = await env.DB.prepare(
    `SELECT id FROM email_campaigns WHERE status = 'sending' ORDER BY created_at ASC LIMIT 20`,
  ).all<{ id: string }>()

  let campaignsTouched = 0
  let sent = 0
  let failed = 0
  let left = budget ?? SWEEP_BATCH

  for (const { id } of results ?? []) {
    if (left <= 0) break
    const run = await processCampaign(env, id, left)
    // A campaign with nothing claimable — every pending row held by a live
    // run — costs nothing and should not count against the budget.
    if (run.sent === 0 && run.failed === 0) continue
    campaignsTouched++
    sent += run.sent
    failed += run.failed
    left -= run.sent + run.failed
  }

  return { campaignsTouched, sent, failed }
}

/**
 * The sweep under the engine's rules, by the plan's sizes (../mail/plan): on the free plan 20 sends from the oldest
 * campaign that is sending, one campaign a run; on Workers Paid up to 300 across up to 20 campaigns, oldest first. An
 * answer every send would meet (a throttle, an account on hold, a key fault, the limit) ends the run, and the untried rows
 * wait in the pool for the next one. Its first query, one batch, also gives up each Group email campaign made more than a
 * day ago that is still sending (giveUpGroupEmail), and writes off a stopped send's rows whose run died after their
 * mark (writeOffClosed); the rows of both count in the run's failed, and the campaigns in its campaignsTouched.
 */
async function sweepUnderRules(
  env: CampaignEnv,
  budget?: number,
): Promise<{ campaignsTouched: number; sent: number; failed: number }> {
  const { sweepBatch, sweepCampaigns } = sizes()
  const [, givenUpRows, givenUpCampaigns, closedCampaigns, closedRows, sending, requests] = await env.DB.batch([
    ...giveUpGroupEmail(env.DB),
    ...writeOffClosed(env.DB),
    env.DB.prepare(`SELECT id FROM email_campaigns WHERE status = 'sending' ORDER BY created_at ASC LIMIT ?`).bind(sweepCampaigns),
    // Change F: a stopped send whose last rows in flight were just written off closes its request here.
    requestCloseStatement(env.DB, null),
  ])
  await tellRequesters(env, requests)
  const results = (sending?.results ?? []) as Array<{ id: string }>

  let campaignsTouched = (givenUpCampaigns?.meta.changes ?? 0) + (closedCampaigns?.meta.changes ?? 0)
  let sent = 0
  let failed = (givenUpRows?.meta.changes ?? 0) + (closedRows?.meta.changes ?? 0)
  let left = budget ?? sweepBatch

  for (const { id } of results) {
    if (left <= 0) break
    const run = await runCampaign(env, id, left)
    if (run.sent > 0 || run.failed > 0) {
      campaignsTouched++
      sent += run.sent
      failed += run.failed
      left -= run.sent + run.failed
    }
    if (run.endRun) break
  }

  return { campaignsTouched, sent, failed }
}
