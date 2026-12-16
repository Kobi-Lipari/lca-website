// functions/api/admin/members/invite.ts
// POST: an LCA admin invites one member: name, email, optional US Chess ID,
// role (and club for a club rep). Sends one email with a one-time sign-in
// link through the site's one sender. Admin only; audit logged with no address.
import type { Env } from '../../../types'
import { isResponse, requireAdmin } from '../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseJsonBody } from '../../../utils/response'
import { recordAdminAction } from '../../../utils/admin/audit'
import { INVITES_AN_HOUR, INVITE_BUSY_WORDS, INVITE_LIMIT_ROUTE, inviteMember } from '../../../utils/admin/invite'
import { limit } from '../../../utils/rateLimit'
import { validateInvite } from '../../../../domain/members/invite'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  const counted = await limit(context.env, context.request, INVITE_LIMIT_ROUTE, { perHour: INVITES_AN_HOUR, key: authed.member.id })
  if (!counted.ok) return errorResponse(counted.status === 429 ? INVITE_BUSY_WORDS : counted.error, counted.status)
  const checked = validateInvite(await parseJsonBody<Record<string, unknown>>(context.request))
  if (!checked.ok) return jsonResponse({ error: 'Some fields need attention.', errors: checked.errors }, 400)
  const v = checked.value
  if (v.clubId) {
    const club = await context.env.DB.prepare('SELECT 1 FROM clubs WHERE id = ?').bind(v.clubId).first()
    if (!club) return jsonResponse({ error: 'Some fields need attention.', errors: { clubId: 'That club does not exist.' } }, 400)
  }
  const result = await inviteMember(context.env, context.request, v)
  if (result.kind === 'exists') return errorResponse('A member with that email address already exists.', 409)
  if (result.kind === 'failed') return errorResponse('The account could not be made. Try again in a moment.', 502)
  await recordAdminAction(context.env.DB, authed.member, {
    action: 'member_invite', targetMemberId: result.member.id, targetLabel: v.fullName,
    detail: { role: v.role, club_id: v.clubId, email_sent: result.emailSent },
  })
  return jsonResponse({ member: { id: result.member.id, fullName: v.fullName, role: v.role }, emailSent: result.emailSent }, 201)
}
