// functions/api/me/card.ts
//
// GET /api/me/card (memberCardQr): the signed-in member's own card: their name,
// membership and a signed token (functions/utils/memberCardToken.ts) the page
// draws as a QR in the browser. Private, never stored. It names no one but the
// caller, and the token carries the caller's id and an expiry only. While
// MEMBER_CARD_QR_ON is unset it answers 404 before it reads anything.
import type { Env } from '../../types'
import { hasActiveMembershipOn } from '../../../domain/membership/requirement'
import { scanDay } from '../../../domain/scanner/scanDay'
import { isResponse, requireAuthedMember } from '../../utils/auth'
import { MEMBER_CARD_QR_ON } from '../../utils/memberCard'
import { issueMemberCardToken } from '../../utils/memberCardToken'
import { errorResponse, handleOptions, jsonResponse } from '../../utils/response'
import { TokenKeyMissing } from '../../utils/tokens'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

function noStore(response: Response): Response {
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!MEMBER_CARD_QR_ON) return noStore(errorResponse('Not found', 404))
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return noStore(authed)
  const { member } = authed
  const now = new Date()
  let issued: { token: string; expiresAt: string }
  try {
    issued = await issueMemberCardToken(context.env, member.id, now)
  } catch (error) {
    if (error instanceof TokenKeyMissing) return noStore(errorResponse('The card is not available right now.', 503))
    throw error
  }
  const status = member.membership_status === 'active' || member.membership_status === 'expired' ? member.membership_status : 'none'
  const active = hasActiveMembershipOn(member, scanDay(now))
  const family = (member as { membership_type?: string | null }).membership_type === 'family'
  return noStore(jsonResponse({
    memberId: member.id,
    name: member.full_name,
    tier: active ? (family ? 'Family' : 'Individual') : null,
    status: active ? 'active' : status === 'active' ? 'expired' : status,
    validThrough: member.membership_expiry ?? null,
    token: issued.token,
    expiresAt: issued.expiresAt,
  }))
}
