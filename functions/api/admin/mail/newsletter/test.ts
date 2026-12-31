// functions/api/admin/mail/newsletter/test.ts
//
// POST /api/admin/mail/newsletter/test: "Send a test to me" on the newsletter's own page, for the people requireListMailer
// admits. Its contract is newsletterTestLetterRequestSchema in domain/contracts/newsletter.ts. The guard answers first;
// then, while MAIL_LISTS_ON or MAIL_PAGE_ON is unset, 404 { error: 'Not found' }, with nothing written.
//
// The body names the open letter, { issueId, version }, and nothing else of it is read: the test goes to one address, the
// signed-in account's own, for everyone the guard lets in. An account with no address mail can reach gets
// TEST_TO_OWN_ADDRESS's words, 403, and no link key answers 503, both before anything is written. The letter is read from
// the database: the newsletter's open letter, which must be the one named at that version, or the answer is the save's
// 409, in the save's words (letterToTest and refusalWords in functions/utils/mail/issues.ts), or 404 for a letter that is
// not the newsletter's; then 400 in words for a letter with no subject or no words.
//
// What is sent is "[TEST] " and the letter's subject, the letter in the navy look (renderNewsletter in
// domain/mail/newsletterLayout.ts) with the real footer and both one-click headers for that person, as the newsletter
// itself would carry them, so its links can be tried. It is sent as kind 'test', so the gate refuses an address that no
// longer receives mail but reads no choice: someone who turned the newsletter off can still send themselves a test. An
// email over EMAIL_MAX_BYTES as drawn is refused, 413, in words that say by about how much. The email is drawn here with
// renderNewsletter, as listMessage in functions/utils/admin/campaigns.ts draws a list send made from the page in its look;
// test/integration/newsletter-page-send-edges.test.ts holds the two equal byte for byte. It writes nothing on the letter
// and no campaign; the person's contact is made when they have none, which puts them on no list. It is sent once.
//
// It answers 200 { sent: true, to }, or 424 { error } when it was not sent: 424, not 502, since on the live domain the
// host puts its own page in place of a 502, and the words are lost (decision 84). A refusal from Amazon SES also writes one
// warning to the log, with Amazon's words as amazonWords left them, and never the address, the subject or the body. No
// activity row is written for a test, as Group email's test writes none.
//
// It takes ?kind= (WS16 part 3, change A, decision 96): no kind, or 'newsletter', is the LCA newsletter, and 'tournament' a
// club tournament announcement on LCA tournament email (letterListOf in functions/utils/mail/newsletterAnswers.ts), asked
// after the guard and the 404: 400 in words for a kind not known, and 404 for 'tournament' while MAIL_TOURNAMENTS_ON is
// unset. Then a list with no sender written is refused 409 in NO_SENDER_WORDS's words.
//
// The test of an announcement is drawn in its own look (renderTournament in domain/mail/tournamentLayout.ts) from the open
// letter's stored facts and its club's name read now from clubs (letterLook in functions/utils/admin/campaigns.ts), and
// sent from LCA Tournaments; an announcement with no stored facts is refused 409 in TEST_NO_EVENT_WORDS's words, one whose
// stored facts cannot be used in ANNOUNCEMENT_SEND_WORDS.eventUnusable's, and one whose club the facts name is gone in
// TEST_CLUB_GONE_WORDS's, before the person's contact is made.
import type { Env } from '../../../../types'
import { isSendableAddress, normalizeAddress } from '../../../../../domain/mail/address'
import { DEFAULT_REPLY_TO, LIST_SENDERS } from '../../../../../domain/mail/addresses'
import { TEST_CLUB_GONE_WORDS, TEST_NO_EVENT_WORDS } from '../../../../../domain/mail/eventFacts'
import { ANNOUNCEMENT_SEND_WORDS } from '../../../../../domain/mail/sendLater'
import { EMAIL_MAX_BYTES, newsletterPlainText, renderNewsletter } from '../../../../../domain/mail/newsletterLayout'
import { holdsPicture } from '../../../../../domain/mail/letterPictures'
import { renderTournament } from '../../../../../domain/mail/tournamentLayout'
import {
  newsletterTestLetterRequestSchema,
  type NewsletterIssueRefused,
  type NewsletterTestLetterResponse,
} from '../../../../../domain/contracts/newsletter'
import { letterLook, wordsUnderRules } from '../../../../utils/admin/campaigns'
import { isResponse, requireListMailer, type AuthedMember } from '../../../../utils/auth'
import { listMailParts } from '../../../../utils/mail/footer'
import { bodyHasWords, letterToTest, refusalWords, type Letter } from '../../../../utils/mail/issues'
import { contactFor } from '../../../../utils/mail/lists'
import {
  LINK_KEY_MISSING,
  TEST_NO_SUBJECT,
  TEST_NO_SUBJECT_OR_WORDS,
  TEST_NO_WORDS,
  TEST_TO_OWN_ADDRESS,
  letterListOf,
  newsletterNotFound,
  noSenderRefusal,
  testTooLong,
} from '../../../../utils/mail/newsletterAnswers'
import { deliver, type SendResult } from '../../../../utils/mail/send'
import { MAIL_LISTS_ON, MAIL_PAGE_ON } from '../../../../utils/mail/switches'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../../utils/response'
import { resolveSiteUrl } from '../../../../utils/site'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requireListMailer(context.request, context.env)
  if (isResponse(authed)) return authed
  if (!MAIL_LISTS_ON || !MAIL_PAGE_ON) return newsletterNotFound()
  const listId = letterListOf(context.request)
  if (listId instanceof Response) return listId
  const noSender = noSenderRefusal(listId)
  if (noSender) return noSender
  return testOfLetter(context, authed, listId)
}

