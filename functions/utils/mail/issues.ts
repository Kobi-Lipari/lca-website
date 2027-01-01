// functions/utils/mail/issues.ts
//
// The newsletter's letters (WS16 part two, page step 3), on the table
// newsletter_issues of migration 0061 (functions/db/schema.ts says what each
// column holds): a list's open letter, its save, the start of a new one and
// the last ones. The four methods under functions/api/admin/mail/newsletter/
// call these behind requireListMailer and MAIL_PAGE_ON, and so, since page
// step 6, does the test of the stored letter (letterToTest), which only reads,
// and the page's real Send, which reads its letter with letterToTest too and
// is held to sendGap before functions/utils/mail/lists.ts marks and copies it.
//
// - One open letter for a list: campaign_id and set_aside_at both empty,
//   held by the unique index newsletter_issues_one_open, and each insert
//   carries its own NOT EXISTS, as createListCampaign's insert does, so two
//   first writes at once make one letter and the other is told who made it.
// - Every write moves the version by one and requires the version it was
//   given, so a write made from an older read changes nothing and is
//   answered with who wrote last and when: the name read from members at
//   each read, never copied, and null once that account is gone.
// - What is stored is always the cleaner's own output (cleanLetterHtml):
//   the input bounded before cleaning, the cleaned letter held to
//   LETTER_MAX_BYTES, and a letter whose first heading is a smaller one
//   refused, so the email's outline never skips a level.
// - No row is deleted but a letter never sent that a person removes from
//   the last newsletters (below). A new letter sets the open one aside, its words
//   kept, when it holds any words; an open letter that holds none is reused
//   in place, as the new letter, its version moved. A start whose letter was
//   sent or set aside after it was read writes nothing and is answered with
//   who did it and when, as a save is, and never with an error.
// - Sending later (ws16-sending-next.md, Part 1), while MAIL_LATER_ON is set:
//   a save is refused inside its own UPDATE from 10 minutes before a
//   scheduled letter's time (rule 8) until 6 hours after it (rule 19); a start is refused inside each of its
//   statements while a letter holds a time or a newsletter is sending (rule
//   5); and a start writes the hash of the words it wrote (rule 13). The
//   schedule's own writes are in ./schedule.ts.
// - A club tournament announcement's club and event (WS16 part 3, change
//   B, migration 0076): a Start writes club_id, event_kind, event_id and
//   event_json on the new letter in the statement that makes it, or over the
//   open letter it reuses, as ./eventFacts checked them; the newsletter's
//   are all empty. A save never changes them, unless the PUT asked to take
//   the event's details again. A template never carries them.
// - The subject a Start writes (change D) is startSubject's
//   (domain/mail/letterSubject.ts): the month's for the newsletter, the
//   event's name and dates for an announcement, whatever the source; and
//   holdsWords compares a letter's subject to the same rule.
// - A representative's request (WS16 part 3, change F, decision 96 (5)):
//   a Start from { requestId, version } copies the request's subject and
//   cleaned words, stores no started-words hash, and in the same batch
//   marks the request being written; every write requires the request still
//   asked at the version read. A letter it sets aside, or reuses, gives its
//   own request back (asked, its link cleared). So since change F a Start
//   also writes announce_requests; nothing else here does.
// - Removing one of the last newsletters (removeLastIssue): a letter never
//   sent is deleted, the one row deleted anywhere here; a sent one is only
//   hidden from that list, for everyone, by email_campaigns.hidden_at
//   (migration 0078), its send, counts and activity rows kept; one sending,
//   or holding a time, is refused in words. Each remove writes one activity
//   row, newsletter_removed, in the same batch.
// Nothing here sends anything, and no table but newsletter_issues is
// written, but a Start's request (change F) and a remove's hidden mark and
// activity row. A save writes no activity row: the letter's own row says who
// saved it last and when.
import { LETTER_INPUT_MAX_BYTES, LETTER_MAX_BYTES, STARTERS, STARTER_IDS, TEMPLATE_NAME_MAX, type StarterId } from '../../../domain/mail/letter'
import { kindOfList, type LetterKind } from '../../../domain/mail/letterKinds'
import { TOURNAMENTS_LIST_ID } from '../../../domain/mail/lists'
import { startSubject } from '../../../domain/mail/letterSubject'
import { CLOSE_MODIFIER, GIVE_UP_MODIFIER, dropEditorForm, holdsTimeSql, sendAtWords, wordsHash } from '../../../domain/mail/sendLater'
import { auditId } from '../admin/auditId'
import { giveUpModifier } from './emailPauses'
import { cleanLetterHtml } from './letterClean'
import { MAIL_LATER_ON } from './switches'
import { escapeHtmlText } from '../../../domain/format/html'

/** The most UTF-8 bytes a letter sent to be saved may hold before it is cleaned: three times the cap, to bound the work. */
export { LETTER_INPUT_MAX_BYTES }

/** The refusals of a letter's words, each said once. The save's and the start's differ only in which letter they name. */
export const LETTER_TOO_LONG = 'This letter is too long for one email. Make it shorter, then save again.'
export const LETTER_NOT_CLEAN = 'This letter holds something an email cannot keep. Take out what was pasted from another page, then save again.'
export const LETTER_STARTS_SMALL = 'This letter has a smaller heading before its first main heading. Start it with a main heading, then save again.'
export const SOURCE_TOO_LONG = 'That newsletter is too long for one email, so a letter cannot be started from it.'
export const SOURCE_NOT_CLEAN = 'That newsletter holds something an email cannot keep, so a letter cannot be started from it.'
export const SOURCE_STARTS_SMALL = 'That newsletter has a smaller heading before its first main heading, so a letter cannot be started from it.'

/** The 409's words: a save refused, with nothing written, and why. */
export const CHANGED_SINCE_READ = 'Someone saved this letter after you opened it, so your words were not saved.'
export const SENT_SINCE_READ = 'This letter was sent after you opened it, so your words were not saved.'
export const SET_ASIDE_SINCE_READ = 'A new letter took this one\'s place after you opened it, so your words were not saved.'
/** A start refused, with nothing written: someone wrote to the open letter, or made one, as it was started. */
export const CHANGED_WHILE_STARTING = 'Someone saved the newsletter\'s letter just now, so no new letter was started. Look at their letter, then try again.'
/** A start refused, with nothing written: the letter it read was sent before it could write. */
export const SENT_WHILE_STARTING = 'The newsletter\'s letter was sent just now, so no new letter was started. Try again to start the next one.'
/** A start refused, with nothing written, while a newsletter on the list is still sending (decision 56, answer 3). */
export const SENDING_WHILE_STARTING = 'A newsletter is still sending, so no new letter was started. Try again once it has gone.'

/** A start refused, with nothing written, while the newsletter's letter is scheduled: who scheduled it and for when (decision 56, answer 3). */
export function scheduledWhileStarting(sendAt: string, by: string | null): string {
  const when = sendAtWords(sendAt)?.when
  const what = when ? `for ${when}` : 'to go later'
  const lead = by ? `${by} scheduled the newsletter's letter ${what}` : `The newsletter's letter is scheduled ${what}`
  return `${lead}, so no new letter was started. To start another, choose "Do not send it" on that letter first.`
}

/** A save refused, with nothing written, once the scheduled letter has closed for changes (rule 8). */
export function closedForChanges(sendAt: string): string {
  const words = sendAtWords(sendAt)
  if (!words) return 'This letter has closed for changes before its time, so your words were not saved. To change it, change the time or choose "Do not send it".'
  return `This letter goes on ${words.when} and closed for changes at ${words.closes}, so your words were not saved. To change it, change the time or choose "Do not send it".`
}

/** One letter, as the contracts give it (newsletterLetterSchema). */
export interface Letter {
  id: string
  version: number
  monthLabel: string
  subject: string
  preheader: string
  bodyHtml: string
  createdAt: string
  updatedAt: string
  /**
   * "Add the official LCA logo" (migration 0086): present, and false, only on a letter a person turned it off for. Left
   * out, the newsletter shows the logo.
   */
  logo?: false
}

