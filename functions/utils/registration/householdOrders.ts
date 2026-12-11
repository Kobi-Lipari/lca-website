// functions/utils/registration/householdOrders.ts
//
// Settling, releasing and reviewing a household order. The Stripe webhook and
// the order's own status route both call settleHouseholdOrder, so the order
// settles on whichever arrives first, and once.
//
// A payment settles only when the order still says what was paid for:
// - the charge is the order's total;
// - the payer, every player and the event are still on the site;
// - every entry is still unpaid and not withdrawn.
// Anything else puts the order in review (status 'review', with the reason
// written on it, an entry in the activity log, and a row in the admin home
// queue). In review nothing is confirmed: entries stay held and cannot be paid
// again (registrations/[id]/pay.ts refuses them), no membership is activated,
// and the payer is told the payment is being checked. An entry withdrawn before
// its payment landed also gets a "refund needed" line with what it was paid.
//
// An order whose checkout lapsed (Stripe's checkout.session.expired, or the
// page seen expired) or that the payer cancelled gives its entries and
// membership payments back: the entries are removed, so their seats are free.
import type { Env, MemberRow } from '../../types'
import { recordAdminAction } from '../admin/audit'
import { coverNamedChildren, markNamedChildren } from '../family'
import { activateMembershipPayment } from '../membership/membershipActivation'
import { sendRegistrationConfirmations } from './registrationEmails'

/** ok: settled, already settled, or held for review. retry: the answer to Stripe that asks for the delivery again. */
export type HouseholdSettleOutcome = 'ok' | 'retry'

/** What the payer reads while an order is held. */
export const REVIEW_WORDS = 'Your payment is being checked by LCA. Nothing has been confirmed yet, and you do not need to pay again.'

