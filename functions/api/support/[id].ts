// functions/api/support/[id].ts
import { tooBusy } from '../../utils/busy'
import type { Env } from '../../types'
import { isResponse, requireUser } from '../../utils/auth'
import {
  errorResponse,
  handleOptions,
  jsonResponse,
  parseJsonBody,
} from '../../utils/response'
import { memberFollowUpStaffEmail } from '../../utils/email'
import { sendKept } from '../../utils/mail/kept'
import { resolveSiteUrl } from '../../utils/site'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

// Tickets created through the site form historically have member_id = NULL
// (the create call didn't send auth). A member still owns such a ticket if it
// was filed under their account email — so ownership is:
//   member_id matches, OR member_id is NULL and the ticket email matches.
const OWNS_TICKET =
  `id = ? AND (member_id = ? OR (member_id IS NULL AND lower(email) = lower(?)))`

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const user = await requireUser(context.request, context.env)
  if (isResponse(user)) return user

  const ticketId = context.params.id as string

  const ticket = await context.env.DB.prepare(
    `SELECT * FROM support_tickets WHERE ${OWNS_TICKET}`,
  ).bind(ticketId, user.id, user.email ?? '').first()

  if (!ticket) return errorResponse('Ticket not found', 404)

  const messages = await context.env.DB.prepare(
    `SELECT * FROM support_messages WHERE ticket_id = ? AND is_note = 0 ORDER BY created_at ASC`,
  ).bind(ticketId).all()

  // Ticket numbers are for staff and board members only.
  const visible = { ...(ticket as Record<string, unknown>) }
  delete visible.number
  return jsonResponse({ ticket: visible, messages: messages.results })
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const user = await requireUser(context.request, context.env)
  if (isResponse(user)) return user

  const ticketId = context.params.id as string
  const body = await parseJsonBody<{ body: string }>(context.request)

  if (!body?.body) return errorResponse('Message body is required', 400)
  if (typeof body.body !== 'string' || body.body.length > 10000) return errorResponse('Message is too long', 400)

  const ticket = await context.env.DB.prepare(
    `SELECT * FROM support_tickets WHERE ${OWNS_TICKET}`,
  ).bind(ticketId, user.id, user.email ?? '')
    .first<{ email: string; name: string; subject: string; member_id: string | null; number: number | null }>()

  if (!ticket) return errorResponse('Ticket not found', 404)

  const busy = await tooBusy(context.env, context.request, 'support-reply', 60, user.id)
  if (busy) return busy

  const messageId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

  await context.env.DB.prepare(
    `INSERT INTO support_messages (id, ticket_id, sender_id, sender_type, body)
     VALUES (?, ?, ?, 'member', ?)`,
  ).bind(messageId, ticketId, user.id, body.body).run()

  // A member reply reopens the conversation: an answered/resolved ticket the
  // member responds to is, by definition, not resolved for them. Also claims
  // ownership of legacy NULL-member tickets so future lookups hit the fast path.
  await context.env.DB.prepare(
    `UPDATE support_tickets
     SET status = 'open',
         updated_at = datetime('now'),
         member_id = COALESCE(member_id, ?)
     WHERE id = ?`,
  ).bind(user.id, ticketId).run()

  // Best-effort: the reply is already saved; a mail failure must not 500 it.
  await sendKept(context.env, 'support_note', {
    ...memberFollowUpStaffEmail({
      siteUrl: resolveSiteUrl(context.env, context.request),
      ticketId,
      ticketNumber: ticket.number,
      name: ticket.name,
      email: ticket.email,
      subject: ticket.subject,
      body: body.body,
    }),
    to: context.env.SUPPORT_EMAIL,
  })

  return jsonResponse({ success: true, messageId }, 201)
}
