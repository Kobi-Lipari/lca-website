// functions/api/admin/mail/newsletter/issue.ts
//
// GET and PUT /api/admin/mail/newsletter/issue: the LCA newsletter's open
// letter on the newsletter's own page (WS16 part two, page step 3), read and
// saved, for the people requireListMailer admits, the people who may send
// the newsletter today. Its contracts are in domain/contracts/newsletter.ts.
//
// While MAIL_PAGE_ON is unset each method answers 404 { error: 'Not found' }
// first, before it reads the request, the session or the database, so a
// preview whose database has not reached migration 0061 is safe. This is
// the other way round from part one's three newsletter files, which ask the
// guard first so that a signed-out caller learns nothing of whether the
// newsletter is switched on: with the page off a caller learns that it is
// off, which the page's own address tells anyone already, and nothing is
// read. Then the guard, then the request.
//
// - GET answers the open letter, its state in a word, and who wrote to it
//   last and when (functions/utils/mail/issues.ts, openIssue).
// - PUT takes { id, version, monthLabel, subject, preheader, bodyHtml }
//   through parseBody, the three plain fields trimmed and held to their
//   limits and to one line, and then, with nothing written before each
//   refusal: 413 for a letter over 240,000 bytes before cleaning; the letter
//   cleaned with cleanLetterHtml, and 400 when the cleaner answers null; 413
//   for a cleaned letter over LETTER_MAX_BYTES; 400 for one whose first
//   heading is a smaller one; then saveIssue's one statement, held to the
//   version read, answering 200 { id, version, savedAt, bodyHtml }, the
//   stored letter given back only when the cleaner changed what was sent;
//   404 for a letter that is not the newsletter's; and 409 { error, reason,
//   changedBy, changedAt } when the letter was written to, sent or set aside
//   since it was read, or, for the first save, when someone made the letter
//   first. What is stored is the cleaner's own output, never what was sent.
//   A save writes no activity row, by decision: the letter's row says who
//   saved it last and when. Since migration 0086 the PUT may also name
//   `logo`, the newsletter's "Add the official LCA logo", stored with the
//   words; left out, the choice stays as it is. The newsletter shows the
//   logo unless a person turned it off, and the GET's letter holds
//   `logo: false` only then.
//
// Sending later (ws16-sending-next.md, Part 1), while MAIL_LATER_ON is set:
// GET adds `later` for an open letter: its time, who gave it and when, for
// everyone who may send (decision 56); why a letter given a time was not
// sent; where it stands, read from the row at the request, so a letter 15
// minutes past its time reads "not sent yet" with the reason and one 6
// hours past reads as a draft, whether or not the worker has run (rule 19);
// who it goes to, the typed addresses only to an LCA admin or the
// President seat's holder and their count to anyone else (rule 22); and the
// two facts the Send's question warns with (rule 16). PUT is refused 409
// with reason 'closed', in words naming the time, from 10 minutes before a
// scheduled letter's time until 6 hours after it, inside saveIssue's own
// UPDATE (rules 8 and 19).
//
// Since WS16 part 3, change A (decision 96), every method takes ?kind=: no
// kind, or 'newsletter', is the LCA newsletter as before, and 'tournament'
// a club tournament announcement on LCA tournament email, the same way on
// that list (letterListOf in functions/utils/mail/newsletterAnswers.ts),
// asked right after the page's 404 and before the guard, reading the
// address alone: 400 in words for a kind not known, and 404 for
// 'tournament' while MAIL_TOURNAMENTS_ON is unset.
//
// Since WS16 part 3, change B (decision 96), a club tournament announcement
// (?kind=tournament): GET adds `announcement`, the club's id and name, the
// event's facts copied at Start, and, when the live facts now differ, the
// flag and words the page shows (FACTS_CHANGED_WORDS), with the lasting
// cause that would hold it now. A save never changes the club or the facts;
// PUT with takeEventFacts: true copies the event's live facts again, with
// the same checks as Start, in the save's own statement, moving the version
// once, and refuses in plain words, nothing saved: 400 for the newsletter,
// 409 for a letter with no event, an event that cannot be announced or one
// that already had two announcements. Since change D, the subject moves with
// the details only while it is the one a Start gave for the old details
// (startSubject, domain/mail/letterSubject.ts): the subject saved is then
// the one a Start would give for the new details, so an untouched
// announcement stays untouched; a subject a sender wrote is kept. The page
// reads the letter again to see it (change E).
import type { Env } from '../../../../types'
import { GIVE_UP_HOURS, HELD_WORDS, WAITING_WORDS, timeStanding } from '../../../../../domain/mail/sendLater'
import {
  newsletterIssueSaveRequestSchema,
  type NewsletterIssueRefused,
  type NewsletterIssueResponse,
  type NewsletterIssueSavedResponse,
} from '../../../../../domain/contracts/newsletter'
import type { NewsletterLater } from '../../../../../domain/contracts/newsletter'
import { holdsPresidentSeat } from '../../../../utils/admin/presidentSeat'
import { isResponse, requireListMailer, type AuthedMember } from '../../../../utils/auth'
import { limitWithPauses } from '../../../../utils/mail/emailPauses'
import { cleanedLetter, openIssue, refusalWords, saveIssue, type OpenIssue } from '../../../../utils/mail/issues'
import { NO_SENDER_HELD_WORDS, listHasSender } from '../../../../../domain/mail/letterKinds'
import { letterListOf, pageNotFound } from '../../../../utils/mail/newsletterAnswers'
import { pictureOriginFor } from '../../../../utils/mail/pictures'
import { announcementRetaken, announcementState, letterEvent } from '../../../../utils/mail/eventFacts'
import { FACTS_CHANGED_WORDS, NEWSLETTER_NO_EVENT_WORDS, NO_EVENT_ON_LETTER_WORDS, centralDate, storedFacts } from '../../../../../domain/mail/eventFacts'
import { TOURNAMENTS_LIST_ID } from '../../../../../domain/mail/lists'
import { startSubject } from '../../../../../domain/mail/letterSubject'
import type { NewsletterAnnouncement } from '../../../../../domain/contracts/newsletter'
import { letterLater, sendFacts, type LetterLater } from '../../../../utils/mail/schedule'
import { MAIL_LATER_ON, MAIL_PAGE_ON } from '../../../../utils/mail/switches'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

