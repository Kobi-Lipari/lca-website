// functions/api/admin/members/invite/resend.ts
// POST { email }: an LCA admin sends an existing member a new one-time sign-in link, through the same email and link
// as an invitation. Admin only (second factor required); at most 30 an hour per admin, counted with the invitations;
// audited with no address.
import type { Env } from '../../../../types'
import { isResponse, requireAdmin } from '../../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseJsonBody } from '../../../../utils/response'
import { recordAdminAction } from '../../../../utils/admin/audit'
import { INVITES_AN_HOUR, INVITE_BUSY_WORDS, INVITE_LIMIT_ROUTE, resendSignIn } from '../../../../utils/admin/invite'
import { limit } from '../../../../utils/rateLimit'
import { isSendableAddress, normalizeAddress } from '../../../../../domain/mail/address'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  const counted = await limit(context.env, context.request, INVITE_LIMIT_ROUTE, { perHour: INVITES_AN_HOUR, key: authed.member.id })
  if (!counted.ok) return errorResponse(counted.status === 429 ? INVITE_BUSY_WORDS : counted.error, counted.status)
  const body = await parseJsonBody<{ email?: unknown }>(context.request)
  const email = typeof body?.email === 'string' ? normalizeAddress(body.email) : ''
  if (!email || email.length > 254 || !isSendableAddress(email)) return errorResponse('Enter a valid email address.', 400)
  const result = await resendSignIn(context.env, context.request, email)
  if (result.kind === 'none') return errorResponse('No member with that email address can sign in.', 404)
  if (result.kind === 'failed') return errorResponse('The sign-in link could not be sent. Try again in a moment.', 502)
  await recordAdminAction(context.env.DB, authed.member, { action: 'member_invite_resend', targetMemberId: result.member.id, targetLabel: result.member.full_name })
  return jsonResponse({ sent: true })
}
