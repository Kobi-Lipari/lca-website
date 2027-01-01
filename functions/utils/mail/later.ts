// functions/utils/mail/later.ts
//
// Sending the newsletter later, the scheduled-jobs worker's half
// (ws16-sending-next.md, Part 1, rules 2, 7, 9, 13, 14, 17 to 20, 22 and
// 26). The worker's five-minute run (workers/daily-emails/src/index.ts)
// asks letterDue first, a cheap read that writes nothing, and only when a
// letter is due runs sendDueLetter inside recordRun, so a run with nothing
// due writes no automation_runs row. Then the sweep in the same run starts
// the sending.
//
// sendDueLetter reads the one open letter whose time has come, at its
// version, and checks it in this order:
// a. Too late, first and in a statement of its own: more than GIVE_UP_HOURS
//    past its time (rule 19, decision 56, answer 8), a draft again. Time in
//    which email was paused is not counted (./emailPauses).
// b. What waiting will not mend (rule 17; decision 90, choice 5), a
//    draft again at once with the reason: nobody changed it (rule 13: its
//    words are the last newsletter's that reached anyone, whichever way it
//    was sent, or what its own Start wrote, or a built-in starter
//    untouched, or nothing); no subject or no words a person wrote (rule 14,
//    sendGap); the person who scheduled it may no longer send, or the
//    account is gone (rule 20, listMailerStanding on their row read now; a
//    second factor cannot be checked here and is not); typed addresses are
//    stored and the person who added them is no longer an LCA admin or the
//    President seat's holder, or nobody is on record as adding them (rule
//    22, decision 91: judged by that person, not by whoever gave the
//    time last, storedExtrasAllowed); nobody is on the list; the email is larger
//    than the page's Send allows (letterEmailBytes, measured only while the
//    link key is here, as the Send measures it); another newsletter that has
//    gone reached people on the list, made or finished in the 12 hours
//    before its time (rule 7).
// c. What waiting may mend (rule 18): another newsletter on the list still
//    sending, whatever it has reached (once it has gone, b may hold it), or the link key missing or not the one in link_check, as the
//    sweep checks a campaign's (linkKeyFault). The letter stays scheduled;
//    the reason is written to held_reason without moving the version, and
//    only when it differs (rule 9), so pages open on the letter are not
//    refused every five minutes. Rule a ends it.
// d. Otherwise the mark: createLetterCampaign at the version read with
//    `due`, as the person who scheduled it (rule 23), to the stored choice,
//    with the send's activity row in the mark's own batch. notDue, a lost
//    version or another send means nothing this run.
//
// Each hold (a and b) is one statement that requires the version and the
// time read, empties the time and writes the reason, moving the version, and
// writes its "not sent" activity row (newsletter_held, in the scheduler's
// name) in the same batch, only when the hold took. Only then is everyone
// who may send the newsletter told, once, by the account mail the worker
// already sends (decision 90, choice 6); a hold that lost on version
// tells nobody. When the scheduler's account is gone there is no one to
// name in the activity log, which needs an account, so that hold writes no
// row; everyone who may send is still told.
//
// Since WS16 part 3, change A (decision 96), the phase serves either kind of
// letter, by its list: the newsletter, under LATER_JOB as before, and a club
// tournament announcement on LCA tournament email, under
// TOURNAMENT_LATER_JOB, only while MAIL_TOURNAMENTS_ON is set (laterRunsFor).
// The worker runs each list's phase on its own, so one list's failure or
// hold never stops the other's. The held email names the kind and goes to
// the same senders. A list with no sender written (both lists have one
// since change C; the guard stays for a later list) sends nothing: after
// a, its due letter waits as at c, in NO_SENDER_WAITING_WORDS's words,
// before anything else is read, and at a it is held in
// NO_SENDER_HELD_WORDS's, the cause it waited on. Each
// kind's held and waiting words name its own kind (heldWordsOf and
// waitingWordsOf in domain/mail/sendLater.ts), the newsletter's as they
// were, and a hold's activity row names its list.
//
// Since WS16 part 3, change B (decision 96), a club tournament
// announcement has lasting causes of its own, asked first at b on LCA
// tournament email alone, after change A's a (too late) and the wait for a
// sender: it carries no event; its club is gone while its facts name one;
// its event is gone, hidden, waiting for LCA's approval or over on the
// letter's own Central day; the event's live facts differ from the copy
// taken at Start; or the event already had two announcements
// (announcementState in ./eventFacts, which send now and the schedule ask
// too). Each holds it as a draft at once in ANNOUNCEMENT_HELD_WORDS' words.
//
// Since change C, the size at b is measured in the look the letter is sent
// in: an announcement's own (letterLook in ../admin/campaigns), from its
// stored club and facts, as send now measures it. The phase runs for LCA
// tournament email only while MAIL_TOURNAMENTS_ON is set, and the sweep
// sends nothing on that list while it is not (listFault).

