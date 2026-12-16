// functions/api/admin/household-orders/[id]/settle.ts
//
// POST: "Settle this order". An LCA admin who has looked the payment up in Stripe and found it paid settles a household
// order held in review: its entries are marked paid, its memberships activated and the Family places named, as for any
// paid order, without checking the amount again. Everything else is still checked: if an entry is gone or withdrawn the
// order stays in review and the answer says why (it can then only be released). The step is written in the activity log.
import type { Env } from '../../../../types'
import { isResponse, requireAdmin } from '../../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse } from '../../../../utils/response'
import { resolveSiteUrl } from '../../../../utils/site'
import { loadOrder, logOrderAction, settleHouseholdOrder } from '../../../../utils/registration/householdOrders'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  const order = await loadOrder(context.env.DB, String(context.params.id ?? ''))
  if (!order) return errorResponse('Order not found', 404)
  if (order.status !== 'review') return errorResponse('Only an order held for review can be settled here.', 409)
  const outcome = await settleHouseholdOrder(context.env, resolveSiteUrl(context.env, context.request), {
    orderId: order.id, paymentIntent: null, chargedCents: null, force: true,
  })
  if (outcome === 'retry') return errorResponse('The order could not be recorded just now. Please try again.', 503)
  const after = await loadOrder(context.env.DB, order.id)
  if (after?.status !== 'paid') {
    return errorResponse(`The order was not settled: ${after?.review_reason ?? 'it is still held'}`, 409)
  }
  await logOrderAction(context.env.DB, after, { from: 'review', to: 'paid', by: 'admin' }, authed.member)
  return jsonResponse({ orderId: after.id, status: after.status })
}
