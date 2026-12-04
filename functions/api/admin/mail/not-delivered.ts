// functions/api/admin/mail/not-delivered.ts
//
// GET /api/admin/mail/not-delivered: the Not delivered list (decision 107), every address mail no longer goes to since
// the cutover to Amazon SES (Friday, November 27, 2026, 9:29 PM CST), whole, with why and when, and the bounce rate
// Amazon watches from what the site records. Its contract is notDeliveredResponseSchema in
// domain/contracts/notDelivered.ts. While MAIL_TOOLS_ON is unset it answers 404 { error: 'Not found' } before reading
// anything. Let in: an LCA admin with a second factor, the President seat's holder and the Media manager seat's holder,
// by requireListMailer; everyone else gets its refusal. Nothing is written.
import type { Env } from '../../../types'
import { isResponse, requireListMailer } from '../../../utils/auth'
import { pageNotFound } from '../../../utils/mail/newsletterAnswers'
import { readNotDelivered } from '../../../utils/mail/notDelivered'
import { MAIL_TOOLS_ON } from '../../../utils/mail/switches'
import { handleOptions, jsonResponse } from '../../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!MAIL_TOOLS_ON) return pageNotFound()
  const authed = await requireListMailer(context.request, context.env)
  if (isResponse(authed)) return authed
  return jsonResponse(await readNotDelivered(context.env.DB), 200, { 'Cache-Control': 'no-store' })
}
