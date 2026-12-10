// functions/utils/registration/householdOrders.ts
//
// Settling a household order once its Stripe checkout is paid. Both the
// Stripe webhook and the order's own status route call settleHouseholdOrder,
// so the order settles on whichever arrives first, and once: the memberships
// activate through their own claims (activateMembershipPayment), and the order
// row is claimed in the same batch that marks its entries paid.
import type { Env } from '../../types'
import { activateMembershipPayment } from '../membership/membershipActivation'
import { sendRegistrationConfirmations } from './registrationEmails'

/** ok: settled, or already was, or held for review. retry: the answer to Stripe that asks for the delivery again. */
export type HouseholdSettleOutcome = 'ok' | 'retry'

export interface OrderRow {
  id: string
  payer_member_id: string
  tournament_id: string
  status: string
  total_cents: number
  stripe_session_id: string | null
  checkout_url: string | null
}

export interface OrderLineRow {
  kind: string
  member_id: string | null
  registration_id: string | null
  payment_id: string | null
  label: string
  amount_cents: number
}

export async function loadOrder(db: D1Database, orderId: string): Promise<OrderRow | null> {
  return db.prepare(
    `SELECT id, payer_member_id, tournament_id, status, total_cents, stripe_session_id, checkout_url
       FROM registration_orders WHERE id = ?`,
  ).bind(orderId).first<OrderRow>()
}

export async function loadOrderLines(db: D1Database, orderId: string): Promise<OrderLineRow[]> {
  const { results } = await db.prepare(
    `SELECT kind, member_id, registration_id, payment_id, label, amount_cents
       FROM registration_order_lines WHERE order_id = ? ORDER BY id`,
  ).bind(orderId).all<OrderLineRow>()
  return results ?? []
}

/**
 * Settles the order once. `chargedCents` is what Stripe says it charged (null
 * when the caller does not know); a charge that is not the order's total
 * settles nothing and holds the order for review, so no entry is confirmed
 * for money that does not match. `eventId` is the Stripe event, recorded in
 * stripe_events in the same batch as the claim.
 */
export async function settleHouseholdOrder(
  env: Env,
  siteUrl: string,
  params: { orderId: string; paymentIntent: string | null; chargedCents: number | null; eventId?: string | null },
): Promise<HouseholdSettleOutcome> {
  const db = env.DB
  const order = await loadOrder(db, params.orderId)
  if (!order) return 'ok'
  if (order.status !== 'pending') return 'ok'

  if (params.chargedCents !== null && params.chargedCents !== order.total_cents) {
    await db.prepare(`UPDATE registration_orders SET status = 'review' WHERE id = ? AND status = 'pending'`)
      .bind(order.id).run()
    console.error(`household order ${order.id} charged ${params.chargedCents}, due ${order.total_cents}`)
    return 'ok'
  }

  const lines = await loadOrderLines(db, order.id)
  const memberships = lines.filter((l) => l.kind === 'membership' && l.payment_id && l.member_id)
  for (const m of memberships) {
    await activateMembershipPayment(db, {
      paymentId: m.payment_id as string,
      memberId: m.member_id as string,
      paymentIntent: params.paymentIntent,
    })
  }

  const entryIds = lines.filter((l) => l.kind === 'entry' && l.registration_id).map((l) => l.registration_id as string)
  const paymentIds = lines.filter((l) => l.kind === 'entry' && l.payment_id).map((l) => l.payment_id as string)
  const stillPaidByOrder = `EXISTS (SELECT 1 FROM registration_orders WHERE id = ?1 AND status = 'paid' AND stripe_payment_intent IS ?2)`
  const statements: D1PreparedStatement[] = [
    db.prepare(
      `UPDATE registration_orders
          SET status = 'paid', stripe_payment_intent = ?2, completed_at = datetime('now')
        WHERE id = ?1 AND status = 'pending'`,
    ).bind(order.id, params.paymentIntent),
    db.prepare(
      `UPDATE registrations SET payment_status = 'paid'
        WHERE id IN (SELECT value FROM json_each(?3)) AND ${stillPaidByOrder}`,
    ).bind(order.id, params.paymentIntent, JSON.stringify(entryIds)),
    db.prepare(
      `UPDATE payments SET status = 'completed', stripe_payment_intent = ?2
        WHERE id IN (SELECT value FROM json_each(?3)) AND status != 'completed' AND ${stillPaidByOrder}`,
    ).bind(order.id, params.paymentIntent, JSON.stringify(paymentIds)),
  ]
  if (params.eventId) {
    statements.push(
      db.prepare(`INSERT OR IGNORE INTO stripe_events (id, type) VALUES (?, 'checkout.session.completed')`).bind(params.eventId),
    )
  }
  let claim
  try {
    ;[claim] = await db.batch(statements)
  } catch (err) {
    console.error('household order settle failed:', err)
    return 'retry'
  }
  if (!claim || claim.meta.changes === 0) return 'ok'
  await sendRegistrationConfirmations(env, siteUrl, entryIds)
  return 'ok'
}
