// functions/utils/mail/schedule.ts
//
// Sending the newsletter later, the stored side (ws16-sending-next.md, Part
// 1): a letter's time given or changed, "Do not send it", what the letter's
// read adds about its time, and the stored choice of who it goes to. The
// schedule endpoint (functions/api/admin/mail/newsletter/issue/schedule.ts),
// the letter's read (.../issue.ts) and the page's Send (.../issue/send.ts)
// call these; the scheduled-jobs worker's phase will too.
//
// - Every write here moves the letter's version and requires the version
//   the page read (rule 1), and is one statement with its reads in one
//   batch, so a write made from an older read changes nothing and is
//   answered with who wrote last and when.
// - A time is written only through toSendAt (domain/mail/sendLater.ts), in
//   the form of the table's other times, so SQL compares it with
//   datetime('now') as text (rule 11).
// - A time is refused, in the statement's own WHERE, while a send on the
//   list is sending (rule 6), and while another letter of the list holds
//   one, so there is one scheduled letter at a time.
// - Whoever gives or changes the time becomes scheduled_by (rule 23); the
//   stored choice is kept by "Do not send it" and emptied only by the send
//   (rule 21); held_reason is emptied by a new time.
// - decision 91: the stored choice keeps who added its typed addresses
//   (extrasBy). The media manager may move, send and stop a letter holding
//   them; storedExtrasAllowed asks, at sending, whether that person is still
//   an LCA admin or the President seat's holder.
// Nothing here sends anything, and no table but newsletter_issues is written.

import { STARTER_IDS } from '../../../domain/mail/letter'
import { EMPTY_WORDS_HASH, holdsTimeSql, isUnchanged, sendAtWords, timeStanding, wordsHash } from '../../../domain/mail/sendLater'
import { giveUpModifier } from './emailPauses'
import { busyStatement, letterStateStatement, refusalOf, starterLetter, type BusyRow, type Refusal, type StateRow } from './issues'
import { listMailerStanding } from './listMailers'
import type { SendChoice } from './lists'

/** A name as an account holds it, or null for an account that is gone or holds none. */
const nameOf = (name: string | null | undefined): string | null => (typeof name === 'string' && name.trim() !== '' ? name : null)

/** A time refused, with nothing written, while a newsletter on the list is still sending (rule 6). */
export const SENDING_WHILE_SCHEDULING = 'A newsletter is still sending, so this letter was not given a time. Try again once it has gone.'
/** "Do not send it" on a letter that holds no time. */
export const NOT_SCHEDULED = 'This letter is not scheduled, so there was no time to take away.'
/**
 * A send refused because the letter's typed addresses were added by someone who is no longer an LCA admin or the
 * President seat's holder, or by nobody on record (decision 91). It names no address and blames nobody who asked.
 */
export const EXTRAS_ADDER_MAY_NOT =
  'This letter also goes to extra addresses, and the person who added them is no longer an LCA admin or the president, so it was not sent. An LCA admin or the president may add them again or take them away.'

/**
 * Whether a choice's typed addresses may still be sent (decision 91): true when there are none, or when the person
 * who added them is still an LCA admin or the President seat's holder, by listMailerStanding's own rule. Addresses with
 * nobody on record, or whose person's account is gone, are not allowed. One or two reads, only when there are addresses.
 */
export async function storedExtrasAllowed(db: D1Database, choice: SendChoice | null): Promise<boolean> {
  if (!choice || choice.extras.length === 0) return true
  if (!choice.extrasBy) return false
  const member = await db.prepare('SELECT id, role FROM members WHERE id = ?1').bind(choice.extrasBy).first<{ id: string; role: string }>()
  if (!member) return false
  // The list switch decides only the media manager's standing, which may not type addresses either way.
  const standing = await listMailerStanding(db, member, false)
  return standing === 'lca_admin' || standing === 'president'
}

/**
 * "Send now" refused when the request names people other than those stored with the letter's time (rule 21): while a
 * letter holds a time, who it goes to is the schedule's.
 */
export const CHOICE_IS_THE_SCHEDULE_S = 'This letter is scheduled, and who gets it was chosen with its time. To send it to other people, change who gets it with the schedule first.'

/**
 * A write to the schedule that lost on version, named for the person who made the newer write: whoever gave the time,
 * when the time was given after the last save, else the last saver, as refusalOf names them. Other refusals are as given.
 */
