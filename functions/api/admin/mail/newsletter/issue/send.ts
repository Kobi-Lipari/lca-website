// functions/api/admin/mail/newsletter/issue/send.ts
//
// POST /api/admin/mail/newsletter/issue/send: the real Send on the
// newsletter's own page (WS16 part two, page step 6), for the people
// requireListMailer admits. Its contracts are in
// domain/contracts/newsletter.ts. While MAIL_PAGE_ON or MAIL_PAGE_SEND_ON is
// unset it answers 404 { error: 'Not found' } first, before it reads the
// request, the session or the database; then the guard.
//
// The body is { issueId, version } through parseBody: the stored letter by
// its id and the version the page read, and nothing typed. Then, in this
// order, with nothing written and nothing sent before any refusal: 409 in
// WAITS_FOR_SES's words while the site sends through Resend; 503 with no link
// key; 404 for a letter that is not the newsletter's, or 409
// { error, reason, changedBy, changedAt } in SEND_CHANGED's words for one
// sent, set aside or written to since it was read (letterToTest); 400 in
// words for a letter with no subject or no words a person wrote (sendGap);
// 413 for an email over EMAIL_MAX_BYTES as drawn for a stand-in contact,
// whose id has the length of every real one, so no contact is written; 400
// when nobody is on the list. createLetterCampaign
// (functions/utils/mail/lists.ts) marks the letter and copies it into the
// campaign in one transaction, so a letter goes out once; a send that loses
// to a write is answered 409 as above, and one that meets another send on
// the list ALREADY_SENDING's 409. A send is logged as the tab's is, with its
// three fields, and drained in waitUntil; the answer is the tab's 201.
//
// Decision 85: the body may also carry alsoEnded and extraEmails, which widen
// this one send to past members (since decision 86 a membership that has
// ended or an account that never had one here) and to addresses typed
// in (typedAddresses, Group email's own check and words, at most 1,000
// addresses where Group email takes 200, answered 400 just
// after the body is read), and countOnly, which answers 200 { willGet } for
// that choice from newsletterCounts, the same audience and marks the send's
// statements use, and writes nothing. A widened send keeps its numbers by
// each way in filter_json and in the audit row's detail as reach.
//
// Sending later (ws16-sending-next.md, rule 21): while MAIL_LATER_ON is set,
// a letter that holds a time goes to the choice stored with that time, read
// here on the server, for the count and the send alike. This is "Send now".
// A body whose alsoEnded or extraEmails differs from the stored choice is
// refused, 409 in CHOICE_IS_THE_SCHEDULE_S's words, nothing written; one
// that leaves them out, or names the same, sends. A draft (no time, after
// "Do not send it" among them) is sent to the body's choice exactly as
// before; its kept choice stays on the row for the page to offer. The mark
// empties the letter's time and its choice.
//
// Decision 91: the media manager may send a letter holding typed
// addresses, which goes to them. On a letter holding a time they are the
// stored choice's; on a draft, `keepStoredExtras` takes them, and who added
// them, from the letter's stored choice, never from the body, and is 400
// beside `extraEmails`. Typed addresses in the body are 403 to anyone but
// an LCA admin or the president, the count among them, whether or not they
// match the stored ones, so a guess tells nothing. A stored choice is used
// only at the letter's own version: a request naming another is SEND_CHANGED's
// 409 first. Kept addresses are sent only while the person who added them is
// still an LCA admin or the President seat's holder (storedExtrasAllowed),
// else 409 in EXTRAS_ADDER_MAY_NOT's words, nothing written. An LCA admin or
// the president who sends them adopts them, as when they give the time; this
// departs from the design read, which checked the person on record on every
// path. The activity row names who added them.
//
// Since WS16 part 3, change A (decision 96), it takes ?kind=: no
// kind, or 'newsletter', is the LCA newsletter as before, and 'tournament'
// a club tournament announcement on LCA tournament email, the same way on
// that list (letterListOf in functions/utils/mail/newsletterAnswers.ts),
// asked right after the two switches' 404 and before the guard, reading the
// address alone: 400 in words for a kind not known, and 404 for
// 'tournament' while MAIL_TOURNAMENTS_ON is unset.
// The count (countOnly) is that list's own. Then, just after the count, a
// list with no sender written (LCA tournament email's comes with change C)
// is refused 409 in NO_SENDER_WORDS's words, with nothing written and
// nothing sent.
// Since WS16 part 3, change B, a club tournament announcement is refused
// 409, nothing written and nothing sent, for the lasting causes the worker
// holds it for (announcementCauseOf in functions/utils/mail/eventFacts.ts),
// judged today in Central time, in ANNOUNCEMENT_HELD_WORDS' words.
// Since change C, the size is measured in the look the letter is sent in
// (letterLook in functions/utils/admin/campaigns.ts): an announcement's own,
// from its stored club and facts, as the worker measures it.
import type { Env } from '../../../../../types'
import { EMAIL_MAX_BYTES } from '../../../../../../domain/mail/newsletterLayout'
import type { NewsletterResponse } from '../../../../../../domain/contracts/mail'
import {
  newsletterSendRequestSchema,
  type NewsletterIssueRefused,
  type NewsletterSendCountResponse,
} from '../../../../../../domain/contracts/newsletter'
import { recordAdminAction } from '../../../../../utils/admin/audit'
import { holdsPresidentSeat } from '../../../../../utils/admin/presidentSeat'
import { drainCampaign, letterEmailBytes, letterLook, typedAddresses } from '../../../../../utils/admin/campaigns'
import { isResponse, requireListMailer } from '../../../../../utils/auth'
import { letterToTest, sendGap, type Refusal } from '../../../../../utils/mail/issues'
import { linkKeyCheck } from '../../../../../utils/mail/links'
import { LIST_ALONE, createLetterCampaign, listCounts, type SendChoice } from '../../../../../utils/mail/lists'
import {
  CHOICE_IS_THE_SCHEDULE_S,
  EXTRAS_ADDER_MAY_NOT,
  letterLater,
  sameAddresses,
  scheduledChoice,
  storedExtrasAllowed,
} from '../../../../../utils/mail/schedule'
import {
  ALREADY_SENDING,
  LINK_KEY_MISSING,
  NOBODY_ON_THE_LIST,
  SEND_CHANGED,
  SEND_NO_SUBJECT,
  SEND_NO_SUBJECT_OR_WORDS,
  SEND_NO_WORDS,
  WAITS_FOR_SES,
  letterListOf,
  noSenderRefusal,
  pageNotFound,
  sendTooLong,
} from '../../../../../utils/mail/newsletterAnswers'
import { senderNow } from '../../../../../utils/mail/rules'
import { announcementCauseOf } from '../../../../../utils/mail/eventFacts'
import { announcementRefusalWords } from '../../../../../../domain/mail/sendLater'
import { NEWSLETTER_MAX_EXTRA_EMAILS } from '../../../../../../domain/mail/typedAddresses'
import { MAIL_LATER_ON, MAIL_PAGE_ON, MAIL_PAGE_SEND_ON } from '../../../../../utils/mail/switches'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../../../utils/response'
import { EMAIL_PAUSED_WORDS, emailPaused } from '../../../../../utils/siteSettings'

