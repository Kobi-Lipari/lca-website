// functions/api/registrations/household/[orderId].ts
//
// GET: where a household order stands, for the success page and My LCA. Only
// the payer may read it. A pending order is checked with Stripe, so an order
// whose webhook never arrived still settles, once, against the amount Stripe
// says it charged (settleHouseholdOrder), and one whose checkout lapsed is
// given back.
// DELETE: the payer cancels an order that is still waiting for payment; its
// entries are removed and its seats are free again. An order already paid is
// not cancelled.
// These two are not gated by HOUSEHOLD_CHECKOUT_ON: it gates making orders,
// never reading or settling one that exists.
import type { Env } from '../../../types'
import { isResponse, requireAuthedMember } from '../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse } from '../../../utils/response'
import { retrieveCheckoutSession } from '../../../utils/stripe'
import { resolveSiteUrl } from '../../../utils/site'
import { expireCheckoutsLater } from '../../../utils/payments/staleCheckouts'
import {
  REVIEW_WORDS, loadOrder, loadOrderLines, releaseHouseholdOrder, settleHouseholdOrder,
} from '../../../utils/registration/householdOrders'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

async function ownOrder(context: Parameters<PagesFunction<Env>>[0]) {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const order = await loadOrder(context.env.DB, String(context.params.orderId ?? ''))
  // Someone else's order reads as missing.
  if (!order || order.payer_member_id !== authed.member.id) return errorResponse('Order not found', 404)
  return order
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const found = await ownOrder(context)
  if (found instanceof Response) return found
  let order = found

  let paymentUrl: string | null = null
  if (order.status === 'pending' && order.stripe_session_id) {
    const session = await retrieveCheckoutSession(context.env.STRIPE_SECRET_KEY, order.stripe_session_id).catch(() => null)
    if (session?.payment_status === 'paid') {
      await settleHouseholdOrder(context.env, resolveSiteUrl(context.env, context.request), {
        orderId: order.id, paymentIntent: session.payment_intent, chargedCents: session.amount_total,
      })
    } else if (session?.status === 'expired') {
      await releaseHouseholdOrder(context.env.DB, order.id, 'expired')
    } else if (session?.status === 'open') {
      paymentUrl = session.url
    }
    order = (await loadOrder(context.env.DB, order.id)) ?? order
  }
  const lines = await loadOrderLines(context.env.DB, order.id)
  return jsonResponse({
    orderId: order.id,
    status: order.status,
    totalCents: order.total_cents,
    paymentUrl: order.status === 'pending' ? paymentUrl : null,
    message: order.status === 'review' ? REVIEW_WORDS : null,
    lines: lines.filter((l) => l.kind !== 'refund_needed').map((l) => ({
      kind: l.kind, memberId: l.member_id, label: l.label, amountCents: l.amount_cents,
    })),
  })
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const found = await ownOrder(context)
  if (found instanceof Response) return found
  const order = found
  if (order.status !== 'pending') {
    return errorResponse(
      order.status === 'paid' || order.status === 'review'
        ? 'This order was paid, so it cannot be cancelled here.'
        : 'This order is already closed.',
      409,
    )
  }
  if (order.stripe_session_id) {
    // A checkout paid a moment ago settles instead of being cancelled.
    const session = await retrieveCheckoutSession(context.env.STRIPE_SECRET_KEY, order.stripe_session_id).catch(() => null)
    if (session?.payment_status === 'paid') {
      await settleHouseholdOrder(context.env, resolveSiteUrl(context.env, context.request), {
        orderId: order.id, paymentIntent: session.payment_intent, chargedCents: session.amount_total,
      })
      return errorResponse('This order was just paid, so it cannot be cancelled.', 409)
    }
    expireCheckoutsLater(context, [order.stripe_session_id])
  }
  await releaseHouseholdOrder(context.env.DB, order.id, 'cancelled')
  const closed = await loadOrder(context.env.DB, order.id)
  return jsonResponse({ orderId: order.id, status: closed?.status ?? 'cancelled' })
}