export interface OrderRow {
  id: string
  payer_member_id: string
  tournament_id: string
  status: string
  total_cents: number
  stripe_session_id: string | null
  checkout_url: string | null
  review_reason: string | null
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
    `SELECT id, payer_member_id, tournament_id, status, total_cents, stripe_session_id, checkout_url, review_reason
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

interface EntryState {
  id: string
  payment_status: string
  withdrawn_at: string | null
}

/** Puts a pending order in review with its reason, once, and tells the log. */
async function holdForReview(
  db: D1Database,
  order: OrderRow,
  reason: string,
  paymentIntent: string | null,
  refunds: Array<{ memberId: string | null; registrationId: string; label: string; cents: number }>,
): Promise<void> {
  const statements: D1PreparedStatement[] = [
    db.prepare(
      `UPDATE registration_orders SET status = 'review', review_reason = ?2, stripe_payment_intent = COALESCE(?3, stripe_payment_intent)
        WHERE id = ?1 AND status = 'pending'`,
    ).bind(order.id, reason, paymentIntent),
    ...refunds.map((r) => db.prepare(
      `INSERT INTO registration_order_lines (order_id, kind, member_id, registration_id, payment_id, label, amount_cents)
       SELECT ?1, 'refund_needed', ?2, ?3, NULL, ?4, ?5
        WHERE EXISTS (SELECT 1 FROM registration_orders WHERE id = ?1 AND status = 'review' AND review_reason = ?6)
          AND NOT EXISTS (SELECT 1 FROM registration_order_lines WHERE order_id = ?1 AND kind = 'refund_needed' AND registration_id = ?3)`,
    ).bind(order.id, r.memberId, r.registrationId, r.label, r.cents, reason)),
  ]
  const [claim] = await db.batch(statements)
  if (!claim || claim.meta.changes === 0) return
  console.error(`household order ${order.id} held for review: ${reason}`)
  const payer = await db.prepare('SELECT * FROM members WHERE id = ?').bind(order.payer_member_id).first<MemberRow>()
  if (payer) {
    await recordAdminAction(db, payer, {
      action: 'payment_change',
      targetMemberId: payer.id,
      targetLabel: `Household order ${order.id}`,
      detail: { from: 'pending', to: 'review', order: order.id, reason },
    })
  }
}

/**
 * Settles the order once. `chargedCents` is what Stripe says it charged (null
 * when the caller does not know), `eventId` the Stripe event, recorded in
 * stripe_events in the same batch as the claim and looked up first, so a
 * delivery that came before is not worked through again.
 */
export async function settleHouseholdOrder(
  env: Env,
  siteUrl: string,
  params: { orderId: string; paymentIntent: string | null; chargedCents: number | null; eventId?: string | null },
): Promise<HouseholdSettleOutcome> {
  const db = env.DB
  if (params.eventId) {
    const seen = await db.prepare('SELECT 1 AS seen FROM stripe_events WHERE id = ?').bind(params.eventId).first()
    if (seen) return 'ok'
  }
  const order = await loadOrder(db, params.orderId)
  if (!order) return 'ok'
  if (order.status !== 'pending') return 'ok'

  const lines = await loadOrderLines(db, order.id)
  const entryLines = lines.filter((l) => l.kind === 'entry')
  const entryIds = entryLines.map((l) => l.registration_id).filter((id): id is string => !!id)
  const paymentIds = entryLines.map((l) => l.payment_id).filter((id): id is string => !!id)

  // ── What the payment is checked against ─────────────────────────────────
  const problems: string[] = []
  const refunds: Array<{ memberId: string | null; registrationId: string; label: string; cents: number }> = []
  if (params.chargedCents !== null && params.chargedCents !== order.total_cents) {
    problems.push(`Charged ${params.chargedCents} cents; the order is ${order.total_cents} cents.`)
  }
  const payer = await db.prepare('SELECT membership_type, membership_status FROM members WHERE id = ?')
    .bind(order.payer_member_id).first<{ membership_type: string | null; membership_status: string | null }>()
  if (!payer) problems.push('The payer was removed from the site.')
  const event = await db.prepare('SELECT 1 AS here FROM tournaments WHERE id = ?').bind(order.tournament_id).first()
  if (!event) problems.push('The event was removed from the site.')
  const { results: stateRows } = await db.prepare(
    `SELECT id, payment_status, withdrawn_at FROM registrations WHERE id IN (SELECT value FROM json_each(?))`,
  ).bind(JSON.stringify(entryIds)).all<EntryState>()
  const states = new Map((stateRows ?? []).map((r) => [r.id, r]))
  if (entryLines.length === 0 || entryLines.some((l) => !l.registration_id || !states.has(l.registration_id))) {
    problems.push('A player or an entry was removed from the site.')
  }
  if ([...states.values()].some((s) => s.payment_status !== 'pending')) problems.push('An entry was already paid another way.')
  for (const l of entryLines) {
    const s = l.registration_id ? states.get(l.registration_id) : undefined
    if (s?.withdrawn_at) {
      problems.push('An entry was withdrawn before the payment arrived.')
      refunds.push({ memberId: l.member_id, registrationId: s.id, label: `Refund needed: ${l.label}`, cents: l.amount_cents })
    }
  }
  const membershipLines = lines.filter((l) => l.kind === 'membership' && l.payment_id && l.member_id)
  if (membershipLines.length > 0) {
    const { results: held } = await db.prepare(
      `SELECT id FROM members WHERE id IN (SELECT value FROM json_each(?))`,
    ).bind(JSON.stringify(membershipLines.map((l) => l.member_id))).all<{ id: string }>()
    if ((held ?? []).length < new Set(membershipLines.map((l) => l.member_id)).size) problems.push('A player to be given a membership was removed from the site.')
  }
  const heldCovered = lines.filter((l) => l.kind === 'family_covered' && !l.payment_id && l.member_id)
  if (heldCovered.length > 0 && !(payer?.membership_type === 'family' && payer.membership_status === 'active')) {
    problems.push('The payer no longer holds an active Family membership.')
  }
  if (problems.length > 0) {
    await holdForReview(db, order, [...new Set(problems)].join(' '), params.paymentIntent, refunds)
    return 'ok'
  }

  // ── Memberships, with the Family places named by the order ──────────────
  const tiers = new Map<string, string>()
  if (membershipLines.length > 0) {
    const { results } = await db.prepare(
      `SELECT id, reference_id FROM payments WHERE id IN (SELECT value FROM json_each(?))`,
    ).bind(JSON.stringify(membershipLines.map((l) => l.payment_id))).all<{ id: string; reference_id: string }>()
    for (const r of results ?? []) tiers.set(r.id, r.reference_id)
  }
  const familyPurchase = membershipLines.find((l) => tiers.get(l.payment_id as string) === 'family')
  if (familyPurchase) {
    // The order's children, named before the membership is activated: its sync then covers them, not the first
    // three by order added.
    const named = lines.filter((l) => l.kind === 'family_covered' && l.payment_id === familyPurchase.payment_id && l.member_id).map((l) => l.member_id as string)
    await markNamedChildren(db, order.payer_member_id, named, true)
  } else if (heldCovered.length > 0) {
    await markNamedChildren(db, order.payer_member_id, heldCovered.map((l) => l.member_id as string), false)
  }
  for (const m of membershipLines) {
    await activateMembershipPayment(db, {
      paymentId: m.payment_id as string,
      memberId: m.member_id as string,
      paymentIntent: params.paymentIntent,
    })
  }
  // Children a held Family membership covers are activated by the same sync.
  if (!familyPurchase && heldCovered.length > 0) await coverNamedChildren(db, order.payer_member_id)

  // ── The claim: the order, its entries and their payment rows, together ──
  const unchanged = `NOT EXISTS (SELECT 1 FROM registrations WHERE id IN (SELECT value FROM json_each(?3)) AND (payment_status != 'pending' OR withdrawn_at IS NOT NULL))`
  const stillPaidByOrder = `EXISTS (SELECT 1 FROM registration_orders WHERE id = ?1 AND status = 'paid' AND stripe_payment_intent IS ?2)`
  const statements: D1PreparedStatement[] = [
    db.prepare(
      `UPDATE registration_orders
          SET status = 'paid', stripe_payment_intent = ?2, completed_at = datetime('now')
        WHERE id = ?1 AND status = 'pending' AND ${unchanged}`,
    ).bind(order.id, params.paymentIntent, JSON.stringify(entryIds)),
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
    statements.push(db.prepare(`INSERT OR IGNORE INTO stripe_events (id, type) VALUES (?, 'checkout.session.completed')`).bind(params.eventId))
  }
  let claim
  try {
    ;[claim] = await db.batch(statements)
  } catch (err) {
    console.error('household order settle failed:', err)
    return 'retry'
  }
  if (!claim || claim.meta.changes === 0) {
    // An entry changed between the checks and the claim, or another delivery claimed the order: look again.
    const now = await loadOrder(db, order.id)
    if (now?.status === 'pending') {
      await holdForReview(db, now, 'An entry changed while the payment was being recorded.', params.paymentIntent, [])
    }
    return 'ok'
  }
  await sendRegistrationConfirmations(env, siteUrl, entryIds)
  return 'ok'
}

/**
 * Gives a pending order back: 'expired' when Stripe closed its checkout, 'cancelled' when the payer did. The entries
 * are removed (their seats are free again), their payment rows and the membership payment rows are marked failed.
 * Only a pending order moves; a paid or reviewed one is left alone. Safe to run again.
 */
export async function releaseHouseholdOrder(db: D1Database, orderId: string, status: 'expired' | 'cancelled'): Promise<boolean> {
  const order = await loadOrder(db, orderId)
  if (!order || order.status !== 'pending') return false
  const lines = await loadOrderLines(db, orderId)
  const entryIds = lines.filter((l) => l.kind === 'entry' && l.registration_id).map((l) => l.registration_id as string)
  const paymentIds = lines.filter((l) => l.payment_id && (l.kind === 'entry' || l.kind === 'membership')).map((l) => l.payment_id as string)
  const released = `EXISTS (SELECT 1 FROM registration_orders WHERE id = ?1 AND status = ?2)`
  const [claim] = await db.batch([
    db.prepare(`UPDATE registration_orders SET status = ?2, completed_at = datetime('now') WHERE id = ?1 AND status = 'pending'`).bind(orderId, status),
    db.prepare(`UPDATE payments SET status = 'failed' WHERE id IN (SELECT value FROM json_each(?3)) AND status = 'pending' AND ${released}`)
      .bind(orderId, status, JSON.stringify(paymentIds)),
    db.prepare(
      `DELETE FROM registrations WHERE id IN (SELECT value FROM json_each(?3)) AND payment_status = 'pending' AND ${released}`,
    ).bind(orderId, status, JSON.stringify(entryIds)),
  ])
  return !!claim && claim.meta.changes > 0
}