import { NO_SENDER_HELD_WORDS, NO_SENDER_WAITING_WORDS, kindOfList, listHasSender } from '../../../domain/mail/letterKinds'
import { NEWSLETTER_LIST_ID, TOURNAMENTS_LIST_ID } from '../../../domain/mail/lists'
import { EMAIL_MAX_BYTES } from '../../../domain/mail/newsletterLayout'
import {
  ANNOUNCEMENT_HELD_WORDS,
  GIVE_UP_MODIFIER,
  fromSendAt,
  heldWordsOf,
  waitingWordsOf,
  centralDayTime,
  isUnchanged,
  sendAtWords,
  timeStanding,
  wordsHash,
  type HeldCause,
  type LaterCause,
} from '../../../domain/mail/sendLater'
import { centralDate } from '../../../domain/mail/eventFacts'
import type { RunReport } from '../admin/automations'
import { auditId } from '../admin/auditId'
import { letterEmailBytes, letterLook, linkKeyFault, type CampaignEnv } from '../admin/campaigns'
import { newsletterHeldEmail, trySendEmail } from '../email'
import { resolveSiteUrl } from '../site'
import { announcementState } from './eventFacts'
import { sendGap } from './issues'
import { listMailerStanding, maySendNewsletter, newsletterMailers } from './listMailers'
import { MailLinkKeyMissing } from './links'
import { LIST_ALONE, createLetterCampaign, listCounts } from './lists'
import { parseChoice, startedHashes, storedExtrasAllowed } from './schedule'
import { MAIL_LATER_ON, MAIL_LISTS_ON, MAIL_PAGE_ON, MAIL_PAGE_SEND_ON, MAIL_TOURNAMENTS_ON } from './switches'
import { emailPaused } from '../siteSettingsRead'
import { giveUpModifier } from './emailPauses'

/** The phase's job in automation_runs: the five-minute run's, by the record's own naming. */
export const LATER_JOB = 'five_minute:newsletter_later'

/** The tournament announcements' phase's job in automation_runs (WS16 part 3, change A). */
export const TOURNAMENT_LATER_JOB = 'five_minute:tournament_later'

/** A list's phase's job: the newsletter's as before, and the tournament announcements' of its own. */
export const laterJobOf = (listId: string): string => (listId === TOURNAMENTS_LIST_ID ? TOURNAMENT_LATER_JOB : LATER_JOB)

/** Whether the phase runs at all: the page, its Send and sending later each switched on, as the schedule endpoint asks. */
export const laterSwitchedOn = (): boolean => MAIL_PAGE_ON && MAIL_PAGE_SEND_ON && MAIL_LATER_ON

/** Whether the phase runs for a list: the newsletter's while laterSwitchedOn, LCA tournament email's only with MAIL_TOURNAMENTS_ON too. */
export function laterRunsFor(listId: string): boolean {
  if (!laterSwitchedOn()) return false
  if (listId === NEWSLETTER_LIST_ID) return true
  return listId === TOURNAMENTS_LIST_ID && MAIL_TOURNAMENTS_ON
}

/** The kind of a list's letters, for its words: the newsletter for any list that is not LCA tournament email. */
const kindOf = (listId: string) => kindOfList(listId) ?? 'newsletter'

/**
 * Why a held letter is a draft again, in its kind's words: the cause's sentence, but for a letter on a list with no
 * sender held at the give-up time, which says that it cannot be sent yet, the cause it waited on.
 */
const heldReason = (listId: string, cause: LaterCause): string =>
  cause in ANNOUNCEMENT_HELD_WORDS
    ? ANNOUNCEMENT_HELD_WORDS[cause as keyof typeof ANNOUNCEMENT_HELD_WORDS]
    : cause === 'tooLate' && !listHasSender(listId)
      ? NO_SENDER_HELD_WORDS
      : heldWordsOf(kindOf(listId))[cause as HeldCause]

/** What a list's letter is called in the run's words. */
const letterNoun = (listId: string): string => (listId === TOURNAMENTS_LIST_ID ? 'tournament announcement' : 'newsletter')