/** A list's open letter, with the name of who wrote to it last and when, and its event's stored facts (change B), if any. */
export interface OpenIssue {
  letter: Letter
  lastSavedBy: string | null
  lastSavedAt: string
  eventJson: string | null
  /** The representative's request the letter was started from (change F), or null. */
  requestId: string | null
}

/**
 * Why a write changed nothing, who made the change it lost to, by name, and when. Since sending later: 'scheduled' when
 * the newsletter's letter holds a time (who gave it, and when), 'sending' while a newsletter on the list is sending (who
 * sent it, and when), and 'closed' for a save once a scheduled letter has closed for changes (who scheduled it, and when).
 */
export interface Refusal {
  reason: 'changed' | 'sent' | 'set_aside' | 'scheduled' | 'sending' | 'closed'
  changedBy: string | null
  changedAt: string
}

/** A letter's words refused before anything is written: the status and the words to answer with. */
export interface LetterRefusal {
  status: 400 | 413
  error: string
}

interface LetterRow {
  id: string
  version: number
  month_label: string
  subject: string
  preheader: string
  body_html: string
  created_at: string
  updated_at: string
  saved_by: string | null
  event_json: string | null
  request_id?: string | null
  show_logo?: number | null
}

/** The open letter's columns and its last writer's name, as the reads below select them from `i`, joined to members as `m`. */
const LETTER_COLUMNS = 'i.id, i.version, i.month_label, i.subject, i.preheader, i.body_html, i.created_at, i.updated_at, m.full_name AS saved_by, i.event_json, i.request_id, i.show_logo'
/** A list's open letter, as the unique index holds it. */
const OPEN = 'i.campaign_id IS NULL AND i.set_aside_at IS NULL'
/**
 * The six columns of a letter's time emptied, whatever MAIL_LATER_ON says: a letter set aside, or reused as a new one,
 * keeps no time and no choice of who gets it, so no shelved row ever counts as scheduled.
 */
const NO_TIME = 'send_at = NULL, scheduled_by = NULL, scheduled_at = NULL, link_check = NULL, held_reason = NULL, send_choice = NULL'
/** A saved template, shown or removed: a row with a name of its own, which no letter has. */
const NOT_TEMPLATE = 'i.pinned_name IS NULL'
/** A saved template the chooser lists: named, and not removed. */
const SHOWN_TEMPLATE = 'i.pinned_name IS NOT NULL AND i.pinned_at IS NOT NULL'

/** A name as an account holds it, or null for an account that is gone or holds none. */
const nameOf = (name: string | null | undefined): string | null => (typeof name === 'string' && name.trim() !== '' ? name : null)

function openOf(row: LetterRow): OpenIssue {
  return {
    letter: {
      id: row.id,
      version: row.version,
      monthLabel: row.month_label,
      subject: row.subject,
      preheader: row.preheader,
      bodyHtml: row.body_html,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      ...(row.show_logo === 0 ? { logo: false as const } : {}),
    },
    lastSavedBy: nameOf(row.saved_by),
    lastSavedAt: row.updated_at,
    eventJson: row.event_json,
    requestId: row.request_id ?? null,
  }
}

const openStatement = (db: D1Database, listId: string) =>
  db.prepare(`SELECT ${LETTER_COLUMNS} FROM newsletter_issues i LEFT JOIN members m ON m.id = i.updated_by WHERE i.list_id = ?1 AND ${OPEN}`).bind(listId)

/** A list's open letter, or null when it has none. One query. */
export async function openIssue(db: D1Database, listId: string): Promise<OpenIssue | null> {
  const row = await openStatement(db, listId).first<LetterRow>()
  return row ? openOf(row) : null
}

/** Whether a cleaned letter's first heading is a smaller one: an h3 with no h2 before it. The cleaner writes each heading exactly as <h2> or <h3>. */
export function startsWithSmallHeading(cleaned: string): boolean {
  const small = cleaned.indexOf('<h3>')
  const main = cleaned.indexOf('<h2>')
  return small !== -1 && (main === -1 || small < main)
}

/**
 * Whether a cleaned letter's body is one of LCA's starters exactly as a start writes it (starterLetter), untouched, once
 * what an editor may write its own way is dropped, and nothing else: every line break, every run of spaces between two
 * tags, and then every empty paragraph. What is left must be the starter's headings alone, each an h2 holding nothing
 * but its own words, in the starter's order. Anything else is not untouched, a hidden space among it. A "<" that is a
 * word is read before anything is dropped: in the cleaner's own form every "<" before a lower-case letter or "/" starts
 * one of its tags, and any other "<" is a word, which no starter holds. Read after the drops, a "<" typed just before a
 * line break would join the words after it and pass for a tag.
 */
function untouchedStarter(body: string): boolean {
  if (/<(?![a-z/])/.test(body)) return false
  const form = dropEditorForm(body)
  return STARTER_IDS.some((id) => form === dropEditorForm(starterLetter(id)))
}

/**
 * Whether a letter holds anything a person wrote: words in its body, its headings among them, an inbox preview line, or
 * a subject other than the one a Start gives it (startSubject, since change D): its month's for the newsletter, which a
 * letter with no `kind` is, and its event's for an announcement, from its stored facts. The body is a cleaned letter, so only the kept tags, as the cleaner writes them,
 * are taken out; a "<" that is a word stays a word. A body that is one of LCA's starters untouched (untouchedStarter)
 * holds nothing a person wrote, so a start reuses that letter as it reuses a blank one. Where the words came from is
 * not read: a copy of a past letter or a send that nobody touched is set aside like any letter that holds words, kept
 * rather than guessed at. A copy whose words are themselves a starter's headings untouched reads as that starter and
 * is reused; its source is kept.
 */
export function holdsWords(letter: Pick<Letter, 'monthLabel' | 'subject' | 'preheader' | 'bodyHtml'> & { kind?: LetterKind; eventJson?: string | null }): boolean {
  const words = letter.bodyHtml
    .replace(/<\/?(?:p|br|strong|em|h2|h3|ul|ol|li|hr|a)(?: [^<>]*)?>/g, ' ')
    .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
    .trim()
  if (words !== '' && !untouchedStarter(letter.bodyHtml)) return true
  if (letter.preheader.trim() !== '') return true
  return letter.subject.trim() !== '' && letter.subject !== startSubject(letter.kind ?? 'newsletter', letter.monthLabel, letter.eventJson ?? null)
}

/** A starter's letter: each of its headings as an h2 with an empty paragraph under it, as the editor writes a part; '' for one with none. */
export function starterLetter(id: StarterId): string {
  return STARTERS[id].headings.map((heading) => `<h2>${escapeHtmlText(heading)}</h2><p></p>`).join('')
}

/**
 * A letter's words as they would be stored, in this order, or why not: over LETTER_INPUT_MAX_BYTES in UTF-8 before
 * cleaning; one the cleaner answers null for; a cleaned letter over LETTER_MAX_BYTES; and one whose first heading is a
 * smaller one. `words` gives the refusals for the letter being saved, or for the newsletter a letter is started from.
 */
export async function cleanedLetter(
  html: string,
  words: 'save' | 'start' = 'save',
  pictureOrigin?: string,
): Promise<{ cleaned: string } | { refused: LetterRefusal }> {
  const save = words === 'save'
  const bytes = (text: string) => new TextEncoder().encode(text).byteLength
  if (bytes(html) > LETTER_INPUT_MAX_BYTES) return { refused: { status: 413, error: save ? LETTER_TOO_LONG : SOURCE_TOO_LONG } }
  // pictureOrigin, the site's own address while pictures are switched on (pictureOriginFor in ./pictures), lets in a
  // picture served from it; left out, the cleaner removes every picture, as before.
  const cleaned = await cleanLetterHtml(html, pictureOrigin ? { pictureOrigin } : {})
  if (cleaned === null) return { refused: { status: 400, error: save ? LETTER_NOT_CLEAN : SOURCE_NOT_CLEAN } }
  if (bytes(cleaned) > LETTER_MAX_BYTES) return { refused: { status: 413, error: save ? LETTER_TOO_LONG : SOURCE_TOO_LONG } }
  if (startsWithSmallHeading(cleaned)) return { refused: { status: 400, error: save ? LETTER_STARTS_SMALL : SOURCE_STARTS_SMALL } }
  return { cleaned }
}

