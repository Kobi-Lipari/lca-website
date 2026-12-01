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
// in (typedAddresses, Group email's own check and words, answered 400 just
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
// that leaves them out, or names the same, sends; typed addresses in the
// stored choice are refused, 403, to anyone but an LCA admin or the
// president. A draft (no time, after "Do not send it" among them) is sent
// to the body's choice exactly as before; its kept choice stays on the row
// for the page to offer. The mark empties the letter's time and its choice.
import type { Env } from '../../../../../types'
import { NEWSLETTER_LIST_ID } from '../../../../../../domain/mail/lists'
import { EMAIL_MAX_BYTES, renderNewsletter } from '../../../../../../domain/mail/newsletterLayout'
import type { NewsletterResponse } from '../../../../../../domain/contracts/mail'
import {
  newsletterSendRequestSchema,
  type NewsletterIssueRefused,
  type NewsletterSendCountResponse,
} from '../../../../../../domain/contracts/newsletter'
import { recordAdminAction } from '../../../../../utils/admin/audit'
import { holdsPresidentSeat } from '../../../../../utils/admin/presidentSeat'
import { drainCampaign, typedAddresses } from '../../../../../utils/admin/campaigns'
import { isResponse, requireListMailer } from '../../../../../utils/auth'
import { listMailParts } from '../../../../../utils/mail/footer'
import { letterToTest, pageNotFound, sendGap, type Refusal } from '../../../../../utils/mail/issues'
import { linkKeyCheck } from '../../../../../utils/mail/links'
import { createLetterCampaign, newsletterCounts, type SendChoice } from '../../../../../utils/mail/lists'
import { CHOICE_IS_THE_SCHEDULE_S, letterLater, sameAddresses, scheduledChoice } from '../../../../../utils/mail/schedule'
import {
  ALREADY_SENDING,
  LINK_KEY_MISSING,
  NOBODY_ON_THE_LIST,
  SEND_CHANGED,
  SEND_NO_SUBJECT,
  SEND_NO_SUBJECT_OR_WORDS,
  SEND_NO_WORDS,
  WAITS_FOR_SES,
  sendTooLong,
} from '../../../../../utils/mail/newsletterAnswers'
import { senderNow } from '../../../../../utils/mail/rules'
import { MAIL_LATER_ON, MAIL_PAGE_ON, MAIL_PAGE_SEND_ON } from '../../../../../utils/mail/switches'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../../../utils/response'
import { resolveSiteUrl } from '../../../../../utils/site'

/** A stand-in contact id, as long as every real one (32 hex characters), so the email is measured as anyone's would be. */
const MEASURE_CONTACT = '0'.repeat(32)

/** The 403 for extra addresses from anyone but an LCA admin or the president, who may type them on Group email too. */
const EXTRAS_ADMINS_ONLY = 'Only an LCA admin or the president may add extra addresses.'

const changed = (refused: Refusal) => {
  const body: NewsletterIssueRefused = { error: SEND_CHANGED, ...refused }
  return jsonResponse(body, 409)
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  if (!MAIL_PAGE_ON || !MAIL_PAGE_SEND_ON) return pageNotFound()
  const authed = await requireListMailer(context.request, context.env)
  if (isResponse(authed)) return authed

  const named = await parseBody(context.request, newsletterSendRequestSchema)
  if (named instanceof Response) return named

  // Decision 85: one send may also reach past members (decision 86) and addresses typed in, checked as
  // Group email checks its own. Untouched, the choice is the list alone and the send is as it was.
  const typed = typedAddresses(named.extraEmails)
  if ('error' in typed) return errorResponse(typed.error, 400)
  const db = context.env.DB
  const mayType = async () => authed.member.role === 'lca_admin' || (await holdsPresidentSeat(db, authed.member.id))
  // Rule 21: a letter that holds a time goes to the choice stored with it, for the count and the send alike.
  const kept = MAIL_LATER_ON ? scheduledChoice(await letterLater(db, NEWSLETTER_LIST_ID, named.issueId)) : null
  let choice: SendChoice
  if (kept) {
    const otherEnded = named.alsoEnded !== undefined && named.alsoEnded !== kept.alsoEnded
    const otherExtras = named.extraEmails !== undefined && !sameAddresses(typed.extras, kept.extras)
    if (otherEnded || otherExtras) return errorResponse(CHOICE_IS_THE_SCHEDULE_S, 409)
    if (kept.extras.length > 0 && !(await mayType())) return errorResponse(EXTRAS_ADMINS_ONLY, 403)
    choice = kept
  } else {
    // Typed addresses are Group email's, so only its senders may add them: a count over typed addresses would otherwise
    // tell anyone else whether an address is a member's, or has chosen out.
    if (typed.extras.length > 0 && !(await mayType())) return errorResponse(EXTRAS_ADMINS_ONLY, 403)
    choice = { alsoEnded: named.alsoEnded === true, extras: typed.extras }
  }
  if (named.countOnly === true) {
    const count: NewsletterSendCountResponse = { willGet: (await newsletterCounts(db, choice)).willGet }
    return jsonResponse(count)
  }

  if (senderNow() === 'resend') return errorResponse(WAITS_FOR_SES, 409)
  const secret = context.env.MAIL_LINK_SECRET
  if (!secret) return errorResponse(LINK_KEY_MISSING, 503)

  const read = await letterToTest(db, NEWSLETTER_LIST_ID, named.issueId, named.version)
  if ('notFound' in read) return pageNotFound()
  if ('refused' in read) return changed(read.refused)
  const letter = read.letter

  const gap = sendGap(letter)
  if (gap === 'both') return errorResponse(SEND_NO_SUBJECT_OR_WORDS, 400)
  if (gap === 'subject') return errorResponse(SEND_NO_SUBJECT, 400)
  if (gap === 'words') return errorResponse(SEND_NO_WORDS, 400)

  const parts = await listMailParts(context.env, { contactId: MEASURE_CONTACT, listId: NEWSLETTER_LIST_ID })
  const html = renderNewsletter({
    siteUrl: resolveSiteUrl(context.env),
    month: letter.monthLabel,
    subject: letter.subject,
    preheader: letter.preheader,
    bodyHtml: letter.bodyHtml,
    footerHtml: parts.footerHtml,
  })
  const size = new TextEncoder().encode(html).byteLength
  if (size > EMAIL_MAX_BYTES) return errorResponse(sendTooLong(size - EMAIL_MAX_BYTES), 413)

  if ((await newsletterCounts(db, choice)).willGet === 0) return errorResponse(NOBODY_ON_THE_LIST, 400)

  const result = await createLetterCampaign(db, {
    listId: NEWSLETTER_LIST_ID,
    issueId: letter.id,
    version: named.version,
    createdBy: authed.member.id,
    linkCheck: await linkKeyCheck(secret),
    choice,
  })
  if ('refused' in result) return changed(result.refused)
  if (!('made' in result)) return errorResponse(ALREADY_SENDING, 409)
  const made = result.made

  await recordAdminAction(db, authed.member, {
    action: 'group_email_sent',
    targetLabel: letter.subject,
    detail: { campaign_id: made.campaignId, recipients: made.totalRecipients, list: NEWSLETTER_LIST_ID, ...(made.reach ? { reach: made.reach } : {}) },
  })

  context.waitUntil(drainCampaign(context.env, made.campaignId))

  const body: NewsletterResponse = { campaignId: made.campaignId, totalRecipients: made.totalRecipients, status: 'sending' }
  return jsonResponse(body, 201)
}