/** The list's open letter, never a template, whose time is set and has come. */
const DUE = `i.campaign_id IS NULL AND i.set_aside_at IS NULL AND i.pinned_name IS NULL AND i.send_at IS NOT NULL AND i.send_at <= datetime('now')`

/** Whether a letter of the list is due now: one indexed read, nothing written. */
export async function letterDue(db: D1Database, listId: string = NEWSLETTER_LIST_ID): Promise<boolean> {
  // Paused in Site settings: a letter whose time has come waits, and goes at the first run after sends are back on.
  if (await emailPaused(db)) return false
  const row = await db.prepare(`SELECT 1 AS due FROM newsletter_issues i WHERE i.list_id = ?1 AND ${DUE} LIMIT 1`).bind(listId).first()
  return row !== null
}

/** The due letter as the phase reads it, with the facts its checks need, in one query. */
interface DueRow {
  id: string
  version: number
  month_label: string
  subject: string
  preheader: string
  body_html: string
  send_at: string
  scheduled_by: string | null
  link_check: string | null
  send_choice: string | null
  started_words_hash: string | null
  too_late: number
  member_id: string | null
  member_email: string | null
  member_role: string | null
  /** Who saved the letter last, by member id: the activity row keeps ids, never a name. */
  saved_by: string | null
  last_body: string | null
  recent: number
  sending: number
  /** A club tournament announcement's club and event (change B); empty for the newsletter. */
  club_id: string | null
  event_kind: string | null
  event_id: string | null
  event_json: string | null
  /** "Add the official LCA logo" (migration 0086): 0 when a person turned it off; empty or 1 shows it. */
  show_logo: number | null
}

const dueStatement = (db: D1Database, listId: string, modifier: string) =>
  db
    .prepare(
      `SELECT i.id, i.version, i.month_label, i.subject, i.preheader, i.body_html, i.send_at, i.scheduled_by, i.link_check, i.send_choice,
              i.started_words_hash, i.club_id, i.event_kind, i.event_id, i.event_json, i.show_logo,
              (i.send_at < datetime('now', ?2)) AS too_late,
              k.id AS member_id, k.email AS member_email, k.role AS member_role, i.updated_by AS saved_by,
              (SELECT c.body_html FROM email_campaigns c WHERE c.list_id = ?1 AND c.sent_count > 0 ORDER BY c.created_at DESC, c.rowid DESC LIMIT 1) AS last_body,
              EXISTS (SELECT 1 FROM email_campaigns c
                       WHERE c.list_id = ?1 AND c.sent_count > 0 AND c.status <> 'sending'
                         AND (c.created_at >= datetime(i.send_at, '-12 hours') OR c.completed_at >= datetime(i.send_at, '-12 hours'))) AS recent,
              EXISTS (SELECT 1 FROM email_campaigns c WHERE c.list_id = ?1 AND c.status = 'sending') AS sending
         FROM newsletter_issues i
         LEFT JOIN members k ON k.id = i.scheduled_by
        WHERE i.list_id = ?1 AND ${DUE}
        ORDER BY i.send_at, i.rowid
        LIMIT 1`,
    )
    .bind(listId, modifier)

/** What the phase did with the due letter. */
export type DueOutcome =
  | { kind: 'none' }
  | { kind: 'started'; campaignId: string; totalRecipients: number }
  | { kind: 'held'; cause: LaterCause; told: number; notTold: number }
  | { kind: 'waiting'; words: string }
  /** A hold or the mark lost to a write made after the read (or met another send): nothing this run. */
  | { kind: 'lost' }

/** The run's record (recordRun), and what the phase did, for the worker's log and the tests. */
export interface LaterReport extends RunReport {
  letter: DueOutcome
}

/**
 * The email's size in the look it is sent in (letterLook: since change C an announcement's own, from its stored club and
 * facts), or null when it cannot be measured here: without the link key, which then holds the letter at c. An
 * announcement whose look cannot be drawn answers the lasting cause that says why.
 */
async function emailBytes(env: CampaignEnv, listId: string, row: DueRow): Promise<number | null | 'noEvent' | 'eventUnusable' | 'noClub'> {
  const drawn = await letterLook(env.DB, listId, { id: row.id, monthLabel: row.month_label, preheader: row.preheader, logo: row.show_logo !== 0 })
  if ('fault' in drawn) return drawn.fault
  try {
    return await letterEmailBytes(env, listId, { subject: row.subject, bodyHtml: row.body_html }, drawn.look)
  } catch (err) {
    if (err instanceof MailLinkKeyMissing) return null
    throw err
  }
}