/** The 409's words for a refusal's reason. */
export function refusalWords(reason: Refusal['reason']): string {
  return reason === 'sent' ? SENT_SINCE_READ : reason === 'set_aside' ? SET_ASIDE_SINCE_READ : CHANGED_SINCE_READ
}

/** A start's 409 words for a refusal's reason: a letter sent as it was started has its own, and any other is a write to the letter. */
export function startRefusalWords(reason: Refusal['reason']): string {
  return reason === 'sent' ? SENT_WHILE_STARTING : CHANGED_WHILE_STARTING
}

/** A letter's state as a write that changed nothing reads it: its last write, its send or its setting aside, and who did each. */
export interface StateRow {
  version: number
  updated_at: string
  campaign_id: string | null
  set_aside_at: string | null
  saved_by: string | null
  sent_at: string | null
  sent_by: string | null
  /** Read by letterStateStatement alone: the letter's time, when it was given and by whom, and 1 while it is closed for changes. */
  send_at?: string | null
  scheduled_at?: string | null
  scheduled_by_name?: string | null
  closed?: number
}

/**
 * One letter of a list by its id, as StateRow, with its last writer's name and its send's maker and time, and its
 * schedule; nothing for a letter not the list's. A save, a start, the schedule's writes and the page's send
 * (createLetterCampaign) each read it in their own batch. `modifier`, here and in busyStatement, is giveUpModifier's answer.
 */
export const letterStateStatement = (db: D1Database, id: string, listId: string, modifier: string = GIVE_UP_MODIFIER) =>
  db
    .prepare(
      `SELECT i.version, i.updated_at, i.campaign_id, i.set_aside_at, m.full_name AS saved_by, c.created_at AS sent_at, s.full_name AS sent_by,
              i.send_at, i.scheduled_at, k.full_name AS scheduled_by_name,
              (i.send_at IS NOT NULL AND i.send_at <= datetime('now', ?3) AND i.send_at >= datetime('now', ?4)) AS closed
         FROM newsletter_issues i
         LEFT JOIN members m ON m.id = i.updated_by
         LEFT JOIN email_campaigns c ON c.id = i.campaign_id
         LEFT JOIN members s ON s.id = c.created_by
         LEFT JOIN members k ON k.id = i.scheduled_by
        WHERE i.id = ?1 AND i.list_id = ?2`,
    )
    .bind(id, listId, CLOSE_MODIFIER, modifier)

/** What keeps a list from a new letter or a time (decision 56, answer 3): its letter that holds a time, or a send that is sending. */
export interface BusyRow {
  kind: 'scheduled' | 'sending'
  send_at: string | null
  at: string
  by_name: string | null
}

/**
 * The list's letter that holds a time, unsent and not set aside, with who gave it and when, and the list's sends that are sending, with
 * who made each and when: the scheduled letter first. A start, the schedule's writes and Group email's plain newsletter
 * read it in the batch that wrote nothing, to say why.
 */
export const busyStatement = (db: D1Database, listId: string, modifier: string = GIVE_UP_MODIFIER) =>
  db
    .prepare(
      `SELECT kind, send_at, at, by_name FROM (
         SELECT 'scheduled' AS kind, i.send_at AS send_at, COALESCE(i.scheduled_at, i.updated_at) AS at, k.full_name AS by_name, 0 AS ord
           FROM newsletter_issues i LEFT JOIN members k ON k.id = i.scheduled_by
          WHERE i.list_id = ?1 AND ${holdsTimeSql('i.send_at', modifier)} AND i.campaign_id IS NULL AND i.set_aside_at IS NULL
         UNION ALL
         SELECT 'sending', NULL, c.created_at, s.full_name, 1
           FROM email_campaigns c LEFT JOIN members s ON s.id = c.created_by
          WHERE c.list_id = ?1 AND c.status = 'sending'
       ) ORDER BY ord, at LIMIT 1`,
    )
    .bind(listId)

/** A busy row as the refusal of a write that lost to it, in the 409's own shape, and its words for a start. */
export function busyRefusal(row: BusyRow): { refused: Refusal; words: string } {
  const refused: Refusal = { reason: row.kind, changedBy: nameOf(row.by_name), changedAt: row.at }
  const words = row.kind === 'scheduled' && row.send_at ? scheduledWhileStarting(row.send_at, refused.changedBy) : SENDING_WHILE_STARTING
  return { refused, words }
}

/**
 * The letter a test or a send names, read as it is stored, when it is the list's open letter at the version given; else why not,
 * in the refusal a save at that version gets (refusalOf): sent, set aside, or written to since; or not found for a
 * letter that is not the list's, whether or not it is another's. One query, and nothing written.
 */
export async function letterToTest(db: D1Database, listId: string, id: string, version: number): Promise<{ letter: Letter } | { refused: Refusal } | { notFound: true }> {
  const row = await db
    .prepare(
      `SELECT ${LETTER_COLUMNS}, i.campaign_id, i.set_aside_at, c.created_at AS sent_at, s.full_name AS sent_by
         FROM newsletter_issues i
         LEFT JOIN members m ON m.id = i.updated_by
         LEFT JOIN email_campaigns c ON c.id = i.campaign_id
         LEFT JOIN members s ON s.id = c.created_by
        WHERE i.id = ?1 AND i.list_id = ?2`,
    )
    .bind(id, listId)
    .first<LetterRow & StateRow>()
  if (!row) return { notFound: true }
  if (row.campaign_id !== null || row.set_aside_at !== null || row.version !== version) return { refused: refusalOf(row) }
  return { letter: openOf(row).letter }
}