/**
 * Where a letter's time stands, from its row alone (rule 19), so a worker that stopped cannot leave a letter looking
 * scheduled for ever: from NOT_SENT_YET_MINUTES past its time "not sent yet", with the reason the worker wrote or the
 * page's own words; from GIVE_UP_HOURS past it a draft, with the reason the worker would write, which may be saved again:
 * (GIVE_UP_HOURS made longer by any time email was paused, as `giveUpMs`);
 * for a list with no sender written, the cause it waited on (NO_SENDER_HELD_WORDS), as the worker writes it.
 */
function standingOf(listId: string, later: LetterLater | null, nowMs: number, giveUpMs: number): Pick<NewsletterLater, 'status' | 'schedule' | 'heldReason'> {
  const heldReason = later?.heldReason ?? null
  if (!later?.sendAt || !later.scheduledAt) return { status: 'draft', schedule: null, heldReason }
  const standing = timeStanding(later.sendAt, nowMs, giveUpMs)
  if (standing === 'too_late') return { status: 'draft', schedule: null, heldReason: listHasSender(listId) ? HELD_WORDS.tooLate : NO_SENDER_HELD_WORDS }
  const schedule = { sendAt: later.sendAt, scheduledBy: later.scheduledByName, scheduledAt: later.scheduledAt }
  if (standing === 'not_sent_yet') return { status: 'not_sent_yet', schedule, heldReason: heldReason ?? WAITING_WORDS.notPickedUp }
  return { status: 'scheduled', schedule, heldReason }
}

/** What GET adds about sending the open letter later, read at the request. */
async function laterOf(db: D1Database, listId: string, authed: AuthedMember, open: OpenIssue): Promise<NewsletterLater> {
  const now = Date.now()
  const later = await letterLater(db, listId, open.letter.id)
  const facts = await sendFacts(db, listId, open.letter.bodyHtml, later?.startedWordsHash ?? null)
  const choice = later?.choice ?? null
  // Rule 22: even how many typed addresses there are is told to everyone who may send, but which only to these two.
  const seesExtras = choice !== null && choice.extras.length > 0 && (authed.member.role === 'lca_admin' || (await holdsPresidentSeat(db, authed.member.id)))
  return {
    ...standingOf(listId, later, now, await limitWithPauses(db, GIVE_UP_HOURS * 3_600_000, now)),
    choice: choice ? { alsoEnded: choice.alsoEnded, extraEmails: seesExtras || choice.extras.length === 0 ? [...choice.extras] : null, extraCount: choice.extras.length } : null,
    ...facts,
  }
}

