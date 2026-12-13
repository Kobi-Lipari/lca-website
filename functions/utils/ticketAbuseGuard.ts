// functions/utils/ticketAbuseGuard.ts
//
// The guard in front of the two public ways to open a ticket, POST /api/support
// and POST /api/contact. A ticket mails an acknowledgement to the address the
// sender typed, so without a guard anyone could make the association's mail
// account write to any address, and flood the ticket inbox. Two counts, both
// made before anything is stored or sent:
//
//   1. a few tickets an hour from one place (the shared limiter,
//      functions/utils/rateLimit.ts): by network address for a guest, by member
//      id for a signed-in member;
//   2. a few tickets a day to one address, counted from the tickets already
//      opened by these two forms for that address (no new table), so one
//      address can never be sent more than a few acknowledgements a day.
//
// A refused request answers in words with no ticket stored and no mail sent.
import type { Env } from '../types'
import { errorResponse } from './response'
import { limit } from './rateLimit'

/** Tickets one place may open an hour through the public forms. */
export const TICKETS_AN_HOUR = 5
/** Tickets one address may be acknowledged for in a day. */
export const TICKETS_A_DAY_PER_ADDRESS = 3
/** The 429's words when an address has had its day's acknowledgements. */
export const ADDRESS_BUSY = 'Too many messages have been sent from this email address today. Try again tomorrow.'

/** Each form has its own hourly count. */
export const SUPPORT_ROUTE = 'support-ticket'
export const CONTACT_ROUTE = 'contact-ticket'

/** The address as it is counted: trimmed, lower case. */
export function addressKey(email: string): string {
  return String(email).trim().toLowerCase()
}

/** Answers a refusal for a request that may not open a ticket, or null when it may go on. */
export async function ticketAbuseRefusal(
  env: Env,
  request: Request,
  route: typeof SUPPORT_ROUTE | typeof CONTACT_ROUTE,
  who: { memberId: string | null; email: string },
): Promise<Response | null> {
  const counted = await limit(env, request, route, {
    perHour: TICKETS_AN_HOUR,
    ...(who.memberId ? { key: who.memberId } : {}),
  })
  if (!counted.ok) return errorResponse(counted.error, counted.status)

  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM support_tickets
      WHERE lower(email) = ? AND kind IS NULL AND created_at > datetime('now', '-1 day')`,
  ).bind(addressKey(who.email)).first<{ n: number }>()
  if (Number(row?.n ?? 0) >= TICKETS_A_DAY_PER_ADDRESS) return errorResponse(ADDRESS_BUSY, 429)
  return null
}
