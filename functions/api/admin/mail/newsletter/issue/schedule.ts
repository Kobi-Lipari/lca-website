// functions/api/admin/mail/newsletter/issue/schedule.ts
//
// POST and DELETE /api/admin/mail/newsletter/issue/schedule: sending the
// newsletter's open letter later (ws16-sending-next.md, Part 1), for the
// people requireListMailer admits, the same guard as the page's Send
// (.../issue/send.ts), so a second factor is checked when a time is given.
// Its contracts are in domain/contracts/newsletter.ts. While MAIL_LATER_ON,
// MAIL_PAGE_SEND_ON or MAIL_PAGE_ON is unset each method answers 404
// { error: 'Not found' } first, before it reads the request, the session or
// the database; then the guard.
//
// - POST { issueId, version, day, time, alsoEnded?, extraEmails? } gives
//   the letter a time or changes it. The day and time are Central, through
//   centralInstant (domain/mail/sendLater.ts), refused in words (400) when
//   not in form, naming no such day or hour, or past; send_at is written
//   only through toSendAt. Then, with nothing written before each refusal:
//   400 for typed addresses that are not addresses; 503 with no link key,
//   since link_check is written as a send writes it; 404 for a letter that is
//   not the newsletter's; 409 { error, reason, changedBy, changedAt } for one
//   sent, set aside or written to since it was read; 403 when anyone but an
//   LCA admin or the President seat's holder would add, alter or empty typed
//   addresses, or names any, even the stored ones (rule 22). The media manager may give or change the time of a
//   letter that holds them, which then goes to them (K's decision 91): the
//   stored choice keeps who added them (extrasBy), which an LCA admin or the
//   president who gives the time becomes, and which otherwise carries over;
//   the scheduled-jobs worker judges the addresses by that person. Then
//   scheduleIssue's one statement (functions/utils/mail/schedule.ts), which
//   also refuses, in its WHERE, while a newsletter on the list is sending
//   (409, reason 'sending', rule 6). Who it goes to is stored on the letter:
//   each of alsoEnded and extraEmails, left out, keeps what is stored. The
//   person becomes the one who scheduled it (rule 23). One activity row,
//   newsletter_scheduled or newsletter_time_changed, with the month, the
//   day and time, how many typed addresses, never which, and who added
//   them. 200
//   { version, schedule }.
// - DELETE { issueId, version } is "Do not send it": the time taken away,
//   the letter a draft again, its choice kept (rule 21); 409 in words for a
//   letter that holds no time; one activity row, newsletter_unscheduled,
//   with the time taken away as the Central day and time.
// A write that lost on version names whoever gave the time, when that came
// after the last save, else the last saver.
//   200 { version, schedule: null }.
// No test is asked for first (decision 56, answer 4), and nothing is sent.
//
// Since WS16 part 3, change A (decision 96), every method takes ?kind=: no
// kind, or 'newsletter', is the LCA newsletter as before, and 'tournament'
// a club tournament announcement on LCA tournament email, the same way on
// that list (letterListOf in functions/utils/mail/newsletterAnswers.ts),
// asked right after the three switches' 404 and before the guard, reading the
// address alone: 400 in words for a kind not known, and 404 for
// 'tournament' while MAIL_TOURNAMENTS_ON is unset.
// POST then refuses a list with no sender written (LCA tournament email's
// comes with change C), 409 in NO_SENDER_SCHEDULE_WORDS's words, just after the body
// is read, with nothing written; DELETE takes a time away on any list.
// Since WS16 part 3, change B, POST refuses a club tournament announcement
// 409, nothing written, for the lasting causes the worker would hold it for
// (announcementCauseOf in functions/utils/mail/eventFacts.ts), judged at the
// time asked for in Central time, in ANNOUNCEMENT_HELD_WORDS' words with
// "Not scheduled" for "Not sent".
import type { Env } from '../../../../../types'
import { announcementRefusalWords, centralDayTime, centralInstant, timeRefusalWords } from '../../../../../../domain/mail/sendLater'
import { announcementCauseOf } from '../../../../../utils/mail/eventFacts'
import {
  newsletterScheduleRequestSchema,
  newsletterUnscheduleRequestSchema,
  type NewsletterIssueRefused,
  type NewsletterScheduleResponse,
} from '../../../../../../domain/contracts/newsletter'
import { recordAdminAction } from '../../../../../utils/admin/audit'
import { typedAddresses } from '../../../../../utils/admin/campaigns'
import { NEWSLETTER_MAX_EXTRA_EMAILS } from '../../../../../../domain/mail/typedAddresses'
import { holdsPresidentSeat } from '../../../../../utils/admin/presidentSeat'
import { isResponse, requireListMailer } from '../../../../../utils/auth'
import { letterToTest, type Refusal } from '../../../../../utils/mail/issues'
import { linkKeyCheck } from '../../../../../utils/mail/links'
import { LIST_ALONE, type SendChoice } from '../../../../../utils/mail/lists'
import { LINK_KEY_MISSING, letterListOf, noSenderRefusal, pageNotFound } from '../../../../../utils/mail/newsletterAnswers'
import {
  NOT_SCHEDULED,
  SENDING_WHILE_SCHEDULING,
  letterLater,
  sameAddresses,
  scheduleIssue,
  scheduleRefusal,
  unscheduleIssue,
} from '../../../../../utils/mail/schedule'
import { MAIL_LATER_ON, MAIL_PAGE_ON, MAIL_PAGE_SEND_ON } from '../../../../../utils/mail/switches'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../../../utils/response'

