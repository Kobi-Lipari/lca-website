// functions/api/registrations/household/[orderId].ts
//
// GET: where a household order stands, for the success page and My LCA. Only
// the payer may read it. A pending order is checked with Stripe, so an order
// whose webhook never arrived still settles, once, against the amount Stripe
// says it charged (settleHouseholdOrder), and one whose checkout lapsed is
// given back. A cancelled or lapsed order that Stripe says was paid anyway goes
// to review, never dropped.
// DELETE: the payer cancels an order that is still waiting for payment. Stripe
// is asked to close the checkout first, and the order is given back only once
// it is closed (or already was): if Stripe cannot be reached the order stays as
// it is and the payer tries again, so a page that may still be open never
// takes a payment for entries whose seats were let go. An order already paid is
// not cancelled.
// These two are not gated by HOUSEHOLD_CHECKOUT_ON: it gates making orders,
// never reading or settling one that exists.
import type { Env } from '../../../types'
import { isResponse, requireAuthedMember } from '../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse } from '../../../utils/response'
import { expireCheckoutSession, retrieveCheckoutSession } from '../../../utils/stripe'
import { eventIsCancelled } from '../../../utils/events/cancelColumn'
import { CANCELLED_REFUSALS } from '../../../../domain/events/cancelled'
import { resolveSiteUrl } from '../../../utils/site'
import {
  loadOrder, loadOrderLines, orderMessage, releaseHouseholdOrder, settleHouseholdOrder, type OrderRow,
} from '../../../utils/registration/householdOrders'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const CANCEL_FAILED = 'Could not close the payment page just now, so the order was not cancelled. Please try again in a moment.'

async function ownOrder(context: Parameters<PagesFunction<Env>>[0]): Promise<OrderRow | Response> {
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
  const siteUrl = resolveSiteUrl(context.env, context.request)

  let paymentUrl: string | null = null
  const open = order.status === 'pending' || order.status === 'cancelled' || order.status === 'expired'
  if (open && order.stripe_session_id) {
    const session = await retrieveCheckoutSession(context.env.STRIPE_SECRET_KEY, order.stripe_session_id).catch(() => null)
    if (session?.payment_status === 'paid') {
      // Whatever the order says now, a paid checkout is settled, or held for review when the order was let go.
      await settleHouseholdOrder(context.env, siteUrl, { orderId: order.id, paymentIntent: session.payment_intent, chargedCents: session.amount_total })
    } else if (order.status === 'pending' && session?.status === 'expired') {
      await releaseHouseholdOrder(context.env.DB, order.id, 'expired')
    } else if (order.status === 'pending' && session?.status === 'open') {
      paymentUrl = session.url
    }
    order = (await loadOrder(context.env.DB, order.id)) ?? order
  }
  const lines = await loadOrderLines(context.env.DB, order.id)
  // An order still waiting when its event was cancelled is not offered for payment.
  const cancelled = order.status === 'pending' && (await eventIsCancelled(context.env.DB, order.tournament_id))
  return jsonResponse({
    orderId: order.id,
    status: order.status,
    totalCents: order.total_cents,
    paymentUrl: order.status === 'pending' && !cancelled ? paymentUrl : null,
    message: cancelled ? CANCELLED_REFUSALS.pay : orderMessage(order.status),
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
  const siteUrl = resolveSiteUrl(context.env, context.request)
  if (order.stripe_session_id) {
    const settleIfPaid = async (): Promise<boolean> => {
      const session = await retrieveCheckoutSession(context.env.STRIPE_SECRET_KEY, order.stripe_session_id as string).catch(() => null)
      if (session?.payment_status !== 'paid') return false
      await settleHouseholdOrder(context.env, siteUrl, { orderId: order.id, paymentIntent: session.payment_intent, chargedCents: session.amount_total })
      return true
    }
    // A checkout paid a moment ago settles instead of being cancelled.
    if (await settleIfPaid()) return errorResponse('This order was just paid, so it cannot be cancelled.', 409)
    const closed = await expireCheckoutSession(context.env.STRIPE_SECRET_KEY, order.stripe_session_id)
    // Stripe could not close the page: it may still be open, so the seats are kept and nothing changes.
    if (closed === 'failed') return errorResponse(CANCEL_FAILED, 424)
    // Not open any more: it was paid or it lapsed. Look once more before letting the seats go.
    if (closed === 'closed' && (await settleIfPaid())) return errorResponse('This order was just paid, so it cannot be cancelled.', 409)
  }
  await releaseHouseholdOrder(context.env.DB, order.id, 'cancelled')
  const done = await loadOrder(context.env.DB, order.id)
  return jsonResponse({ orderId: order.id, status: done?.status ?? 'cancelled' })
}
