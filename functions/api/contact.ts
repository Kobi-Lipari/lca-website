// functions/api/contact.ts
//
// The contact form no longer writes to contact_messages and fires a mail into
// a mailbox nobody reads. It opens a support ticket, optionally routed to a
// board seat, so every message that reaches LCA is tracked and replyable in
// one place.

import { MESSAGE_EMAIL_WORDS, MESSAGE_FIELDS_WORDS, isOneAddress, messageFields } from '../utils/formLimits'
import type { Env } from '../types'
import { isResponse, optionalAuthedMember, requireAdminView } from '../utils/auth'
import {
  errorResponse,
  handleOptions,
  jsonResponse,
  parseJsonBody,
} from '../utils/response'
import { createTicket, siteUrlFromRequest } from '../utils/admin/tickets'
import { verifyFormSpamCheck } from '../utils/spamCheck'
import { limit } from '../utils/rateLimit'
import { CONTACT_ROUTE, ticketAbuseRefusal } from '../utils/ticketAbuseGuard'
import { pauseRefusal } from '../utils/pauses'

/** The count for messages sent from the honor roll's Missing years card: a few an hour from one place. */
export const MISSING_YEARS_ROUTE = 'contact-missing-years'
export const MISSING_YEARS_AN_HOUR = 5

interface ContactBody {
  name: string
  email: string
  subject: string
  body: string
  /** Seat slug from /contact?to=… — unknown values fall back to general. */
  seatRef?: string | null
  /** The spam check's token; only read while the site key is set. */
  token?: unknown
  /** 'missing-years' marks a message from the Champions tab's card, which is counted per place. */
  source?: string | null
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  // Public forms paused on Admin (sitePauses): nothing is read or written.
  const paused = await pauseRefusal(context.env.DB, 'formsPaused')
  if (paused) return paused
  const body = await parseJsonBody<ContactBody>(context.request)

  if (!body?.name || !body?.email || !body?.subject || !body?.body) {
    return errorResponse('All fields are required', 400)
  }
  const fields = messageFields(body)
  if (!fields) return errorResponse(MESSAGE_FIELDS_WORDS, 400)
  if (!isOneAddress(fields.email)) return errorResponse(MESSAGE_EMAIL_WORDS, 400)
  Object.assign(body, fields)

  // The spam check, when the site key is set: before a count is kept, a ticket opened or a mail sent.
  const notPerson = await verifyFormSpamCheck(context.env, body.token, context.request)
  if (notPerson) return notPerson

  // The Missing years card on the Champions tab is public and sends the same general message, so its use is counted by place.
  if (body.source === 'missing-years') {
    const counted = await limit(context.env, context.request, MISSING_YEARS_ROUTE, { perHour: MISSING_YEARS_AN_HOUR })
    if (!counted.ok) return errorResponse(counted.error, counted.status)
  }

  // Guests are fine here; a logged-in submitter gets member_id bound to the
  // ticket, which is what lets them open it again later from /support.
  const authed = await optionalAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed

  const refused = await ticketAbuseRefusal(context.env, context.request, CONTACT_ROUTE, { memberId: authed?.member.id ?? null, email: body.email })
  if (refused) return refused

  const { ticketId, seat } = await createTicket(context.env, {
    name: body.name,
    email: body.email,
    subject: body.subject,
    body: body.body,
    memberId: authed?.member.id ?? null,
    seatRef: body.seatRef ?? null,
    siteUrl: siteUrlFromRequest(context.request, context.env),
  })

  return jsonResponse(
    { success: true, ticketId, routedTo: seat?.role ?? null },
    201,
  )
}

/**
 * Historical contact_messages rows, kept readable until you're satisfied
 * nothing in there still needs answering. New submissions no longer land here.
 */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authResult = await requireAdminView(context.request, context.env)
  if (isResponse(authResult)) return authResult

  const messages = await context.env.DB.prepare(
    `SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 100`,
  ).all()

  return jsonResponse({ messages: messages.results })
}