/** The 403 for typed addresses added, altered or emptied by anyone but an LCA admin or the president, as the Send's own. */
const EXTRAS_ADMINS_ONLY = 'Only an LCA admin or the president may add extra addresses.'

/** The 409's words for a time given or taken away that lost to another write: what happened, and that the time is as it was. */
export const SCHEDULE_CHANGED = 'Someone changed this letter after you opened it, so its time was not changed. Look at the letter, then try again.'
export const SCHEDULE_SENT = 'This letter was sent after you opened it, so its time was not changed.'
export const SCHEDULE_SET_ASIDE = 'A new letter took this one\'s place after you opened it, so its time was not changed.'

const switchedOff = () => !MAIL_PAGE_ON || !MAIL_PAGE_SEND_ON || !MAIL_LATER_ON

function refusedResponse(refused: Refusal): Response {
  const error = refused.reason === 'sent' ? SCHEDULE_SENT : refused.reason === 'set_aside' ? SCHEDULE_SET_ASIDE : refused.reason === 'sending' ? SENDING_WHILE_SCHEDULING : SCHEDULE_CHANGED
  const body: NewsletterIssueRefused = { error, ...refused }
  return jsonResponse(body, 409)
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  if (switchedOff()) return pageNotFound()
  const listId = letterListOf(context.request)
  if (listId instanceof Response) return listId
  const authed = await requireListMailer(context.request, context.env)
  if (isResponse(authed)) return authed

  const asked = await parseBody(context.request, newsletterScheduleRequestSchema)
  if (asked instanceof Response) return asked
  const noSender = noSenderRefusal(listId, 'schedule')
  if (noSender) return noSender

  let typed: string[] | null = null
  if (asked.extraEmails !== undefined) {
    const checked = typedAddresses(asked.extraEmails, NEWSLETTER_MAX_EXTRA_EMAILS)
    if ('error' in checked) return errorResponse(checked.error, 400)
    typed = checked.extras
  }

  const at = centralInstant(asked.day, asked.time, Date.now())
  if (!at.ok) return errorResponse(timeRefusalWords(at.refusal), 400)

  const secret = context.env.MAIL_LINK_SECRET
  if (!secret) return errorResponse(LINK_KEY_MISSING, 503)

  const db = context.env.DB
  const read = await letterToTest(db, listId, asked.issueId, asked.version)
  if ('notFound' in read) return pageNotFound()
  const later = await letterLater(db, listId, asked.issueId)
  if ('refused' in read) return refusedResponse(scheduleRefusal(read.refused, later?.scheduledAt, later?.scheduledByName))
  if (!later) return pageNotFound()

  // Change B: a club tournament announcement's own lasting causes, judged at the time asked for in Central time, so a
  // letter set to go after its event is over is refused; in the worker's words, nothing saved.
  const cause = await announcementCauseOf(db, listId, asked.issueId, at.ms)
  if (cause) return errorResponse(announcementRefusalWords(cause, 'schedule'), 409)

  // Rule 22: typed addresses are added, altered or emptied only by an LCA admin or the President seat's holder. K's
  // decision 91: anyone the guard lets in may give a time to a letter that holds them; the stored choice keeps who added
  // them, which an LCA admin or the president giving the time becomes, and the worker judges them by that person.
  const stored = later.choice ?? LIST_ALONE
  const extras = typed ?? [...stored.extras]
  const changing = typed !== null && !sameAddresses(typed, stored.extras)
  const mayType = (changing || extras.length > 0) && (authed.member.role === 'lca_admin' || (await holdsPresidentSeat(db, authed.member.id)))
  // Named addresses are refused to anyone who may not type them, matching the stored ones or not, so a guess tells nothing.
  if ((changing || (typed !== null && typed.length > 0)) && !mayType) return errorResponse(EXTRAS_ADMINS_ONLY, 403)
  const extrasBy = extras.length === 0 ? null : mayType ? authed.member.id : (stored.extrasBy ?? null)
  const choice: SendChoice = { alsoEnded: asked.alsoEnded ?? stored.alsoEnded, extras, extrasBy }

  const result = await scheduleIssue(db, {
    listId,
    id: asked.issueId,
    version: asked.version,
    sendAt: at.sendAt,
    by: authed.member.id,
    linkCheck: await linkKeyCheck(secret),
    choice,
  })
  if ('notFound' in result) return pageNotFound()
  if ('refused' in result) return refusedResponse(result.refused)
  if ('busy' in result) return refusedResponse(result.busy)
  if (!('scheduled' in result)) return refusedResponse({ reason: 'changed', changedBy: null, changedAt: read.letter.updatedAt })

  await recordAdminAction(db, authed.member, {
    action: later.sendAt === null ? 'newsletter_scheduled' : 'newsletter_time_changed',
    targetLabel: read.letter.subject,
    detail: {
      month: read.letter.monthLabel,
      day: asked.day,
      time: asked.time,
      sendAt: at.sendAt,
      ...(later.sendAt === null ? {} : { from: later.sendAt }),
      alsoEnded: choice.alsoEnded,
      extraCount: choice.extras.length,
      extrasBy,
    },
  })

  const body: NewsletterScheduleResponse = result.scheduled
  return jsonResponse(body)
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  if (switchedOff()) return pageNotFound()
  const listId = letterListOf(context.request)
  if (listId instanceof Response) return listId
  const authed = await requireListMailer(context.request, context.env)
  if (isResponse(authed)) return authed

  const asked = await parseBody(context.request, newsletterUnscheduleRequestSchema)
  if (asked instanceof Response) return asked

  const db = context.env.DB
  const read = await letterToTest(db, listId, asked.issueId, asked.version)
  if ('notFound' in read) return pageNotFound()
  const later = await letterLater(db, listId, asked.issueId)
  if ('refused' in read) return refusedResponse(scheduleRefusal(read.refused, later?.scheduledAt, later?.scheduledByName))

  const result = await unscheduleIssue(db, { listId, id: asked.issueId, version: asked.version })
  if ('notFound' in result) return pageNotFound()
  if ('refused' in result) return refusedResponse(result.refused)
  if ('notScheduled' in result) return errorResponse(NOT_SCHEDULED, 409)
  if (!('scheduled' in result)) return refusedResponse({ reason: 'changed', changedBy: null, changedAt: read.letter.updatedAt })

  await recordAdminAction(db, authed.member, {
    action: 'newsletter_unscheduled',
    targetLabel: read.letter.subject,
    // The time taken away, as the set and change rows carry theirs: in UTC, and as the Central day and time.
    detail: { month: read.letter.monthLabel, sendAt: later?.sendAt ?? null, ...(later?.sendAt ? centralDayTime(later.sendAt) : {}) },
  })

  const body: NewsletterScheduleResponse = result.scheduled
  return jsonResponse(body)
}
