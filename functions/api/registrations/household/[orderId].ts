// functions/api/registrations/household/[orderId].ts
//
// GET: where a household order stands, for the success page and My LCA. Only
// the payer may read it. A pending order is checked with Stripe, so an order
// whose webhook never arrived still settles, once (settleHouseholdOrder).
// Off while HOUSEHOLD_CHECKOUT_ON is false: 404.
import type { Env } from '../../../types'
import { isResponse, requireAuthedMember } from '../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse } from '../../../utils/response'
import { retrieveCheckoutSession } from '../../../utils/stripe'
import { resolveSiteUrl } from '../../../utils/site'
import { HOUSEHOLD_CHECKOUT_ON } from '../../../utils/registration/checkout'
import { loadOrder, loadOrderLines, settleHouseholdOrder } from '../../../utils/registration/householdOrders'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!HOUSEHOLD_CHECKOUT_ON) return errorResponse('Not found', 404)
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const orderId = String(context.params.orderId ?? '')
  let order = await loadOrder(context.env.DB, orderId)
  // Someone else's order reads as missing.
  if (!order || order.payer_member_id !== authed.member.id) return errorResponse('Order not found', 404)

  let paymentUrl: string | null = null
  if (order.status === 'pending' && order.stripe_session_id) {
    const session = await retrieveCheckoutSession(context.env.STRIPE_SECRET_KEY, order.stripe_session_id).catch(() => null)
    if (session?.payment_status === 'paid') {
      await settleHouseholdOrder(context.env, resolveSiteUrl(context.env, context.request), {
        orderId: order.id, paymentIntent: session.payment_intent, chargedCents: null,
      })
      order = (await loadOrder(context.env.DB, orderId)) ?? order
    } else if (session?.status === 'open') {
      paymentUrl = session.url
    }
  }
  const lines = await loadOrderLines(context.env.DB, order.id)
  return jsonResponse({
    orderId: order.id,
    status: order.status,
    totalCents: order.total_cents,
    paymentUrl,
    lines: lines.map((l) => ({ kind: l.kind, memberId: l.member_id, label: l.label, amountCents: l.amount_cents })),
  })
}