export function scheduleRefusal(refused: Refusal, scheduledAt: string | null | undefined, scheduledByName: string | null | undefined): Refusal {
  if (refused.reason !== 'changed' || !scheduledAt || scheduledAt < refused.changedAt) return refused
  return { reason: 'changed', changedBy: nameOf(scheduledByName), changedAt: scheduledAt }
}

/** Group email's plain newsletter refused while a letter on the newsletter page holds a time (rule 7). */
export function tabWhileScheduled(sendAt: string | null): string {
  const when = sendAt ? sendAtWords(sendAt)?.when : undefined
  const lead = when ? `A letter on the newsletter page is scheduled for ${when}` : 'A letter on the newsletter page is scheduled'
  return `${lead}, so this newsletter was not sent. Send that letter from the newsletter page, or choose "Do not send it" there first.`
}

/** Whether two lists of addresses, each once, hold the same addresses. */
export const sameAddresses = (a: readonly string[], b: readonly string[]) => {
  if (a.length !== b.length) return false
  const left = new Set(a)
  const right = new Set(b)
  return left.size === right.size && [...left].every((x) => right.has(x))
}

/**
 * Who a letter goes to when it holds a time (rule 21): the choice stored with that time, or the list alone when none is
 * stored; null for a letter that holds no time, was set aside, or is more than 6 hours past its time (rule 19), a
 * draft, for which the request chooses as a Send does. `giveUpMs` is those 6 hours, longer by the time email was paused.
 */
export function scheduledChoice(later: LetterLater | null, nowMs: number = Date.now(), giveUpMs?: number): SendChoice | null {
  if (!later || later.sendAt === null || later.setAside || timeStanding(later.sendAt, nowMs, giveUpMs) === 'too_late') return null
  return later.choice ?? { alsoEnded: false, extras: [] }
}

/** A choice as a letter stores it in send_choice, with who added its typed addresses, null when there are none. */
export function choiceJson(choice: SendChoice): string {
  return JSON.stringify({ alsoEnded: choice.alsoEnded, extras: [...choice.extras], extrasBy: choice.extras.length > 0 ? (choice.extrasBy ?? null) : null })
}

/**
 * A letter's stored choice, read back; null for none, and for anything not in the form choiceJson writes. Who added the
 * typed addresses is null when it is not an id or there are no addresses, as for a choice stored before it was kept.
 */
export function parseChoice(text: string | null | undefined): SendChoice | null {
  if (typeof text !== 'string') return null
  try {
    const value: unknown = JSON.parse(text)
    if (typeof value !== 'object' || value === null) return null
    const { alsoEnded, extras, extrasBy } = value as { alsoEnded?: unknown; extras?: unknown; extrasBy?: unknown }
    if (typeof alsoEnded !== 'boolean' || !Array.isArray(extras) || !extras.every((e) => typeof e === 'string')) return null
    return { alsoEnded, extras: extras as string[], extrasBy: extras.length > 0 && typeof extrasBy === 'string' && extrasBy !== '' ? extrasBy : null }
  } catch {
    return null
  }
}

/** A letter's time and what is kept with it, as the schedule's read gives it. */
export interface LetterLater {
  version: number
  /** Whether a new letter took its place: a letter set aside never counts as holding a time. */
  setAside: boolean
  bodyHtml: string
  sendAt: string | null
  scheduledBy: string | null
  scheduledByName: string | null
  scheduledAt: string | null
  linkCheck: string | null
  heldReason: string | null
  choice: SendChoice | null
  startedWordsHash: string | null
}

interface LaterRow {
  version: number
  set_aside_at: string | null
  body_html: string
  send_at: string | null
  scheduled_by: string | null
  scheduled_by_name: string | null
  scheduled_at: string | null
  link_check: string | null
  held_reason: string | null
  send_choice: string | null
  started_words_hash: string | null
}

/** A letter of the list by its id, with its time and what is kept with it; null for a letter not the list's. One query. */
export async function letterLater(db: D1Database, listId: string, id: string): Promise<LetterLater | null> {
  const row = await db
    .prepare(
      `SELECT i.version, i.set_aside_at, i.body_html, i.send_at, i.scheduled_by, k.full_name AS scheduled_by_name, i.scheduled_at, i.link_check,
              i.held_reason, i.send_choice, i.started_words_hash
         FROM newsletter_issues i LEFT JOIN members k ON k.id = i.scheduled_by
        WHERE i.id = ?1 AND i.list_id = ?2`,
    )
    .bind(id, listId)
    .first<LaterRow>()
  if (!row) return null
  return {
    version: row.version,
    setAside: row.set_aside_at !== null,
    bodyHtml: row.body_html,
    sendAt: row.send_at,
    scheduledBy: row.scheduled_by,
    scheduledByName: nameOf(row.scheduled_by_name),
    scheduledAt: row.scheduled_at,
    linkCheck: row.link_check,
    heldReason: row.held_reason,
    choice: parseChoice(row.send_choice),
    startedWordsHash: row.started_words_hash,
  }
}

