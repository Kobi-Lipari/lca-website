// functions/api/support.ts
import { MESSAGE_EMAIL_WORDS, MESSAGE_FIELDS_WORDS, isOneAddress, messageFields } from '../utils/formLimits'
import type { Env } from '../types'
import { isResponse, optionalAuthedMember, requireUser } from '../utils/auth'
import {
  errorResponse,
  handleOptions,
  jsonResponse,
  parseJsonBody,
} from '../utils/response'
import { createTicket, siteUrlFromRequest } from '../utils/admin/tickets'
import { verifyFormSpamCheck } from '../utils/spamCheck'
import { SUPPORT_ROUTE, ticketAbuseRefusal } from '../utils/ticketAbuseGuard'
import { pauseRefusal } from '../utils/pauses'

interface CreateTicketBody {
  name: string
  email: string
  subject: string
  body: string
  /** Optional board seat, same as the contact form. */
  seatRef?: string | null
  /** The spam check's token; only read while the site key is set. */
  token?: unknown
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

/**
 * Ticket creation now lives in utils/admin/tickets.ts, shared with /api/contact.
 * The inline INSERTs and notification mail that used to be here diverged from
 * the contact endpoint's copy — one helper means reply-to, seat routing and
 * holder notification behave identically no matter which form was used.
 */
export const onRequestPost: PagesFunction<Env> = async (context) => {
  // Public forms paused on Admin (sitePauses): nothing is read or written.
  const paused = await pauseRefusal(context.env.DB, 'formsPaused')
  if (paused) return paused
  const body = await parseJsonBody<CreateTicketBody>(context.request)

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

  const authed = await optionalAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed

  const refused = await ticketAbuseRefusal(context.env, context.request, SUPPORT_ROUTE, { memberId: authed?.member.id ?? null, email: body.email })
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

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const user = await requireUser(context.request, context.env)
  if (isResponse(user)) return user

  // Get member email from D1
  const member = await context.env.DB.prepare(
    'SELECT email FROM members WHERE id = ?',
  ).bind(user.id).first<{ email: string }>()

  // The detail's rule of whose a ticket is (./support/[id].ts): the member's own, or one a guest filed under the
  // member's address. A ticket another signed-in member filed with this member's address typed in is that member's.
  const tickets = await context.env.DB.prepare(
    `SELECT t.*,
      b.role AS seat_role,
      (SELECT COUNT(*) FROM support_messages m WHERE m.ticket_id = t.id AND m.is_note = 0) as message_count,
      (SELECT body FROM support_messages m WHERE m.ticket_id = t.id AND m.is_note = 0 ORDER BY created_at DESC LIMIT 1) as last_message
     FROM support_tickets t
     LEFT JOIN board_members b ON b.id = t.seat_id
     WHERE t.member_id = ?1 OR (t.member_id IS NULL AND lower(t.email) = lower(?2) AND ?2 != '')
     ORDER BY t.updated_at DESC`,
  ).bind(user.id, member?.email ?? '').all()

  // Ticket numbers are for staff and board members only.
  const visible = (tickets.results ?? []).map((row) => {
    const t = { ...row }
    delete t.number
    return t
  })
  return jsonResponse({ tickets: visible })
}