/** Why waiting will not mend the letter (rule 17), in the order the design gives, or null when nothing holds it. */
async function lastingCause(env: CampaignEnv, listId: string, row: DueRow, modifier: string): Promise<LaterCause | null> {
  // A club tournament announcement's own causes, first, judged on the Central day of the letter's own time (change B), or
  // on today once a pause has held it past the GIVE_UP_HOURS, so no announcement goes out for an event that is over.
  if (listId === TOURNAMENTS_LIST_ID) {
    const now = Date.now()
    const heldByPause = modifier !== GIVE_UP_MODIFIER && timeStanding(row.send_at, now) === 'too_late'
    const { cause } = await announcementState(env.DB, row, centralDate(heldByPause ? now : fromSendAt(row.send_at)))
    if (cause) return cause
  }

  // The words it was given (the set the page warns from) and the last newsletter sent (rule 13).
  const known = await startedHashes(row.started_words_hash)
  if (typeof row.last_body === 'string') known.push(await wordsHash(row.last_body))
  if (await isUnchanged(row.body_html, known)) return 'unchanged'

  const gap = sendGap({ subject: row.subject, bodyHtml: row.body_html })
  if (gap === 'both') return 'noSubjectOrWords'
  if (gap === 'subject') return 'noSubject'
  if (gap === 'words') return 'noWords'

  if (row.member_id === null || row.member_role === null) return 'schedulerGone'
  const standing = await listMailerStanding(env.DB, { id: row.member_id, role: row.member_role }, MAIL_LISTS_ON)
  if (!maySendNewsletter(standing)) return 'schedulerMayNotSend'
  const choice = parseChoice(row.send_choice) ?? LIST_ALONE
  if (!(await storedExtrasAllowed(env.DB, choice))) return 'extrasNotAllowed'

  if ((await listCounts(env.DB, listId, choice)).willGet === 0) return 'nobody'
  const bytes = await emailBytes(env, listId, row)
  if (typeof bytes === 'string') return bytes
  if (bytes !== null && bytes > EMAIL_MAX_BYTES) return 'tooLarge'
  if (row.recent === 1) return 'recent'
  return null
}

/** Why the letter waits (rule 18), or null when nothing keeps it. */
async function waitingWords(env: CampaignEnv, listId: string, row: DueRow): Promise<string | null> {
  const words = waitingWordsOf(kindOf(listId))
  if (row.sending === 1) return words.sending
  const key = await linkKeyFault(env, row.link_check)
  if (key === 'missing') return words.keyMissing
  if (key === 'differs') return words.keyDiffers
  return null
}

/**
 * A hold that makes the letter a draft again: one statement at the version and time read (and, for `tooLate`, still
 * more than GIVE_UP_HOURS past it) that empties the time and writes the reason, moving the version; then, in the same
 * batch and only when that statement changed the row, the activity row in the scheduler's name. Answers whether it took.
 */
async function hold(db: D1Database, listId: string, row: DueRow, cause: LaterCause, modifier: string): Promise<boolean> {
  const reason = heldReason(listId, cause)
  const late = cause === 'tooLate' ? ` AND send_at < datetime('now', ?6)` : ''
  const detail = { month: row.month_label, sendAt: row.send_at, ...(centralDayTime(row.send_at) ?? {}), cause, reason, list: listId }
  const [update] = await db.batch([
    db
      .prepare(
        `UPDATE newsletter_issues
            SET send_at = NULL, scheduled_by = NULL, scheduled_at = NULL, link_check = NULL, held_reason = ?5, version = version + 1
          WHERE id = ?1 AND list_id = ?2 AND version = ?3 AND send_at = ?4 AND campaign_id IS NULL AND set_aside_at IS NULL AND pinned_name IS NULL${late}`,
      )
      .bind(row.id, listId, row.version, row.send_at, reason, ...(late ? [modifier] : [])),
    // changes() is the hold's own count, the statement just before this one in the batch's one transaction.
    db
      .prepare(
        `INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_member_id, target_label, detail)
         SELECT ?1, m.id, m.email, 'newsletter_held', NULL, ?2, ?3
           FROM members m
          WHERE m.id = ?4 AND changes() = 1`,
      )
      .bind(auditId(), row.subject, JSON.stringify(detail), row.scheduled_by),
  ])
  return update?.meta.changes === 1
}