/** A letter's time as the answers give it. */
export interface Schedule {
  sendAt: string
  scheduledBy: string | null
  scheduledAt: string
}

export type ScheduleResult =
  | { scheduled: { version: number; schedule: Schedule | null } }
  | { refused: Refusal }
  | { busy: Refusal }
  | { notScheduled: true }
  | { notFound: true }

interface ScheduleRow {
  version: number
  send_at: string | null
  scheduled_at: string | null
  scheduled_by_name: string | null
}

/** The letter's time as it now stands, read in the write's own batch. */
const scheduleStatement = (db: D1Database, id: string, listId: string) =>
  db
    .prepare(
      `SELECT i.version, i.send_at, i.scheduled_at, k.full_name AS scheduled_by_name
         FROM newsletter_issues i LEFT JOIN members k ON k.id = i.scheduled_by
        WHERE i.id = ?1 AND i.list_id = ?2`,
    )
    .bind(id, listId)

function scheduleOf(row: ScheduleRow): Schedule | null {
  if (row.send_at === null || row.scheduled_at === null) return null
  return { sendAt: row.send_at, scheduledBy: nameOf(row.scheduled_by_name), scheduledAt: row.scheduled_at }
}

/** The open letter, at the version read, never a template: the one letter a time may be given or taken from. */
const OPEN_AT_VERSION = 'id = ?1 AND list_id = ?2 AND version = ?3 AND campaign_id IS NULL AND set_aside_at IS NULL AND pinned_name IS NULL'

export interface ScheduleArgs {
  listId: string
  id: string
  /** The version the page read. */
  version: number
  /** The time, as toSendAt wrote it. */
  sendAt: string
  /** The member giving it, who becomes the person who scheduled it. */
  by: string
  /** The 16 characters of the site's link key now (linkKeyCheck). */
  linkCheck: string
  /** Who it goes to, stored on the letter. */
  choice: SendChoice
}

/**
 * Gives the open letter a time, or changes it, in one statement that moves its version, only at the version read, and
 * only while no send on the list is sending and no other letter of the list holds a time; it stores who gave it and
 * when, the link key's check and the choice, and empties a held letter's reason. Then the reads that say why not:
 * sent, set aside or written to since ('changed'), or a send on the list sending ('sending', as busy).
 */
export async function scheduleIssue(db: D1Database, args: ScheduleArgs): Promise<ScheduleResult> {
  const choice = choiceJson(args.choice)
  const modifier = await giveUpModifier(db)
  const [update, read, state, busy] = await db.batch([
    db
      .prepare(
        `UPDATE newsletter_issues
            SET send_at = ?4, scheduled_by = ?5, scheduled_at = datetime('now'), link_check = ?6, held_reason = NULL, send_choice = ?7,
                version = version + 1
          WHERE ${OPEN_AT_VERSION}
            AND NOT EXISTS (SELECT 1 FROM email_campaigns c WHERE c.list_id = ?2 AND c.status = 'sending')
            AND NOT EXISTS (SELECT 1 FROM newsletter_issues j WHERE j.list_id = ?2 AND j.id <> ?1 AND ${holdsTimeSql('j.send_at', modifier)} AND j.campaign_id IS NULL AND j.set_aside_at IS NULL)`,
      )
      .bind(args.id, args.listId, args.version, args.sendAt, args.by, args.linkCheck, choice),
    scheduleStatement(db, args.id, args.listId),
    letterStateStatement(db, args.id, args.listId),
    busyStatement(db, args.listId, modifier),
  ])
  const row = (read.results as ScheduleRow[])[0]
  const now = (state.results as StateRow[])[0]
  if (!row || !now) return { notFound: true }
  if (update.meta.changes === 1) return { scheduled: { version: row.version, schedule: scheduleOf(row) } }
  if (now.campaign_id !== null || now.set_aside_at !== null || now.version !== args.version) {
    return { refused: scheduleRefusal(refusalOf(now), now.scheduled_at, now.scheduled_by_name) }
  }
  const other = (busy.results as BusyRow[])[0]
  if (other) return { busy: { reason: other.kind, changedBy: nameOf(other.by_name), changedAt: other.at } }
  return { refused: refusalOf(now) }
}