/** Whether a stored letter's body holds any words, its headings among them: its text once the cleaner's tags and the spaces are taken out. */
export function bodyHasWords(bodyHtml: string): boolean {
  return bodyHtml.replace(/<\/?(?:p|br|strong|em|h2|h3|ul|ol|li|hr|a)(?: [^<>]*)?>/g, ' ').replace(/&nbsp;|&#160;|&#xa0;/gi, ' ').trim() !== ''
}

/**
 * What a letter lacks before the page's real Send, or null when it lacks nothing: a subject, and words a person wrote.
 * A starter's headings left untouched (untouchedStarter) are not words a person wrote, so such a letter is refused as
 * one with no words, where a test of it is not. Where the send and the page read it the same way,
 * src/areas/admin/newsletter/useIssue.ts keeps the page's copy.
 */
export function sendGap(letter: Pick<Letter, 'subject' | 'bodyHtml'>): 'subject' | 'words' | 'both' | null {
  const noSubject = letter.subject.trim() === ''
  const words = bodyHasWords(letter.bodyHtml) && !untouchedStarter(letter.bodyHtml)
  if (noSubject && !words) return 'both'
  if (noSubject) return 'subject'
  return words ? null : 'words'
}

/** Why a write to a letter changed nothing, as the letter now stands: it was sent, it was set aside, or it was written to since it was read. */
export function refusalOf(row: StateRow): Refusal {
  if (row.campaign_id !== null) return { reason: 'sent', changedBy: nameOf(row.sent_by), changedAt: row.sent_at ?? row.updated_at }
  if (row.set_aside_at !== null) return { reason: 'set_aside', changedBy: nameOf(row.saved_by), changedAt: row.set_aside_at }
  return { reason: 'changed', changedBy: nameOf(row.saved_by), changedAt: row.updated_at }
}

export interface SaveArgs {
  listId: string
  /** The letter the page read, or null for the first save when it read none. */
  id: string | null
  /** The version the page read; not read when id is null. */
  version: number
  monthLabel: string
  subject: string
  preheader: string
  /** The letter as cleanedLetter answered it, never what the page sent. */
  bodyHtml: string
  /** The member saving it. */
  by: string
  /**
   * "Add the official LCA logo" (migration 0086), written in the same statement as the words when the page names it;
   * left out, a save leaves the choice as it is, and a first save leaves it empty, which shows the logo.
   */
  logo?: boolean
  /**
   * A club tournament announcement's club and facts taken again (the PUT's takeEventFacts, WS16 part 3, change B), as
   * announcementRetaken in ./eventFacts checked them, written in the same statement as the words. Left out, a save
   * never changes the club or the facts.
   */
  retaken?: { clubId: string | null; eventJson: string }
}

export type SaveResult =
  | { saved: { id: string; version: number; savedAt: string } }
  | { refused: Refusal }
  | { closed: Refusal & { words: string } }
  | { notFound: true }

/**
 * Saves the open letter of a list, in one db.batch, which D1 runs as one transaction: one statement that writes the
 * letter and its three plain fields WHERE id = ? AND version = ? AND campaign_id IS NULL AND set_aside_at IS NULL and
 * moves the version by one, then one read of the letter as it now stands. With id null the statement is the insert of
 * the list's open letter at version 1, WHERE NOT EXISTS an open letter for the list. When the statement changed nothing,
 * the read says why, and nothing was written: the letter is not this list's (not found), or it was sent, or set aside,
 * or written to since the version given ('changed'), each with who did it and when.
 */
export async function saveIssue(db: D1Database, args: SaveArgs): Promise<SaveResult> {
  const logo = args.logo === undefined ? null : args.logo ? 1 : 0
  if (args.id === null) {
    const [insert, read] = await db.batch([
      db
        .prepare(
          `INSERT INTO newsletter_issues (id, list_id, month_label, subject, preheader, body_html, version, created_by, updated_by${logo === null ? '' : ', show_logo'})
           SELECT lower(hex(randomblob(16))), ?1, ?2, ?3, ?4, ?5, 1, ?6, ?6${logo === null ? '' : ', ?7'}
            WHERE NOT EXISTS (SELECT 1 FROM newsletter_issues i WHERE i.list_id = ?1 AND ${OPEN})`,
        )
        .bind(args.listId, args.monthLabel, args.subject, args.preheader, args.bodyHtml, args.by, ...(logo === null ? [] : [logo])),
      openStatement(db, args.listId),
    ])
    // The batch is one transaction, so the list now has an open letter: the one this insert made, or the one that kept
    // it from being made. Were it ever to have none, the save is answered as not found, never with an error.
    const row = (read.results as LetterRow[])[0]
    if (!row) return { notFound: true }
    if (insert.meta.changes === 1) return { saved: { id: row.id, version: row.version, savedAt: row.updated_at } }
    return { refused: { reason: 'changed', changedBy: nameOf(row.saved_by), changedAt: row.updated_at } }
  }

  // Rule 8: while MAIL_LATER_ON is set, a scheduled letter closes for changes CLOSE_MINUTES before its time, here in the
  // UPDATE's own WHERE, so no save can land between a read and the send. From GIVE_UP_HOURS past its time it is a draft
  // again (rule 19), which may be saved whether or not the worker has run: the worker never sends it.
  const modifier = await giveUpModifier(db)
  const retaken = args.retaken ? ', club_id = ?12, event_json = ?13' : ''
  const logoSet = logo === null ? '' : `, show_logo = ?${args.retaken ? 14 : 12}`
  const [update, read] = await db.batch([
    db
      .prepare(
        `UPDATE newsletter_issues
            SET month_label = ?4, subject = ?5, preheader = ?6, body_html = ?7, version = version + 1, updated_by = ?8, updated_at = datetime('now')${retaken}${logoSet}
          WHERE id = ?1 AND list_id = ?2 AND version = ?3 AND campaign_id IS NULL AND set_aside_at IS NULL
            AND (?9 = 0 OR send_at IS NULL OR send_at > datetime('now', ?10) OR send_at < datetime('now', ?11))`,
      )
      .bind(
        args.id, args.listId, args.version, args.monthLabel, args.subject, args.preheader, args.bodyHtml, args.by, MAIL_LATER_ON ? 1 : 0, CLOSE_MODIFIER, modifier,
        ...(args.retaken ? [args.retaken.clubId, args.retaken.eventJson] : []),
        ...(logo === null ? [] : [logo]),
      ),
    letterStateStatement(db, args.id, args.listId, modifier),
  ])
  const row = (read.results as StateRow[])[0]
  if (!row) return { notFound: true }
  if (update.meta.changes === 1) return { saved: { id: args.id, version: row.version, savedAt: row.updated_at } }
  if (row.campaign_id === null && row.set_aside_at === null && row.version === args.version && row.closed === 1 && row.send_at) {
    const refused: Refusal = { reason: 'closed', changedBy: nameOf(row.scheduled_by_name), changedAt: row.scheduled_at ?? row.updated_at }
    return { closed: { ...refused, words: closedForChanges(row.send_at) } }
  }
  return { refused: refusalOf(row) }
}

/**
 * Where a new letter's words come from, as the start's contract reads it: a starter, a past letter, a send, or a saved
 * template; since change F, a representative's request at the version read.
 */
export type StartFrom = StarterId | { issueId: string } | { campaignId: string } | { templateId: string } | { requestId: string; version: number }

export interface StartArgs {
  listId: string
  from: StartFrom
  /**
   * A club tournament announcement's club and event (WS16 part 3, change B), as announcementToStart in ./eventFacts
   * checked them: written on the new letter in the statement that makes it, or over the open letter it reuses. Null or
   * left out for the newsletter, whose letters carry none. Never taken from the letter or send the words come from.
   */
  announcement?: { clubId: string | null; eventKind: string; eventId: string; eventJson: string } | null
  /** The site's own address while pictures are switched on (pictureOriginFor in ./pictures): the words keep their pictures. */
  pictureOrigin?: string
  /**
   * The month the new letter is for, as the band writes it. Its subject is startSubject's: that month's for the
   * newsletter, and the event's for an announcement (change D).
   */
  monthLabel: string
  /** The member starting it. */
  by: string
}

export type StartResult =
  | { started: OpenIssue }
  | { refused: Refusal }
  | { busy: { refused: Refusal; words: string } }
  | { letterRefused: LetterRefusal }
  | { notFound: true }
  | { requestNotWaiting: true }

/** A request a letter starts from, on LCA tournament email alone, while it is asked at the version read: its subject and words. */
async function requestSource(db: D1Database, listId: string, from: { requestId: string; version: number }): Promise<{ subject: string; body_html: string } | null> {
  if (listId !== TOURNAMENTS_LIST_ID) return null
  return db
    .prepare(`SELECT subject, body_html FROM announce_requests WHERE id = ?1 AND version = ?2 AND status = 'asked' AND event_kind = 'tournament'`)
    .bind(from.requestId, from.version)
    .first<{ subject: string; body_html: string }>()
}

/**
 * The words a new letter starts from, as stored before they are cleaned again: a starter's, a past letter's of the list,
 * a send's on the list, or a saved template's of the list while it shows. A template is never a past letter, so a
 * template's id given as a past letter's is not found, as a removed template is.
 */
async function sourceWords(db: D1Database, listId: string, from: StartFrom): Promise<string | null> {
  if (typeof from === 'string') return starterLetter(from)
  if ('requestId' in from) return (await requestSource(db, listId, from))?.body_html ?? null
  if ('templateId' in from && typeof from.templateId === 'string') {
    const row = await db.prepare(`SELECT body_html FROM newsletter_issues i WHERE i.id = ?1 AND i.list_id = ?2 AND ${SHOWN_TEMPLATE}`).bind(from.templateId, listId).first<{ body_html: string }>()
    return row?.body_html ?? null
  }
  if ('issueId' in from && typeof from.issueId === 'string') {
    const row = await db.prepare(`SELECT body_html FROM newsletter_issues i WHERE i.id = ?1 AND i.list_id = ?2 AND ${NOT_TEMPLATE}`).bind(from.issueId, listId).first<{ body_html: string }>()
    return row?.body_html ?? null
  }
  const campaignId = (from as { campaignId: string }).campaignId
  const row = await db.prepare('SELECT body_html FROM email_campaigns WHERE id = ?1 AND list_id = ?2').bind(campaignId, listId).first<{ body_html: string }>()
  return row?.body_html ?? null
}

/**
 * Starts a new letter for a list, from a blank letter, one of LCA's starters, a past letter of the list or a newsletter
 * sent on it, whose words are cleaned as they are copied and refused in words when cleanedLetter refuses them. A letter
 * or a send that is not this list's is not found, whether or not it is another's. Then one db.batch, one transaction:
 * - an open letter that holds words (holdsWords) is set aside, its words kept, with who did it and when and its version
 *   moved, only at the version read, and the new letter is inserted only once that letter is set aside and while the
 *   list then has no open letter;
 * - an open letter that holds none is reused in place: the new letter's words, month, subject and preview line are
 *   written over it, it is named as started by this member now, and its version moves, only at the version read;
 * - with no open letter, the new letter is inserted only while the list has none;
 * then one read of the open letter and, when a letter was open, one of that letter as it now stands. When the write made
 * nothing, the start is refused with who and when, nothing written: 'changed' when someone wrote to the open letter, or
 * made one, after it was read, and 'sent' or 'set_aside' when the letter read was sent or set aside since and nothing
 * took its place. The new letter's month is the one given, its subject startSubject's (the month's, or since change D an
 * announcement's event's), and its preview line empty.
 *
 * Sending later (rule 5), while MAIL_LATER_ON is set: each of the three statements also requires, in its own WHERE,
 * that no letter of the list holds a time and that no send on the list is sending, so a scheduled letter is never set
 * aside, reused or shelved, and a start against it changes no row; it is answered 'scheduled' or 'sending' in words
 * (busyStatement). A start writes the hash of the words it wrote into started_words_hash (rule 13). Whatever the
 * switch, the letter it sets aside or reuses keeps no time (NO_TIME), and a letter set aside never counts as holding one.
 *
 * Since change F, `from` may be a representative's request at the version read: the letter takes its subject and words
 * and its request_id, with no started-words hash; each write above also requires the request still asked at that
 * version; the request then becomes being written, by this member, in the same batch. The letter set aside by this
 * Start, and the open letter it reuses, each give their own request back to asked, and the set-aside one loses its
 * link. A request that is no longer asked at that version, before or during the batch, is answered requestNotWaiting.
 */
export async function startIssue(db: D1Database, args: StartArgs): Promise<StartResult> {
  const fromRequest = typeof args.from === 'object' && 'requestId' in args.from ? args.from : null
  const request = fromRequest ? await requestSource(db, args.listId, fromRequest) : null
  if (fromRequest && !request) return { requestNotWaiting: true }
  const words = request ? request.body_html : await sourceWords(db, args.listId, args.from)
  if (words === null) return { notFound: true }
  const letter = await cleanedLetter(words, 'start', args.pictureOrigin)
  if ('refused' in letter) return { letterRefused: letter.refused }

  const kind = kindOfList(args.listId) ?? 'newsletter'
  // Change F: a request's letter takes the request's subject, and no started-words hash, since the representative's
  // words are not words the letter was given: a letter holding them is sendable as they stand.
  const subject = request ? request.subject : startSubject(kind, args.monthLabel, args.announcement?.eventJson ?? null)
  const hash = request ? null : await wordsHash(letter.cleaned)
  const later = MAIL_LATER_ON ? 1 : 0
  const modifier = await giveUpModifier(db)
  const event = args.announcement ?? null
  /** The four columns of an announcement's club and event, bound after each statement's own: all null for the newsletter. */
  const eventBinds = [event?.clubId ?? null, event?.eventKind ?? null, event?.eventId ?? null, event?.eventJson ?? null]
  /** The request the letter is started from and the version read (change F), bound after each write's own: both null otherwise. */
  const requestBinds = [fromRequest?.requestId ?? null, fromRequest?.version ?? null]
  /** Change F: every write requires the request it starts from to be still asked, at the version read. */
  const waiting = (id: string, version: string) =>
    `(${id} IS NULL OR EXISTS (SELECT 1 FROM announce_requests r WHERE r.id = ${id} AND r.status = 'asked' AND r.version = ${version}))`
  const open = await openIssue(db, args.listId)
  /** Rule 5, written into each statement: no letter of the list (bound at ?list) holds a time and no send on it is sending. */
  const free = (list: string, laterAt: string) =>
    `(${laterAt} = 0 OR (NOT EXISTS (SELECT 1 FROM newsletter_issues j WHERE j.list_id = ${list} AND ${holdsTimeSql('j.send_at', modifier)} AND j.campaign_id IS NULL AND j.set_aside_at IS NULL)
                        AND NOT EXISTS (SELECT 1 FROM email_campaigns c WHERE c.list_id = ${list} AND c.status = 'sending')))`
  /** The new letter, made only while the list has no open letter and, when it takes the place of `replaces`, only once that one is set aside. */
  const insert = (replaces: string | null) =>
    db
      .prepare(
        `INSERT INTO newsletter_issues (id, list_id, month_label, subject, preheader, body_html, version, created_by, updated_by, started_words_hash,
                                        club_id, event_kind, event_id, event_json, request_id)
         SELECT lower(hex(randomblob(16))), ?1, ?2, ?3, '', ?4, 1, ?5, ?5, ?7, ?9, ?10, ?11, ?12, ?13
          WHERE NOT EXISTS (SELECT 1 FROM newsletter_issues i WHERE i.list_id = ?1 AND ${OPEN})
            AND (?6 IS NULL OR EXISTS (SELECT 1 FROM newsletter_issues i WHERE i.id = ?6 AND i.set_aside_at IS NOT NULL))
            AND ${free('?1', '?8')} AND ${waiting('?13', '?14')}`,
      )
      .bind(args.listId, args.monthLabel, subject, letter.cleaned, args.by, replaces, hash, later, ...eventBinds, ...requestBinds)
  /**
   * Change F: a request goes back to asked, its starter cleared and its version moved, while it is being written and no
   * open letter carries it. `letter` is the statement's condition on the letter that carried it.
   */
  const backToAsked = (sql: string) =>
    `UPDATE announce_requests SET status = 'asked', started_by = NULL, version = version + 1, updated_at = datetime('now')
      WHERE status = 'being_written' AND ${sql}
        AND NOT EXISTS (SELECT 1 FROM newsletter_issues j WHERE j.request_id = announce_requests.id AND j.campaign_id IS NULL AND j.set_aside_at IS NULL)`
  /** Change F: the request the new letter carries becomes being written, by this member, once that letter is the open one. */
  const beingWritten = () =>
    db
      .prepare(
        `UPDATE announce_requests SET status = 'being_written', started_by = ?3, version = version + 1, updated_at = datetime('now')
          WHERE id = ?1 AND status = 'asked' AND version = ?2
            AND EXISTS (SELECT 1 FROM newsletter_issues i WHERE i.request_id = ?1 AND i.list_id = ?4 AND ${OPEN})`,
      )
      .bind(fromRequest?.requestId ?? null, fromRequest?.version ?? null, args.by, args.listId)

  let statements: D1PreparedStatement[]
  let writeAt: number
  if (open === null) {
    statements = [insert(null)]
    writeAt = 0
  } else if (holdsWords({ ...open.letter, kind, eventJson: open.eventJson })) {
    statements = [
      db
        .prepare(
          `UPDATE newsletter_issues
              SET set_aside_at = datetime('now'), version = version + 1, updated_by = ?4, updated_at = datetime('now'), ${NO_TIME}
            WHERE id = ?1 AND list_id = ?2 AND version = ?3 AND campaign_id IS NULL AND set_aside_at IS NULL
              AND ${free('?2', '?5')} AND ${waiting('?6', '?7')}`,
        )
        .bind(open.letter.id, args.listId, open.letter.version, args.by, later, ...requestBinds),
    ]
    if (open.requestId !== null) {
      // Change F: the letter this Start set aside (at the version after the one read) gives its request back, and its link.
      const setAside = `EXISTS (SELECT 1 FROM newsletter_issues i WHERE i.id = ?2 AND i.set_aside_at IS NOT NULL AND i.version = ?3 AND i.request_id = ?1)`
      statements.push(
        db.prepare(`${backToAsked(`id = ?1 AND ${setAside}`)}`).bind(open.requestId, open.letter.id, open.letter.version + 1),
        db
          .prepare(`UPDATE newsletter_issues SET request_id = NULL WHERE id = ?1 AND set_aside_at IS NOT NULL AND version = ?2 AND request_id = ?3`)
          .bind(open.letter.id, open.letter.version + 1, open.requestId),
      )
    }
    writeAt = statements.length
    statements.push(insert(open.letter.id))
  } else {
    statements = [
      db
        .prepare(
          `UPDATE newsletter_issues
              SET month_label = ?4, subject = ?5, preheader = '', body_html = ?6, version = version + 1, started_words_hash = ?8, ${NO_TIME},
                  created_by = ?7, created_at = datetime('now'), updated_by = ?7, updated_at = datetime('now'),
                  club_id = ?10, event_kind = ?11, event_id = ?12, event_json = ?13, request_id = ?14
            WHERE id = ?1 AND list_id = ?2 AND version = ?3 AND campaign_id IS NULL AND set_aside_at IS NULL
              AND ${free('?2', '?9')} AND ${waiting('?14', '?15')}`,
        )
        .bind(open.letter.id, args.listId, open.letter.version, args.monthLabel, subject, letter.cleaned, args.by, hash, later, ...eventBinds, ...requestBinds),
    ]
    writeAt = 0
    if (open.requestId !== null) {
      // Change F, the gap change B left: the reused letter's old request goes back to asked once the reuse took, which
      // its version and its new link (another request, or none) show.
      statements.push(
        db
          .prepare(backToAsked(`id = ?1 AND EXISTS (SELECT 1 FROM newsletter_issues i WHERE i.id = ?2 AND i.version = ?3 AND i.request_id IS ?4)`))
          .bind(open.requestId, open.letter.id, open.letter.version + 1, fromRequest?.requestId ?? null),
      )
    }
  }
  if (fromRequest) statements.push(beingWritten())

  const reads = [openStatement(db, args.listId), busyStatement(db, args.listId, modifier)]
  if (open !== null) reads.push(letterStateStatement(db, open.letter.id, args.listId))
  const results = await db.batch([...statements, ...reads])
  const wrote = results[writeAt]?.meta.changes === 1
  const now = (results[statements.length]?.results as LetterRow[] | undefined)?.[0]
  if (now && wrote) return { started: openOf(now) }
  // Change F: a request withdrawn, saved, declined or started by someone else since it was read is named first.
  if (fromRequest && !(await requestSource(db, args.listId, fromRequest))) return { requestNotWaiting: true }
  const busy = (results[statements.length + 1]?.results as BusyRow[] | undefined)?.[0]
  const read = open === null ? undefined : (results[statements.length + 2]?.results as StateRow[] | undefined)?.[0]
  // A letter given a time is named first; a send that is sending is named unless it is the very letter read, which is
  // answered as sent, in its own words, as before.
  if (!wrote && later === 1 && busy && (busy.kind === 'scheduled' || !read || read.campaign_id === null)) return { busy: busyRefusal(busy) }
  if (now) return { refused: { reason: 'changed', changedBy: nameOf(now.saved_by), changedAt: now.updated_at } }
  // Nothing was written and the list has no open letter: the letter read was sent, or set aside, after it was read, and
  // nothing took its place, so the start is refused with who did that and when, as a save to that letter would be.
  // Not found answers what can hardly happen, since the batch is one transaction and only a letter set aside is ever
  // deleted: no letter read and none made, or the letter read set aside and removed meanwhile. It is never an error.
  return read ? { refused: refusalOf(read) } : { notFound: true }
}

/** One of the last newsletters, as the contracts give it (lastNewsletterSchema). */
export interface LastNewsletter {
  issueId: string | null
  campaignId: string | null
  monthLabel: string
  subject: string
  state: 'sending' | 'completed' | 'failed' | 'set_aside'
  at: string
  by: string | null
  totalRecipients: number | null
}

/**
 * The last newsletters of a list, at most 20, newest first, without their words: each letter sent, with its send's
 * status, time, sender and count; each letter set aside, with when and by whom; and each send on the list that has no
 * letter, a newsletter sent from the plain tab, with its own. Who is named as the open letter names a person. A saved
 * template, shown or removed, is never listed, and neither is a send removed from this list (removeLastIssue). One query.
 */
export async function lastIssues(db: D1Database, listId: string): Promise<LastNewsletter[]> {
  const { results } = await db
    .prepare(
      `SELECT x.issue_id, x.campaign_id, x.month_label, x.subject, x.state, x.at, m.full_name AS by_name, x.total_recipients
         FROM (
           SELECT i.id AS issue_id, i.campaign_id AS campaign_id, i.month_label AS month_label, COALESCE(c.subject, i.subject) AS subject,
                  CASE WHEN i.campaign_id IS NULL THEN 'set_aside' ELSE COALESCE(c.status, 'completed') END AS state,
                  CASE WHEN i.campaign_id IS NULL THEN i.set_aside_at ELSE COALESCE(c.created_at, i.updated_at) END AS at,
                  CASE WHEN i.campaign_id IS NULL THEN i.updated_by ELSE c.created_by END AS by_id,
                  c.total_recipients AS total_recipients, i.rowid AS seq, 0 AS kind
             FROM newsletter_issues i LEFT JOIN email_campaigns c ON c.id = i.campaign_id
            WHERE i.list_id = ?1 AND (i.campaign_id IS NOT NULL OR i.set_aside_at IS NOT NULL) AND ${NOT_TEMPLATE} AND c.hidden_at IS NULL
           UNION ALL
           SELECT NULL, c.id, '', c.subject, c.status, c.created_at, c.created_by, c.total_recipients, c.rowid, 1
             FROM email_campaigns c
            WHERE c.list_id = ?1 AND c.hidden_at IS NULL AND NOT EXISTS (SELECT 1 FROM newsletter_issues i WHERE i.campaign_id = c.id)
         ) x
         LEFT JOIN members m ON m.id = x.by_id
        ORDER BY x.at DESC, x.seq DESC, x.kind
        LIMIT 20`,
    )
    .bind(listId)
    .all<{
      issue_id: string | null; campaign_id: string | null; month_label: string; subject: string; state: LastNewsletter['state']
      at: string; by_name: string | null; total_recipients: number | null
    }>()
  return (results ?? []).map((row) => ({
    issueId: row.issue_id,
    campaignId: row.campaign_id,
    monthLabel: row.month_label,
    subject: row.subject,
    state: row.state,
    at: row.at,
    by: nameOf(row.by_name),
    totalRecipients: row.total_recipients,
  }))
}

/** One of the last newsletters as a remove names it: a letter by its id, or a send with no letter by its send's id. */
export type LastIssueRef = { issueId: string } | { campaignId: string }

/** A remove of a newsletter no longer on the list: removed by someone else, or by this same press a moment ago. */
export const LAST_GONE = 'This newsletter is no longer on the list. Someone may have removed it already.'
/** A remove refused while the newsletter is being sent. */
export const LAST_SENDING = 'This newsletter is still being sent, so it cannot be removed. Try again once it has gone.'
/** A remove refused while the letter holds a time to be sent. */
export const LAST_SCHEDULED = 'This letter is scheduled to be sent, so it cannot be removed. Choose "Do not send it" on it first.'

/** What a remove did: deleted a letter never sent, hid a sent one, or nothing, with why. */
export type RemoveLastResult = { removed: 'deleted' | 'hidden' } | { notFound: true } | { refused: string }

interface RemoveRow {
  issue_id: string | null
  campaign_id: string | null
  set_aside_at: string | null
  send_at: string | null
  month_label: string
  subject: string
  status: string | null
  hidden_at: string | null
}

/**
 * Takes one of the last newsletters out of a list's "Your last newsletters", for everyone who may send that list, the
 * rule written once for the page's Remove:
 * - a letter never sent (set aside) is deleted, its row and words gone for good;
 * - a sent letter, or a send from the plain tab, is hidden from the list only (email_campaigns.hidden_at): the send,
 *   its counts, its recipients and its activity rows are kept, and every other page that shows it still does;
 * - a send that is still sending, or a letter that holds a time, is refused in words, nothing written;
 * - one not on the list, or already removed (a second press), is not found, nothing written.
 * Each remove that takes writes one activity row, newsletter_removed, in the remover's name, in the same batch and only
 * when the remove's own statement changed a row, so a press that lost to another writes none. A remover whose account
 * is gone by then removes nothing, so no remove is ever left out of the activity log.
 */
export async function removeLastIssue(db: D1Database, args: { listId: string; ref: LastIssueRef; by: string }): Promise<RemoveLastResult> {
  const row = 'issueId' in args.ref
    ? await db
        .prepare(
          `SELECT i.id AS issue_id, i.campaign_id, i.set_aside_at, i.send_at, i.month_label, COALESCE(c.subject, i.subject) AS subject, c.status, c.hidden_at
             FROM newsletter_issues i LEFT JOIN email_campaigns c ON c.id = i.campaign_id
            WHERE i.id = ?1 AND i.list_id = ?2 AND ${NOT_TEMPLATE}`,
        )
        .bind(args.ref.issueId, args.listId)
        .first<RemoveRow>()
    : await db
        .prepare(
          `SELECT NULL AS issue_id, c.id AS campaign_id, NULL AS set_aside_at, NULL AS send_at, '' AS month_label, c.subject, c.status, c.hidden_at
             FROM email_campaigns c WHERE c.id = ?1 AND c.list_id = ?2`,
        )
        .bind(args.ref.campaignId, args.listId)
        .first<RemoveRow>()
  if (!row) return { notFound: true }
  if (row.campaign_id === null && row.send_at !== null) return { refused: LAST_SCHEDULED }
  if (row.campaign_id === null && row.set_aside_at === null) return { notFound: true }
  if (row.status === 'sending') return { refused: LAST_SENDING }
  if (row.hidden_at !== null) return { notFound: true }

  const deleting = row.campaign_id === null
  const detail = JSON.stringify({
    list: args.listId,
    issueId: row.issue_id,
    campaignId: row.campaign_id,
    month: row.month_label,
    removed: deleting ? 'deleted' : 'hidden',
  })
  const label = row.subject.trim() !== '' ? row.subject : row.month_label
  const [write] = await db.batch([
    deleting
      ? db
          .prepare(
            `DELETE FROM newsletter_issues
              WHERE id = ?1 AND list_id = ?2 AND campaign_id IS NULL AND set_aside_at IS NOT NULL AND send_at IS NULL AND pinned_name IS NULL
                AND EXISTS (SELECT 1 FROM members WHERE id = ?3)`,
          )
          .bind(row.issue_id, args.listId, args.by)
      : db
          .prepare(
            `UPDATE email_campaigns SET hidden_at = datetime('now')
              WHERE id = ?1 AND hidden_at IS NULL AND status <> 'sending' AND EXISTS (SELECT 1 FROM members WHERE id = ?2)`,
          )
          .bind(row.campaign_id, args.by),
    // changes() is the remove's own count, the statement just before this one in the batch's one transaction.
    db
      .prepare(
        `INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_member_id, target_label, detail)
         SELECT ?1, m.id, m.email, 'newsletter_removed', NULL, ?2, ?3
           FROM members m
          WHERE m.id = ?4 AND changes() = 1`,
      )
      .bind(auditId(), label, detail, args.by),
  ])
  if (write?.meta.changes === 1) return { removed: deleting ? 'deleted' : 'hidden' }
  // Lost to another write between the read and the remove: a second press, or a send that started meanwhile.
  if (!deleting) {
    const now = await db.prepare('SELECT status, hidden_at FROM email_campaigns WHERE id = ?1').bind(row.campaign_id).first<{ status: string; hidden_at: string | null }>()
    if (now?.status === 'sending' && now.hidden_at === null) return { refused: LAST_SENDING }
  }
  return { notFound: true }
}

// Saved templates. A saved template is a row of newsletter_issues of its own: a copy of a letter's words, set aside
// from the start (set_aside_at), so it is never the open letter and never sent, with pinned_at, when it was saved, and
// pinned_name, its name. It shows while pinned_at is set. Remove clears pinned_at and keeps the name and the words, so
// no row is deleted, and a removed template is listed nowhere. Everyone requireListMailer admits sees and changes the
// same ones, as they do the open letter. Its month, subject and preview line are always empty: only the body is kept,
// as a past newsletter gives only its body to a start.

/** The longest name a saved template may have, once cleaned: one number for the server and the page (domain/mail/letter.ts). */
export { TEMPLATE_NAME_MAX }
/** The most saved templates a list shows at once. */
export const TEMPLATES_MAX = 40
/** A template refused because its letter holds no words. */
export const TEMPLATE_EMPTY = 'This letter has no words yet, so it cannot be saved as a template.'
/** The save past TEMPLATES_MAX, refused. */
export const TEMPLATES_FULL = `There are already ${TEMPLATES_MAX} saved templates. Remove one, then save this one.`
/** A name another shown template already has, in any case, refused in its own words. */
export const templateNameTaken = (name: string) => `A template is already called ${name}. Choose another name.`
/** A rename or a remove refused, with nothing written: someone wrote to the template after the list was read. */
export const TEMPLATE_CHANGED = 'Someone changed this template after you opened the list, so nothing was changed.'

/** One saved template, as the contracts give it: its name, when it was saved and by whom, by first name, and its version. */
export interface SavedTemplate {
  id: string
  name: string
  savedAt: string
  by: string | null
  version: number
}

/** Why a rename or a remove changed nothing: the template was written to since it was read, by whom, by name, and when. */
export interface TemplateChanged {
  changedBy: string | null
  changedAt: string
}

/** A template's words or name refused before anything is written: the status and the words to answer with. */
export interface TemplateRefusal {
  status: 400 | 409 | 413
  error: string
}

interface TemplateRow {
  id: string
  name: string
  saved_at: string
  version: number
  by_name: string | null
}

/** A saved template's columns and its saver's name, as the reads below select them from `i`, joined to members as `m`. */
const TEMPLATE_COLUMNS = 'i.id, i.pinned_name AS name, i.pinned_at AS saved_at, i.version, m.full_name AS by_name'

/** The first word of a name as an account holds it, or null for an account that is gone or holds none. */
const firstNameOf = (name: string | null | undefined): string | null => nameOf(name)?.trim().split(/\s+/)[0] ?? null

const templateOf = (row: TemplateRow): SavedTemplate => ({ id: row.id, name: row.name, savedAt: row.saved_at, by: firstNameOf(row.by_name), version: row.version })

/** One shown template of a list by its id. */
const templateStatement = (db: D1Database, id: string, listId: string) =>
  db.prepare(`SELECT ${TEMPLATE_COLUMNS} FROM newsletter_issues i LEFT JOIN members m ON m.id = i.created_by WHERE i.id = ?1 AND i.list_id = ?2 AND ${SHOWN_TEMPLATE}`).bind(id, listId)

/** Another shown template of a list with this name, in any case, by its name as the list shows it: never the one being renamed. */
const nameTakenStatement = (db: D1Database, listId: string, name: string, id: string | null) =>
  db
    .prepare(`SELECT i.pinned_name AS name FROM newsletter_issues i WHERE i.list_id = ?1 AND ${SHOWN_TEMPLATE} AND lower(i.pinned_name) = lower(?2) AND (?3 IS NULL OR i.id <> ?3)`)
    .bind(listId, name, id)

/** A list's shown templates, newest first, at most TEMPLATES_MAX, without their words. One query. */
export async function listTemplates(db: D1Database, listId: string): Promise<SavedTemplate[]> {
  const { results } = await db
    .prepare(
      `SELECT ${TEMPLATE_COLUMNS} FROM newsletter_issues i LEFT JOIN members m ON m.id = i.created_by
        WHERE i.list_id = ?1 AND ${SHOWN_TEMPLATE}
        ORDER BY i.pinned_at DESC, i.rowid DESC
        LIMIT ${TEMPLATES_MAX}`,
    )
    .bind(listId)
    .all<TemplateRow>()
  return (results ?? []).map(templateOf)
}

/** Where a saved template's words come from: the letter as the page holds it now, a past letter of the list, or a send on it. */
export type TemplateFrom = { bodyHtml: string } | { issueId: string } | { campaignId: string }

export interface SaveTemplateArgs {
  listId: string
  /** The name as the writer typed it; trimmed here. */
  name: string
  from: TemplateFrom
  /** The member saving it. */
  by: string
  /** The site's own address while pictures are switched on (pictureOriginFor in ./pictures): the words keep their pictures. */
  pictureOrigin?: string
}

export type SaveTemplateResult = { saved: SavedTemplate } | { refused: TemplateRefusal } | { notFound: true }

/** A new row's id: 32 hex characters, random, as the inserts above make with randomblob(16). */
function newId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/**
 * Saves a copy of a letter's words as a template of the list under its name, trimmed. The words are cleaned as a save's
 * (the letter on the page) or as a start's (a past letter or a send, by the id its row carries), and refused in the same
 * words; a letter with no words is refused (TEMPLATE_EMPTY). The insert is one statement that writes only while no
 * other shown template has the name, in any case, and while fewer than TEMPLATES_MAX show, then one read of it and of
 * why not. Nothing else is written: the open letter, and the past letter or send copied, stay as they were.
 */
export async function saveTemplate(db: D1Database, args: SaveTemplateArgs): Promise<SaveTemplateResult> {
  const name = args.name.trim()
  const from = args.from
  let cleaned: string
  if ('bodyHtml' in from) {
    const letter = await cleanedLetter(from.bodyHtml, 'save', args.pictureOrigin)
    if ('refused' in letter) return { refused: letter.refused }
    cleaned = letter.cleaned
  } else {
    const words = await sourceWords(db, args.listId, from)
    if (words === null) return { notFound: true }
    const letter = await cleanedLetter(words, 'start', args.pictureOrigin)
    if ('refused' in letter) return { refused: letter.refused }
    cleaned = letter.cleaned
  }
  if (!bodyHasWords(cleaned)) return { refused: { status: 400, error: TEMPLATE_EMPTY } }

  const id = newId()
  const [insert, read, taken] = await db.batch([
    db
      .prepare(
        `INSERT INTO newsletter_issues (id, list_id, body_html, version, created_by, updated_by, set_aside_at, pinned_at, pinned_name)
         SELECT ?1, ?2, ?3, 1, ?4, ?4, datetime('now'), datetime('now'), ?5
          WHERE NOT EXISTS (SELECT 1 FROM newsletter_issues i WHERE i.list_id = ?2 AND ${SHOWN_TEMPLATE} AND lower(i.pinned_name) = lower(?5))
            AND (SELECT count(*) FROM newsletter_issues i WHERE i.list_id = ?2 AND ${SHOWN_TEMPLATE}) < ${TEMPLATES_MAX}`,
      )
      .bind(id, args.listId, cleaned, args.by, name),
    templateStatement(db, id, args.listId),
    nameTakenStatement(db, args.listId, name, id),
  ])
  const row = (read.results as TemplateRow[])[0]
  if (insert.meta.changes === 1 && row) return { saved: templateOf(row) }
  const takenBy = (taken.results as Array<{ name: string }>)[0]
  if (takenBy) return { refused: { status: 409, error: templateNameTaken(takenBy.name) } }
  return { refused: { status: 409, error: TEMPLATES_FULL } }
}

/** A template's state as a rename or a remove that changed nothing reads it: its version, its last write and who made it. */
interface TemplateStateRow {
  version: number
  updated_at: string
  saved_by: string | null
}

const templateStateStatement = (db: D1Database, id: string, listId: string) =>
  db
    .prepare(`SELECT i.version, i.updated_at, m.full_name AS saved_by FROM newsletter_issues i LEFT JOIN members m ON m.id = i.updated_by WHERE i.id = ?1 AND i.list_id = ?2 AND ${SHOWN_TEMPLATE}`)
    .bind(id, listId)

export interface TemplateWriteArgs {
  listId: string
  id: string
  /** The version the page read. */
  version: number
  /** The member writing. */
  by: string
}

export type RenameTemplateResult = { saved: SavedTemplate } | { refused: TemplateRefusal } | { changed: TemplateChanged } | { notFound: true }

/**
 * Renames a shown template of the list, at the version read, to a name no other shown template has, in any case, in one
 * statement that moves its version, then one read of it, of its state and of the name. A template removed, or not the
 * list's, is not found; one written to since it was read is answered with who and when; a name taken, in words.
 */
export async function renameTemplate(db: D1Database, args: TemplateWriteArgs & { name: string }): Promise<RenameTemplateResult> {
  const name = args.name.trim()
  const [update, read, state, taken] = await db.batch([
    db
      .prepare(
        `UPDATE newsletter_issues
            SET pinned_name = ?4, version = version + 1, updated_by = ?5, updated_at = datetime('now')
          WHERE id = ?1 AND list_id = ?2 AND version = ?3 AND pinned_name IS NOT NULL AND pinned_at IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM newsletter_issues i WHERE i.list_id = ?2 AND ${SHOWN_TEMPLATE} AND lower(i.pinned_name) = lower(?4) AND i.id <> ?1)`,
      )
      .bind(args.id, args.listId, args.version, name, args.by),
    templateStatement(db, args.id, args.listId),
    templateStateStatement(db, args.id, args.listId),
    nameTakenStatement(db, args.listId, name, args.id),
  ])
  const row = (read.results as TemplateRow[])[0]
  const now = (state.results as TemplateStateRow[])[0]
  if (!row || !now) return { notFound: true }
  if (update.meta.changes === 1) return { saved: templateOf(row) }
  if (now.version !== args.version) return { changed: { changedBy: nameOf(now.saved_by), changedAt: now.updated_at } }
  const takenBy = (taken.results as Array<{ name: string }>)[0]
  if (takenBy) return { refused: { status: 409, error: templateNameTaken(takenBy.name) } }
  return { changed: { changedBy: nameOf(now.saved_by), changedAt: now.updated_at } }
}

export type RemoveTemplateResult = { removed: true } | { changed: TemplateChanged } | { notFound: true }

/**
 * Removes a shown template of the list from the chooser, at the version read: pinned_at is cleared and its version
 * moved, its name and words kept, and nothing deleted. Letters already started from it are their own rows and stay. A
 * template removed already, or not the list's, is not found; one written to since it was read is answered with who and when.
 */
export async function removeTemplate(db: D1Database, args: TemplateWriteArgs): Promise<RemoveTemplateResult> {
  const [update, state] = await db.batch([
    db
      .prepare(
        `UPDATE newsletter_issues
            SET pinned_at = NULL, version = version + 1, updated_by = ?4, updated_at = datetime('now')
          WHERE id = ?1 AND list_id = ?2 AND version = ?3 AND pinned_name IS NOT NULL AND pinned_at IS NOT NULL`,
      )
      .bind(args.id, args.listId, args.version, args.by),
    templateStateStatement(db, args.id, args.listId),
  ])
  if (update.meta.changes === 1) return { removed: true }
  const now = (state.results as TemplateStateRow[])[0]
  if (!now) return { notFound: true }
  return { changed: { changedBy: nameOf(now.saved_by), changedAt: now.updated_at } }
}
