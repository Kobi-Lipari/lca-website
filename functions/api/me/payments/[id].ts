// functions/api/me/payments/[id].ts
//
// GET /api/me/payments/:id (memberPayments): one payment, for its receipt.
// It answers only a payment the signed-in member could see in their own
// Payments list: their own, or one for a child of theirs. Anything else is
// 404 with the same words, whether the id is someone else's payment, one
// that is not listed (still waiting, failed, free) or no payment at all, so
// the answer never says which ids exist. Private and never stored. While
// MEMBER_PAYMENTS_ON is unset it answers 404 before it reads anything.
import type { Env } from '../../../types'
import { isResponse, requireAuthedMember } from '../../../utils/auth'
import { findMemberPayment, MEMBER_PAYMENTS_ON } from '../../../utils/payments/memberPayments'
import { errorResponse, handleOptions, jsonResponse } from '../../../utils/response'
import type { MemberPaymentReceiptResponse } from '../../../../domain/contracts/memberPayments'

/** The one answer for a payment that is not the reader's to see. */
export const RECEIPT_NOT_FOUND = 'We could not find that payment on your account.'

/** The longest id read: a payment's id is far shorter, so anything longer is not one. */
const MAX_ID = 200

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

function noStore(response: Response): Response {
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!MEMBER_PAYMENTS_ON) return noStore(errorResponse('Not found', 404))
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return noStore(authed)
  const id = typeof context.params.id === 'string' ? context.params.id : ''
  if (!id || id.length > MAX_ID) return noStore(errorResponse(RECEIPT_NOT_FOUND, 404))
  const payment = await findMemberPayment(context.env.DB, authed.member.id, id)
  if (!payment) return noStore(errorResponse(RECEIPT_NOT_FOUND, 404))
  const body: MemberPaymentReceiptResponse = { payment, accountName: authed.member.full_name }
  return noStore(jsonResponse(body))
}
