// functions/api/membership/status-email.ts
//
// POST /api/membership/status-email: "Am I a member?" (WS12), behind the
// newMembership server switch. A visitor types an email address and always
// gets the same words back: "If that address belongs to a member, we have
// emailed the answer to it." Only the mailbox of a member's own address is
// told the answer (first name, tier, status, end date).
//
// So an anonymous visitor learns nothing about who is a member:
//   - the screen's answer is the same for a member, a non-member, an address
//     over its limit, and a mail service that failed;
//   - the database read and the email happen after the answer (waitUntil),
//     so the answer's timing does not depend on either;
//   - both counts are taken on every accepted request, whatever the address
//     is: one per connection (10 an hour, refused in words that depend on
//     that connection alone) and one per address (3 an hour, past which the
//     email is silently not sent, with the same screen answer);
//   - the address is in the body, never the URL, and is never logged.
// Text that is not an email address is refused with 400, which says nothing
// of any member.
import type { Env } from '../../types'
import { errorResponse, handleOptions, jsonResponse, parseJsonBody } from '../../utils/response'
import { limit } from '../../utils/rateLimit'
import { NEW_MEMBERSHIP_ON } from '../../utils/membershipSwitch'
import { mailStatusAnswer } from '../../utils/membership/statusEmail'
import { isSendableAddress, normalizeAddress } from '../../../domain/mail/address'
import { scanDay } from '../../../domain/scanner/scanDay'
import {
  STATUS_ADDRESS_ROUTE,
  STATUS_ASKED_WORDS,
  STATUS_BAD_ADDRESS_WORDS,
  STATUS_CONNECTION_ROUTE,
  STATUS_PER_ADDRESS,
  STATUS_PER_CONNECTION,
  STATUS_TOO_MANY_WORDS,
} from '../../../domain/membership/statusEmail'
import type { MembershipStatusResponse } from '../../../domain/contracts/membershipStatus'

const HEADERS = { 'Cache-Control': 'no-store' } as const

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  if (!NEW_MEMBERSHIP_ON) return errorResponse('Not found', 404)
  const { env, request } = context

  const body = await parseJsonBody<{ email?: unknown }>(request)
  const address = typeof body?.email === 'string' ? normalizeAddress(body.email) : ''
  if (!address || address.length > 254 || /[\r\n]/.test(address) || !isSendableAddress(address)) {
    return jsonResponse({ error: STATUS_BAD_ADDRESS_WORDS }, 400, HEADERS)
  }

  const fromHere = await limit(env, request, STATUS_CONNECTION_ROUTE, { perHour: STATUS_PER_CONNECTION })
  if (!fromHere.ok) return jsonResponse({ error: fromHere.status === 429 ? STATUS_TOO_MANY_WORDS : fromHere.error }, fromHere.status, HEADERS)

  // Counted for every address, a member's or not, so the count shows nothing.
  const toAddress = await limit(env, request, STATUS_ADDRESS_ROUTE, { perHour: STATUS_PER_ADDRESS, key: address })
  if (toAddress.ok) {
    // Louisiana's day, not the UTC one, which is already tomorrow in the evening.
    const today = scanDay()
    context.waitUntil(mailStatusAnswer(env, request, address, today))
  }

  const answer: MembershipStatusResponse = { message: STATUS_ASKED_WORDS }
  return jsonResponse(answer, 200, HEADERS)
}