/** The 403 for extra addresses from anyone but an LCA admin or the president, who may type them on Group email too. */
const EXTRAS_ADMINS_ONLY = 'Only an LCA admin or the president may add extra addresses.'

/** The 400 for a draft's Send that asks for the kept addresses and names typed ones as well. */
export const KEEP_OR_TYPE = 'Send the kept extra addresses or type new ones, not both.'

const changed = (refused: Refusal) => {
  const body: NewsletterIssueRefused = { error: SEND_CHANGED, ...refused }
  return jsonResponse(body, 409)
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  if (!MAIL_PAGE_ON || !MAIL_PAGE_SEND_ON) return pageNotFound()
  const listId = letterListOf(context.request)
  if (listId instanceof Response) return listId
  const authed = await requireListMailer(context.request, context.env)
  if (isResponse(authed)) return authed
  if (await emailPaused(context.env.DB)) return errorResponse(EMAIL_PAUSED_WORDS, 409)

  const named = await parseBody(context.request, newsletterSendRequestSchema)
  if (named instanceof Response) return named

  // Decision 85: one send may also reach past members (decision 86) and addresses typed in, checked as
  // Group email checks its own. Untouched, the choice is the list alone and the send is as it was.
  const typed = typedAddresses(named.extraEmails, NEWSLETTER_MAX_EXTRA_EMAILS)
  if ('error' in typed) return errorResponse(typed.error, 400)
  if (named.keepStoredExtras === true && named.extraEmails !== undefined) return errorResponse(KEEP_OR_TYPE, 400)
  const db = context.env.DB
  const mayType = async () => authed.member.role === 'lca_admin' || (await holdsPresidentSeat(db, authed.member.id))
  /**
   * Who added a stored choice's typed addresses, for the send: nobody when there are none; the sender when they may
   * type them (they adopt them); else the person on record while still allowed (decision 91); false when refused.
   */
  const keptBy = async (stored: SendChoice): Promise<string | null | false> => {
    if (stored.extras.length === 0) return null
    // A departure from the design read: an LCA admin or the president sending them takes them over, as giving the time does.
    if (await mayType()) return authed.member.id
    return (await storedExtrasAllowed(db, stored)) ? (stored.extrasBy ?? null) : false
  }
  // Typed addresses named by anyone who may not type them are refused, matching the stored ones or not, so neither the
  // count nor the answer tells whether a guess is the letter's list.
  if (typed.extras.length > 0 && !(await mayType())) return errorResponse(EXTRAS_ADMINS_ONLY, 403)
  // Rule 21: a letter that holds a time goes to the choice stored with it, for the count and the send alike.
  const later = MAIL_LATER_ON ? await letterLater(db, listId, named.issueId) : null
  const kept = scheduledChoice(later)
  // The stored choice is the letter's at its own version: a request made from an older read is refused before it is used.
  if (later && (kept || named.keepStoredExtras === true) && later.version !== named.version) {
    const stale = await letterToTest(db, listId, named.issueId, named.version)
    if ('notFound' in stale) return pageNotFound()
    return changed('refused' in stale ? stale.refused : { reason: 'changed', changedBy: null, changedAt: stale.letter.updatedAt })
  }
  let choice: SendChoice
  if (kept) {
    const otherEnded = named.alsoEnded !== undefined && named.alsoEnded !== kept.alsoEnded
    const otherExtras = named.extraEmails !== undefined && !sameAddresses(typed.extras, kept.extras)
    if (otherEnded || otherExtras) return errorResponse(CHOICE_IS_THE_SCHEDULE_S, 409)
    const extrasBy = await keptBy(kept)
    if (extrasBy === false) return errorResponse(EXTRAS_ADDER_MAY_NOT, 409)
    choice = { ...kept, extrasBy }
  } else if (named.keepStoredExtras === true) {
    // A draft's kept addresses, from the letter's stored choice alone, for the media manager who sees how many, not which.
    const stored = later?.choice ?? LIST_ALONE
    const extrasBy = await keptBy(stored)
    if (extrasBy === false) return errorResponse(EXTRAS_ADDER_MAY_NOT, 409)
    choice = { alsoEnded: named.alsoEnded === true, extras: stored.extras, extrasBy }
  } else {
    // Typed addresses are Group email's, so only its senders may add them (refused above): a count over typed addresses
    // would otherwise tell anyone else whether an address is a member's, or has chosen out.
    choice = { alsoEnded: named.alsoEnded === true, extras: typed.extras, extrasBy: typed.extras.length > 0 ? authed.member.id : null }
  }
  if (named.countOnly === true) {
    const count: NewsletterSendCountResponse = { willGet: (await listCounts(db, listId, choice)).willGet }
    return jsonResponse(count)
  }
  const noSender = noSenderRefusal(listId)
  if (noSender) return noSender

  if (senderNow() === 'resend') return errorResponse(WAITS_FOR_SES, 409)
  const secret = context.env.MAIL_LINK_SECRET
  if (!secret) return errorResponse(LINK_KEY_MISSING, 503)

  const read = await letterToTest(db, listId, named.issueId, named.version)
  if ('notFound' in read) return pageNotFound()
  if ('refused' in read) return changed(read.refused)
  const letter = read.letter

  // Change B: a club tournament announcement's own lasting causes, judged today, refused as the worker would hold it.
  const cause = await announcementCauseOf(db, listId, letter.id, Date.now())
  if (cause) return errorResponse(announcementRefusalWords(cause, 'send'), 409)

  const gap = sendGap(letter)
  if (gap === 'both') return errorResponse(SEND_NO_SUBJECT_OR_WORDS, 400)
  if (gap === 'subject') return errorResponse(SEND_NO_SUBJECT, 400)
  if (gap === 'words') return errorResponse(SEND_NO_WORDS, 400)

  // Measured as the scheduled-jobs worker measures a scheduled letter (letterEmailBytes), so the two limits are one, in
  // the look it is sent in: since change C an announcement's own, from its stored club and facts.
  const drawn = await letterLook(db, listId, letter)
  if ('fault' in drawn) return errorResponse(announcementRefusalWords(drawn.fault, 'send'), 409)
  const size = await letterEmailBytes(context.env, listId, letter, drawn.look)
  if (size > EMAIL_MAX_BYTES) return errorResponse(sendTooLong(size - EMAIL_MAX_BYTES), 413)

  if ((await listCounts(db, listId, choice)).willGet === 0) return errorResponse(NOBODY_ON_THE_LIST, 400)

  const result = await createLetterCampaign(db, {
    listId,
    issueId: letter.id,
    version: named.version,
    createdBy: authed.member.id,
    linkCheck: await linkKeyCheck(secret),
    choice,
    // The look measured above, so the email sent is the one its size was checked in: the newsletter's logo unless turned off.
    logo: drawn.look.look === 'navy' && drawn.look.logo === true,
  })
  if ('refused' in result) return changed(result.refused)
  if (!('made' in result)) return errorResponse(ALREADY_SENDING, 409)
  const made = result.made

  await recordAdminAction(db, authed.member, {
    action: 'group_email_sent',
    targetLabel: letter.subject,
    detail: {
      campaign_id: made.campaignId,
      recipients: made.totalRecipients,
      list: listId,
      ...(made.reach ? { reach: made.reach } : {}),
      ...(choice.extras.length > 0 ? { extrasBy: choice.extrasBy ?? null } : {}),
    },
  })

  context.waitUntil(drainCampaign(context.env, made.campaignId))

  const body: NewsletterResponse = { campaignId: made.campaignId, totalRecipients: made.totalRecipients, status: 'sending' }
  return jsonResponse(body, 201)
}
