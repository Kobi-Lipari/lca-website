// functions/api/admin/household-orders/[id]/release.ts
//
// POST: "Release this order". An LCA admin gives up a household order held in review: the entries still unpaid are
// removed (their seats are free), the payments are marked failed, and the order records that the whole payment is to be
// refunded by hand in Stripe (a "refund needed" line; nothing is refunded here). The payer is told LCA released it.
// An order with a paid entry or an active membership is not released (the refund would leave them standing): it is
// settled instead. The step is written in the activity log.
import type { Env } from '../../../../types'
import { isResponse, requireAdmin } from '../../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse } from '../../../../utils/response'
import { loadOrder, releaseHouseholdOrder } from '../../../../utils/registration/householdOrders'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  const order = await loadOrder(context.env.DB, String(context.params.id ?? ''))
  if (!order) return errorResponse('Order not found', 404)
  if (order.status !== 'review') return errorResponse('Only an order held for review can be released here.', 409)
  const moved = await releaseHouseholdOrder(context.env.DB, order.id, 'released', authed.member)
  if (!moved) {
    return errorResponse(
      'An entry or a membership of this order is already paid, so it cannot be released: settle it to finish it, or undo those by hand first.',
      409,
    )
  }
  return jsonResponse({ orderId: order.id, status: 'released' })
}
