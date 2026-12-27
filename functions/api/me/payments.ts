// functions/api/me/payments.ts
//
// GET /api/me/payments (memberPayments): what the signed-in member has paid,
// and what was paid for their children, newest first, for My LCA's Payments
// list. Private and never stored by a browser or a cache. The rules of what
// is listed are in functions/utils/payments/memberPayments.ts. While
// MEMBER_PAYMENTS_ON is unset it answers 404 before it reads anything.
import type { Env } from '../../types'
import { isResponse, requireAuthedMember } from '../../utils/auth'
import { listMemberPayments, MEMBER_PAYMENTS_LIMIT, MEMBER_PAYMENTS_ON } from '../../utils/payments/memberPayments'
import { errorResponse, handleOptions, jsonResponse } from '../../utils/response'
import type { MemberPaymentsResponse } from '../../../domain/contracts/memberPayments'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

function noStore(response: Response): Response {
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!MEMBER_PAYMENTS_ON) return noStore(errorResponse('Not found', 404))
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return noStore(authed)
  const payments = await listMemberPayments(context.env.DB, authed.member.id)
  const body: MemberPaymentsResponse = { payments, more: payments.length >= MEMBER_PAYMENTS_LIMIT }
  return noStore(jsonResponse(body))
}