/** Tells everyone who may send the newsletter now that a scheduled letter was held: one email each, naming its kind. */
async function tellMailers(env: CampaignEnv, listId: string, row: DueRow, reason: string): Promise<{ told: number; notTold: number }> {
  const mailers = await newsletterMailers(env.DB, MAIL_LISTS_ON)
  const message = newsletterHeldEmail({ siteUrl: resolveSiteUrl(env), month: row.month_label, due: sendAtWords(row.send_at)?.when ?? row.send_at, reason, kind: kindOf(listId) })
  let told = 0
  let notTold = 0
  for (const mailer of mailers) {
    if (await trySendEmail(env, { ...message, to: mailer.email })) told++
    else notTold++
  }
  return { told, notTold }
}

async function held(env: CampaignEnv, listId: string, row: DueRow, cause: LaterCause, modifier: string = GIVE_UP_MODIFIER): Promise<LaterReport> {
  if (!(await hold(env.DB, listId, row, cause, modifier))) return lost()
  const reason = heldReason(listId, cause)
  const { told, notTold } = await tellMailers(env, listId, row, reason)
  return {
    outcome: notTold === 0 ? 'ok' : 'partial',
    sentCount: told,
    failedCount: notTold,
    detail: `Held as a draft. ${reason}`,
    letter: { kind: 'held', cause, told, notTold },
  }
}

/** A letter left waiting (rule 18): rule 9, the version is not moved, and the reason is written only when it differs. */
async function wait(db: D1Database, listId: string, row: DueRow, words: string): Promise<LaterReport> {
  await db
    .prepare(
      `UPDATE newsletter_issues SET held_reason = ?5
        WHERE id = ?1 AND list_id = ?2 AND version = ?3 AND send_at = ?4 AND campaign_id IS NULL AND set_aside_at IS NULL AND pinned_name IS NULL
          AND held_reason IS NOT ?5`,
    )
    .bind(row.id, listId, row.version, row.send_at, words)
    .run()
  return { outcome: 'partial', detail: words, letter: { kind: 'waiting', words } }
}

const lost = (): LaterReport => ({ outcome: 'ok', detail: 'The letter changed after it was read, so nothing was done this run.', letter: { kind: 'lost' } })

/**
 * The phase: the due letter checked in the order the header gives, and held, left waiting or marked for sending. Call
 * only once letterDue said yes, inside recordRun. Never sends the newsletter itself: the sweep after it does.
 */
export async function sendDueLetter(env: CampaignEnv, listId: string = NEWSLETTER_LIST_ID): Promise<LaterReport> {
  const db = env.DB
  const modifier = await giveUpModifier(db)
  const row = await dueStatement(db, listId, modifier).first<DueRow>()
  if (!row) return { outcome: 'ok', detail: `No ${letterNoun(listId)} was due.`, letter: { kind: 'none' } }

  if (row.too_late === 1) return held(env, listId, row, 'tooLate', modifier)

  // A list with no sender sends nothing: its letter waits, before anything that would draw the email is read.
  if (!listHasSender(listId)) return wait(db, listId, row, NO_SENDER_WAITING_WORDS)

  const cause = await lastingCause(env, listId, row, modifier)
  if (cause) return held(env, listId, row, cause)

  const waiting = await waitingWords(env, listId, row)
  if (waiting) return wait(db, listId, row, waiting)

  // Checked at b and c: the scheduler's account is there and the letter holds the key check this deployment's key fits.
  if (row.member_id === null || row.member_email === null || row.link_check === null) return lost()
  const choice = parseChoice(row.send_choice) ?? LIST_ALONE
  const result = await createLetterCampaign(db, {
    listId,
    issueId: row.id,
    version: row.version,
    createdBy: row.member_id,
    linkCheck: row.link_check,
    choice,
    logo: listId !== TOURNAMENTS_LIST_ID && row.show_logo !== 0,
    due: {
      sendAt: row.send_at,
      actor: { id: row.member_id, email: row.member_email },
      detail: { by: 'schedule', month: row.month_label, savedBy: row.saved_by, ...(choice.extras.length > 0 ? { extrasBy: choice.extrasBy ?? null } : {}) },
    },
  })
  if (!('made' in result)) return lost()
  const { campaignId, totalRecipients } = result.made
  return {
    outcome: 'ok',
    detail: `The scheduled ${letterNoun(listId)} was started for ${totalRecipients} people.`,
    letter: { kind: 'started', campaignId, totalRecipients },
  }
}