/**
 * "Do not send it": the open letter's time taken away, with who gave it, when, the link key's check and a held
 * letter's reason, in one statement that moves its version, only at the version read and only while it holds a time.
 * The stored choice is kept (rule 21) and nothing is deleted; the letter is a draft again.
 */
export async function unscheduleIssue(db: D1Database, args: { listId: string; id: string; version: number }): Promise<ScheduleResult> {
  const [update, read, state] = await db.batch([
    db
      .prepare(
        `UPDATE newsletter_issues
            SET send_at = NULL, scheduled_by = NULL, scheduled_at = NULL, link_check = NULL, held_reason = NULL, version = version + 1
          WHERE ${OPEN_AT_VERSION} AND send_at IS NOT NULL`,
      )
      .bind(args.id, args.listId, args.version),
    scheduleStatement(db, args.id, args.listId),
    letterStateStatement(db, args.id, args.listId),
  ])
  const row = (read.results as ScheduleRow[])[0]
  const now = (state.results as StateRow[])[0]
  if (!row || !now) return { notFound: true }
  if (update.meta.changes === 1) return { scheduled: { version: row.version, schedule: null } }
  if (now.campaign_id !== null || now.set_aside_at !== null || now.version !== args.version) {
    return { refused: scheduleRefusal(refusalOf(now), now.scheduled_at, now.scheduled_by_name) }
  }
  return { notScheduled: true }
}

/**
 * The hashes of the words a letter was given rather than written (rule 13): the empty letter, each built-in starter
 * untouched, and what the letter's own Start wrote, when it holds that. The worker holds a letter whose words match one
 * of these, or the last newsletter sent, as unchanged; the page's read warns from the same set, so the two cannot drift.
 */
export async function startedHashes(startedWordsHash: string | null): Promise<string[]> {
  const starters = await Promise.all(STARTER_IDS.map((id) => wordsHash(starterLetter(id))))
  return [EMPTY_WORDS_HASH, ...starters, ...(startedWordsHash ? [startedWordsHash] : [])]
}

/** The last newsletter on the list that reached anyone (section 1.3, point 5), by the campaign's own time, and the 12 hours' fact. */
interface SendFactsRow {
  last_body: string | null
  last_at: string | null
  recent: number
}

/**
 * The facts the Send's question warns with (rule 16), for a letter's words: whether they are the same as the last
 * newsletter on the list that reached at least one person, whichever way it was sent (the words compared as wordsHash
 * reads them); whether they are still the words the letter was given (startedHashes, from `startedWordsHash`, the
 * letter's own), which the worker would hold as unchanged too (rules 13 to 15); and whether a newsletter on the list
 * reached people in the last 12 hours. Also that last newsletter's
 * time, from which the page offers the next date (rule 24): the time it was scheduled for when the schedule sent it, as
 * its filter_json keeps it, else when it was made. One query.
 */
export async function sendFacts(
  db: D1Database,
  listId: string,
  bodyHtml: string,
  startedWordsHash: string | null,
): Promise<{ sameAsLastSent: boolean; sameAsStarted: boolean; sentInLast12Hours: boolean; lastSentAt: string | null }> {
  const row = await db
    .prepare(
      `SELECT (SELECT c.body_html FROM email_campaigns c WHERE c.list_id = ?1 AND c.sent_count > 0 ORDER BY c.created_at DESC, c.rowid DESC LIMIT 1) AS last_body,
              (SELECT COALESCE(CASE WHEN json_valid(c.filter_json) THEN json_extract(c.filter_json, '$.sendAt') END, c.created_at)
                 FROM email_campaigns c WHERE c.list_id = ?1 AND c.sent_count > 0 ORDER BY c.created_at DESC, c.rowid DESC LIMIT 1) AS last_at,
              EXISTS (SELECT 1 FROM email_campaigns c
                       WHERE c.list_id = ?1 AND c.sent_count > 0
                         AND (c.status = 'sending' OR c.created_at >= datetime('now', '-12 hours') OR c.completed_at >= datetime('now', '-12 hours'))) AS recent`,
    )
    .bind(listId)
    .first<SendFactsRow>()
  const last = row?.last_body
  const sameAsLastSent = typeof last === 'string' && (await wordsHash(last)) === (await wordsHash(bodyHtml))
  const sameAsStarted = await isUnchanged(bodyHtml, await startedHashes(startedWordsHash))
  const lastAt = row?.last_at
  return { sameAsLastSent, sameAsStarted, sentInLast12Hours: row?.recent === 1, lastSentAt: typeof lastAt === 'string' ? lastAt : null }
}
