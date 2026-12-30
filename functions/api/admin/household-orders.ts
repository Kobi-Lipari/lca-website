// functions/api/admin/household-orders.ts
//
// GET /api/admin/household-orders: the household orders held in review, for the admin's page that settles or releases
// them (the queue's "Payment held for review" rows link there). Each carries why it is held, who paid, its entries
// and amounts, any refund already known to be owed, and Stripe's session id as plain text, to look up in Stripe.
// Read like the admin screens: an LCA admin with a second factor, and the view-only roles. Never cached.
// Not gated by HOUSEHOLD_CHECKOUT_ON: it is for money that was already taken.
import type { Env } from '../../types'
import type { HouseholdReviewListResponse } from '../../../domain/contracts/registration'
import { isResponse, requireAdminView } from '../../utils/auth'
import { handleOptions, jsonResponse } from '../../utils/response'
import { loadOrderLines, orderHasPaidRows } from '../../utils/registration/householdOrders'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

interface HeldRow {
  id: string
  review_reason: string | null
  total_cents: number
  created_at: string
  stripe_session_id: string | null
  stripe_payment_intent: string | null
  payer_member_id: string
  payer_name: string | null
}

/** The orders held in review, for this page's answer and the Money page's (./money.ts). */
export async function loadHeldOrders(db: D1Database): Promise<HouseholdReviewListResponse['orders']> {
  const { results } = await db.prepare(
    `SELECT o.id, o.review_reason, o.total_cents, o.created_at, o.stripe_session_id, o.stripe_payment_intent, o.payer_member_id,
            m.full_name AS payer_name
       FROM registration_orders o LEFT JOIN members m ON m.id = o.payer_member_id
      WHERE o.status = 'review'
      ORDER BY o.created_at ASC LIMIT 100`,
  ).all<HeldRow>().catch(() => ({ results: [] as HeldRow[] }))
  const orders: HouseholdReviewListResponse['orders'] = []
  for (const o of results ?? []) {
    const lines = await loadOrderLines(db, o.id)
    const entryIds = lines.filter((l) => l.kind === 'entry' && l.registration_id).map((l) => l.registration_id as string)
    const { results: rows } = await db.prepare(
      `SELECT id, payment_status, withdrawn_at FROM registrations WHERE id IN (SELECT value FROM json_each(?))`,
    ).bind(JSON.stringify(entryIds)).all<{ id: string; payment_status: string; withdrawn_at: string | null }>()
    const entries = lines.filter((l) => l.kind === 'entry')
    // Settling needs every entry still there and not withdrawn; an order whose entries are gone can only be released.
    const canSettle = entries.length > 0 && entries.every((l) => {
      const r = (rows ?? []).find((x) => x.id === l.registration_id)
      return !!r && !r.withdrawn_at
    })
    const paymentIds = lines.filter((l) => l.payment_id && (l.kind === 'entry' || l.kind === 'membership')).map((l) => l.payment_id as string)
    // Releasing gives the payment back by hand, so it is offered only while nothing in the order is paid.
    const canRelease = !(await orderHasPaidRows(db, entryIds, paymentIds))
    orders.push({
      orderId: o.id,
      reason: o.review_reason ?? '',
      totalCents: o.total_cents,
      createdAt: o.created_at,
      payerName: o.payer_name,
      stripeSessionId: o.stripe_session_id,
      stripePaymentIntent: o.stripe_payment_intent,
      entries: lines.filter((l) => l.kind === 'entry' || l.kind === 'membership').map((l) => ({ kind: l.kind as 'entry' | 'membership', label: l.label, amountCents: l.amount_cents })),
      refundsNeeded: lines.filter((l) => l.kind === 'refund_needed').map((l) => ({ label: l.label, amountCents: l.amount_cents })),
      canSettle,
      canRelease,
    })
  }
  return orders
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireAdminView(context.request, context.env)
  if (isResponse(authed)) return authed
  const orders = await loadHeldOrders(context.env.DB)
  return jsonResponse({ orders } satisfies HouseholdReviewListResponse, 200, { 'Cache-Control': 'private, no-store' })
}