/** What GET adds about an announcement's club and event, read at the request (change B). */
async function announcementOf(db: D1Database, listId: string, id: string): Promise<NewsletterAnnouncement | null> {
  const letter = await letterEvent(db, listId, id)
  if (!letter) return null
  const state = await announcementState(db, letter, centralDate(Date.now()))
  return {
    clubId: letter.club_id,
    clubName: letter.club_name,
    event: storedFacts(letter.event_json),
    factsChanged: state.factsChanged,
    factsChangedWords: state.factsChanged ? FACTS_CHANGED_WORDS : null,
    eventFault: state.cause === 'eventChanged' ? null : state.cause,
  }
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!MAIL_PAGE_ON) return pageNotFound()
  const listId = letterListOf(context.request)
  if (listId instanceof Response) return listId
  const authed = await requireListMailer(context.request, context.env)
  if (isResponse(authed)) return authed

  const open = await openIssue(context.env.DB, listId)
  const body: NewsletterIssueResponse = open
    ? { issue: open.letter, state: 'draft', lastSavedBy: open.lastSavedBy, lastSavedAt: open.lastSavedAt }
    : { issue: null, state: 'none', lastSavedBy: null, lastSavedAt: null }
  if (open && MAIL_LATER_ON) body.later = await laterOf(context.env.DB, listId, authed, open)
  if (open && listId === TOURNAMENTS_LIST_ID) {
    const announcement = await announcementOf(context.env.DB, listId, open.letter.id)
    if (announcement) body.announcement = announcement
  }
  return jsonResponse(body)
}

export const onRequestPut: PagesFunction<Env> = async (context) => {
  if (!MAIL_PAGE_ON) return pageNotFound()
  const listId = letterListOf(context.request)
  if (listId instanceof Response) return listId
  const authed = await requireListMailer(context.request, context.env)
  if (isResponse(authed)) return authed

  const save = await parseBody(context.request, newsletterIssueSaveRequestSchema)
  if (save instanceof Response) return save

  const letter = await cleanedLetter(save.bodyHtml, 'save', pictureOriginFor(context.env))
  if ('refused' in letter) return errorResponse(letter.refused.error, letter.refused.status)

  // Change B: the event's details taken again, checked as a Start checks them, before anything is written.
  let retaken: { clubId: string | null; eventJson: string } | undefined
  let subject = save.subject
  if (save.takeEventFacts === true) {
    if (listId !== TOURNAMENTS_LIST_ID) return errorResponse(NEWSLETTER_NO_EVENT_WORDS, 400)
    if (save.id === null) return errorResponse(NO_EVENT_ON_LETTER_WORDS, 409)
    const event = await letterEvent(context.env.DB, listId, save.id)
    if (!event) return pageNotFound()
    const checked = await announcementRetaken(context.env.DB, event)
    if (checked === null) return errorResponse(NO_EVENT_ON_LETTER_WORDS, 409)
    if ('refused' in checked) return errorResponse(checked.refused.error, checked.refused.status)
    retaken = { clubId: checked.columns.clubId, eventJson: checked.columns.eventJson }
    // Change D: an untouched subject follows the event's new details; one a sender wrote is kept.
    if (subject === startSubject('tournament', save.monthLabel, event.event_json)) subject = startSubject('tournament', save.monthLabel, retaken.eventJson)
  }

  const result = await saveIssue(context.env.DB, {
    listId,
    id: save.id,
    version: save.version,
    monthLabel: save.monthLabel,
    subject,
    preheader: save.preheader,
    bodyHtml: letter.cleaned,
    by: authed.member.id,
    retaken,
    // The official logo is the newsletter's alone: an announcement keeps its own look and never stores the choice.
    ...(save.logo !== undefined && listId !== TOURNAMENTS_LIST_ID ? { logo: save.logo } : {}),
  })
  if ('notFound' in result) return pageNotFound()
  if ('refused' in result) {
    const refused: NewsletterIssueRefused = { error: refusalWords(result.refused.reason), ...result.refused }
    return jsonResponse(refused, 409)
  }
  if ('closed' in result) {
    const { words, ...closed } = result.closed
    const refused: NewsletterIssueRefused = { error: words, ...closed }
    return jsonResponse(refused, 409)
  }
  const body: NewsletterIssueSavedResponse = {
    ...result.saved,
    bodyHtml: letter.cleaned === save.bodyHtml ? null : letter.cleaned,
  }
  return jsonResponse(body)
}