/** A test of an announcement that cannot be drawn, refused in words for why (change C). */
const testFaultWords = { noEvent: TEST_NO_EVENT_WORDS, eventUnusable: ANNOUNCEMENT_SEND_WORDS.eventUnusable, noClub: TEST_CLUB_GONE_WORDS } as const

/** Whether the failure is the mail service's own answer, not a refusal by the rules. */
function serviceAnswered(result: Exclude<SendResult, { ok: true }>): boolean {
  if (result.fromSes) return true
  return result.status !== undefined && !result.refused && !result.gateUnread && !result.limitRefused && !result.noAnswer
}

/** The page's answer when the mail service itself did not take the test: plain words, the service's own detail kept out. */
export const TEST_SERVICE_REFUSED =
  "The test could not be sent: the mail service did not take it. Try again in a few minutes, or ask the site's admin if it keeps happening."

/** Why a stored letter cannot be tested yet, in words, or null when it can: it has no subject, no words, or neither. */
function letterGap(letter: Letter): string | null {
  const subject = letter.subject.trim() !== ''
  const words = bodyHasWords(letter.bodyHtml)
  if (!subject && !words) return TEST_NO_SUBJECT_OR_WORDS
  if (!subject) return TEST_NO_SUBJECT
  return words ? null : TEST_NO_WORDS
}

/**
 * A test of the stored letter, the page's "Send a test to me": to the signed-in account's own address alone, the letter
 * as the database holds it at the version named, in its look (the navy newsletter's, or an announcement's own from its
 * stored club and facts) with the person's real footer and headers, sent once. Each refusal comes before anything is
 * sent; none writes on the letter.
 */
async function testOfLetter(context: Parameters<PagesFunction<Env>>[0], authed: AuthedMember, listId: string): Promise<Response> {
  const named = await parseBody(context.request, newsletterTestLetterRequestSchema)
  if (named instanceof Response) return named
  // The account's own address, for everyone the guard lets in; no address is read from the body.
  const to = normalizeAddress(authed.member.email ?? '')
  if (!isSendableAddress(to)) return errorResponse(TEST_TO_OWN_ADDRESS, 403)
  if (!context.env.MAIL_LINK_SECRET) return errorResponse(LINK_KEY_MISSING, 503)

  const read = await letterToTest(context.env.DB, listId, named.issueId, named.version)
  if ('notFound' in read) return newsletterNotFound()
  if ('refused' in read) {
    const refused: NewsletterIssueRefused = { error: refusalWords(read.refused.reason), ...read.refused }
    return jsonResponse(refused, 409)
  }
  const letter = read.letter
  const gap = letterGap(letter)
  if (gap) return errorResponse(gap, 400)

  const sender = LIST_SENDERS[listId]
  if (!sender) throw new Error('No sender is written for this list.')
  const drawn = await letterLook(context.env.DB, listId, letter)
  if ('fault' in drawn) return errorResponse(testFaultWords[drawn.fault], 409)
  const look = drawn.look
  const contactId = await contactFor(context.env.DB, to)
  const parts = await listMailParts(context.env, { contactId, listId })
  const base = { siteUrl: resolveSiteUrl(context.env), subject: letter.subject, preheader: letter.preheader, bodyHtml: letter.bodyHtml, footerHtml: parts.footerHtml }
  const html =
    look.look === 'tournament'
      ? renderTournament({ ...base, clubName: look.clubName, facts: look.facts })
      : renderNewsletter({ ...base, month: look.month, ...(look.logo === true ? { logo: true } : {}) })
  const size = new TextEncoder().encode(html).byteLength
  if (size > EMAIL_MAX_BYTES) return errorResponse(testTooLong(size - EMAIL_MAX_BYTES), 413)

  const subject = `[TEST] ${letter.subject}`
  // A newsletter letter that holds a picture also carries the plain part the send gives it, each picture named by its alt text.
  const text =
    look.look === 'navy' && holdsPicture(letter.bodyHtml)
      ? newsletterPlainText({ month: look.month, bodyHtml: letter.bodyHtml, footerHtml: parts.footerHtml, logo: look.logo === true })
      : undefined
  const result = await deliver(context.env, {
    kind: 'test',
    listId,
    headers: parts.headers,
    from: sender.from,
    fromName: sender.name,
    to,
    replyTo: context.env.REPLY_TO_EMAIL ?? DEFAULT_REPLY_TO,
    subject,
    html,
    ...(text !== undefined ? { text } : {}),
  })
  if (!result.ok) {
    if (result.fromSes) console.warn(`newsletter test: not sent, ${result.error}`)
    return errorResponse(serviceAnswered(result) ? TEST_SERVICE_REFUSED : `Failed to send test email: ${wordsUnderRules(result)}`, 424)
  }

  const body: NewsletterTestLetterResponse = { sent: true, to }
  return jsonResponse(body)
}
