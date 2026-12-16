// functions/api/admin/mail/not-delivered/clear.ts
//
// POST /api/admin/mail/not-delivered/clear { address }: takes one address off the Not delivered list (decision 107),
// so mail goes to it again, and writes an Admin activity row naming it masked and why it had been stopped. Only a
// bounce or an LCA admin's stop since the cutover is cleared; a spam report stays. Its contracts are
// notDeliveredClearRequestSchema and notDeliveredClearResponseSchema in domain/contracts/notDelivered.ts. While
// MAIL_TOOLS_ON is unset it answers 404 { error: 'Not found' } before reading anything. Let in as the list is: an LCA
// admin with a second factor, the President seat's holder and the Media manager seat's holder.
import type { Env } from '../../../../types'
import type { NotDeliveredClearResponse } from '../../../../../domain/contracts/notDelivered'
import { notDeliveredClearRequestSchema } from '../../../../../domain/contracts/notDelivered'
import { isResponse, requireListMailer } from '../../../../utils/auth'
import { pageNotFound } from '../../../../utils/mail/newsletterAnswers'
import { clearNotDelivered, NOT_ON_LIST } from '../../../../utils/mail/notDelivered'
import { MAIL_TOOLS_ON } from '../../../../utils/mail/switches'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  if (!MAIL_TOOLS_ON) return pageNotFound()
  const authed = await requireListMailer(context.request, context.env)
  if (isResponse(authed)) return authed
  const body = await parseBody(context.request, notDeliveredClearRequestSchema)
  if (body instanceof Response) return body
  const cleared = await clearNotDelivered(context.env.DB, authed.member, body.address)
  if (!cleared) return errorResponse(NOT_ON_LIST, 404)
  const answer: NotDeliveredClearResponse = { cleared }
  return jsonResponse(answer)
}
