// functions/utils/mail/newsletterAnswers.ts
//
// What the LCA newsletter's three admin endpoints share,
// functions/api/admin/mail/newsletter.ts, newsletter/test.ts and
// newsletter/stop.ts: the answer behind the guard while the newsletter is
// switched off, and the refusals' words, each written once. Since WS16
// part 3, change A, also what all nine of the page's endpoints share to
// serve either kind of letter: the list a request's ?kind= names, and the
// refusal of a send on a list with no sender.

import { LETTER_KIND_LISTS, NO_SENDER_SCHEDULE_WORDS, NO_SENDER_WORDS, UNKNOWN_KIND_WORDS, listHasSender, parseLetterKind } from '../../../domain/mail/letterKinds'
import { errorResponse } from '../response'
import { MAIL_TOURNAMENTS_ON } from './switches'

/**
 * The send's refusals and the test send's, word for word. WAITS_FOR_SES and ALREADY_SENDING are held in
 * domain/mail/newsletterWords.ts, which Group email's page reads too, so the page's words and the server's are one copy
 * (checkpoint M's review).
 */
export { ALREADY_SENDING, WAITS_FOR_SES } from '../../../domain/mail/newsletterWords'
/** The refusals of a test of the stored letter (WS16 part two, page step 6), held in the same file, which the page reads too. */
export { TEST_NO_SUBJECT, TEST_NO_SUBJECT_OR_WORDS, TEST_NO_WORDS, testTooLong } from '../../../domain/mail/newsletterWords'
/** The refusals of the page's real Send of the stored letter, and the empty list's, held in the same file, which the page reads too. */
export { NOBODY_ON_THE_LIST, SEND_CHANGED, SEND_NO_SUBJECT, SEND_NO_SUBJECT_OR_WORDS, SEND_NO_WORDS, sendTooLong } from '../../../domain/mail/newsletterWords'
export const LINK_KEY_MISSING = 'Not sent: the mail link key is missing on this deployment.'
export const NOTHING_SENDING = 'No newsletter is sending.'
/** The test send's refusal of a test through Amazon SES asked by anyone but an LCA admin (WS16 step 7). */
export const SES_TEST_ADMINS_ONLY = 'Only an LCA admin can send a test through Amazon SES.'
/** The test send's refusal of an address other than the sender's own, for anyone the Media manager seat admits (checkpoint M's review). */
export const TEST_TO_OWN_ADDRESS = "A test goes to your own account's email address."

/**
 * Every newsletter method's answer while MAIL_LISTS_ON is unset, given only after the guard, so a signed-out caller and
 * anyone who may not send get the guard's answer and learn nothing of whether the newsletter is switched on.
 */
export function newsletterNotFound(): Response {
  return errorResponse('Not found', 404)
}

/**
 * The answer of each of the newsletter page's methods while MAIL_PAGE_ON is unset, given before the request, the
 * session or the database is read, and of a letter or a send that is not the list's, whether or not it is another's:
 * the newsletter tab's own 404, under the page's name. Kept here, beside the tab's, so that functions/utils/mail/issues.ts
 * holds no answer and the scheduled-jobs worker, which reads letters through it, takes in none of the answer helpers.
 */
export const pageNotFound = newsletterNotFound

/**
 * The list a request's ?kind= names (domain/mail/letterKinds.ts), or the answer that refuses it: 400 in words for a
 * kind not known, two named among it; 404 for a tournament announcement while MAIL_TOURNAMENTS_ON is unset, as the
 * page's own 404, unless `evenSwitchedOff` (the stop alone, which then answers its own 404). No kind is the newsletter, so every request made before the kinds is answered as it was. Reads the
 * address alone, never the body, the session or the database.
 */
export function letterListOf(request: Request, opts: { evenSwitchedOff?: boolean } = {}): string | Response {
  const kind = parseLetterKind(new URL(request.url).searchParams.getAll('kind'))
  if (kind === null) return errorResponse(UNKNOWN_KIND_WORDS, 400)
  if (kind === 'tournament' && !MAIL_TOURNAMENTS_ON && opts.evenSwitchedOff !== true) return newsletterNotFound()
  return LETTER_KIND_LISTS[kind]
}

/**
 * The 409 for a send, a test or a time given on a list with no sender written, or null when the list has one: in
 * NO_SENDER_WORDS's words for a send or a test, and NO_SENDER_SCHEDULE_WORDS's for a time given (`asked` 'schedule').
 */
export function noSenderRefusal(listId: string, asked: 'send' | 'schedule' = 'send'): Response | null {
  if (listHasSender(listId)) return null
  return errorResponse(asked === 'schedule' ? NO_SENDER_SCHEDULE_WORDS : NO_SENDER_WORDS, 409)
}
