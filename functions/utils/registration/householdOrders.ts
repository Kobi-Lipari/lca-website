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
// An entry the director has already checked in or paired is kept, with its
// payment row still to be paid: it is only let go by the order, and is paid
// from then on as any unpaid entry is (Pay now, or recorded at the door).
// A payment that still arrives for such an order is never dropped: the order
// goes to review, for an admin to refund or to enter the players again.
//
// The order is claimed first (entries paid, order paid, the Family places
// named) in one batch; the memberships are activated after it, each by its own
// claim, so a claim that missed activates nothing, and an activation that
// throws puts the order in review to be finished again (finishing is safe to
// repeat). An admin settles or releases an order held in review
// (functions/api/admin/household-orders).
import type { Env, MemberRow } from '../../types'
import { recordAdminAction } from '../admin/audit'
import { coverNamedChildren } from '../family'
import { activateMembershipPayment } from '../membership/membershipActivation'
import { sendMembershipConfirmation } from '../membership/confirmationEmail'
import { sendRegistrationConfirmations } from './registrationEmails'
import { escapeHtml } from '../email'
import { sendKept } from '../mail/kept'
import { money, noteOverLimit } from '../payments/settleTournament'
import { isCancelled } from '../../../domain/events/cancelled'
import { expireCheckoutSession, retrieveCheckoutSession } from '../stripe'

/** ok: settled, already settled, or held for review. retry: the answer to Stripe that asks for the delivery again. */
export type HouseholdSettleOutcome = 'ok' | 'retry'

/** What the payer reads while an order is held. */
export const REVIEW_WORDS = 'Your payment is being checked by LCA. Nothing has been confirmed yet, and you do not need to pay again.'

/** What the payer reads when an admin released the order: the payment is refunded by hand in Stripe. */
export const RELEASED_WORDS = 'LCA released this order, so nothing is confirmed. Your payment will be refunded.'

/** The words an order's status carries to the payer, or null for none. */
export function orderMessage(status: string): string | null {
  return status === 'review' ? REVIEW_WORDS : status === 'released' ? RELEASED_WORDS : null
}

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

/** Statuses an order moves to review from. */
type HoldFrom = 'pending' | 'paid' | 'cancelled' | 'expired'

/**
 * Puts an order in review with its reason, once, and tells the log. An order already in review keeps the reason it
 * has: a new one is added after it, never written over it. The Stripe event that brought the payment is recorded
 * with the hold, and only when the order is in review, so a replayed delivery is not skipped for a payment that went
 * nowhere.
 */
async function holdForReview(
  db: D1Database,
  order: OrderRow,
  reason: string,
  paymentIntent: string | null,
  refunds: Array<{ memberId: string | null; registrationId: string; label: string; cents: number }>,
  from: readonly HoldFrom[] = ['pending'],
  eventId: string | null = null,
): Promise<void> {
  const statuses = from.map((f) => `'${f}'`).join(', ')
  const statements: D1PreparedStatement[] = [
    db.prepare(
      `UPDATE registration_orders
          SET review_reason = CASE
                WHEN status = 'review' AND review_reason IS NOT NULL AND review_reason != '' AND instr(review_reason, ?2) > 0 THEN review_reason
                WHEN status = 'review' AND review_reason IS NOT NULL AND review_reason != '' THEN review_reason || ' ' || ?2
                ELSE ?2 END,
              status = 'review',
              stripe_payment_intent = COALESCE(?3, stripe_payment_intent)
        WHERE id = ?1 AND status IN (${statuses})`,
    ).bind(order.id, reason, paymentIntent),
    ...refunds.map((r) => db.prepare(
      `INSERT INTO registration_order_lines (order_id, kind, member_id, registration_id, payment_id, label, amount_cents)
       SELECT ?1, 'refund_needed', ?2, ?3, NULL, ?4, ?5
        WHERE EXISTS (SELECT 1 FROM registration_orders WHERE id = ?1 AND status = 'review')
          AND NOT EXISTS (SELECT 1 FROM registration_order_lines WHERE order_id = ?1 AND kind = 'refund_needed' AND registration_id = ?3)`,
    ).bind(order.id, r.memberId, r.registrationId, r.label, r.cents)),
  ]
  if (eventId) {
    statements.push(db.prepare(
      `INSERT OR IGNORE INTO stripe_events (id, type) SELECT ?2, 'checkout.session.completed' WHERE EXISTS (SELECT 1 FROM registration_orders WHERE id = ?1 AND status = 'review')`,
    ).bind(order.id, eventId))
  }
  const [claim] = await db.batch(statements)
  if (!claim || claim.meta.changes === 0) return
  console.error(`household order ${order.id} held for review: ${reason}`)
  await logOrderAction(db, order, { from: order.status, to: 'review', reason })
}

/** An entry in the activity log for what happened to an order, written by the payer's own row (or the admin's). */
export async function logOrderAction(
  db: D1Database,
  order: OrderRow,
  detail: Record<string, unknown>,
  actor?: MemberRow,
): Promise<void> {
  const who = actor ?? (await db.prepare('SELECT * FROM members WHERE id = ?').bind(order.payer_member_id).first<MemberRow>())
  if (!who) return
  await recordAdminAction(db, who, {
    action: 'payment_change',
    targetMemberId: order.payer_member_id.startsWith('removed-') ? null : order.payer_member_id,
    targetLabel: `Household order ${order.id}`,
    detail: { order: order.id, ...detail },
  })
}

/**
 * Activates the order's memberships and covers the children it names. Each membership is claimed by its own payment
 * row, so running it again changes nothing that is done. Throws when an activation does.
 */
async function activateOrderMemberships(env: Env, siteUrl: string, order: OrderRow, lines: OrderLineRow[], paymentIntent: string | null): Promise<void> {
  const db = env.DB
  const membershipLines = lines.filter((l) => l.kind === 'membership' && l.payment_id && l.member_id)
  for (const m of membershipLines) {
    const activation = await activateMembershipPayment(db, { paymentId: m.payment_id as string, memberId: m.member_id as string, paymentIntent })
    if (activation === 'activated') await sendMembershipConfirmation(env, siteUrl, m.payment_id as string)
  }
  const covers = lines.some((l) => l.kind === 'family_covered' && l.member_id)
  // Whoever activated the Family membership first (a late retry, an admin), the sync that follows covers the children
  // the order named: they carry the guardian's mark since the claim.
  if (covers) await coverNamedChildren(db, order.payer_member_id)
}

/** Activates the memberships of a paid order that are still waiting; nothing when there are none. 'retry' when one could not be. */
async function finishPaidOrder(env: Env, siteUrl: string, order: OrderRow, paymentIntent: string | null): Promise<HouseholdSettleOutcome> {
  const db = env.DB
  const lines = await loadOrderLines(db, order.id)
  const membershipPayments = lines.filter((l) => l.kind === 'membership' && l.payment_id && l.member_id).map((l) => l.payment_id as string)
  if (membershipPayments.length === 0) return 'ok'
  const waiting = await db.prepare(`SELECT 1 AS waiting FROM payments WHERE id IN (SELECT value FROM json_each(?)) AND status = 'pending' LIMIT 1`)
    .bind(JSON.stringify(membershipPayments)).first()
  if (!waiting) return 'ok'
  try {
    await activateOrderMemberships(env, siteUrl, order, lines, paymentIntent)
    return 'ok'
  } catch (err) {
    console.error('household order membership activation failed:', err)
    return 'retry'
  }
}

/**
 * Settles the order (settleOrder). When that records money for an order whose event is cancelled, the order paid or
 * held for review, the organizers are told to refund it.
 */
export async function settleHouseholdOrder(env: Env, siteUrl: string, params: Parameters<typeof settleOrder>[2]): Promise<HouseholdSettleOutcome> {
  const before = await loadOrder(env.DB, params.orderId)
  const outcome = await settleOrder(env, siteUrl, params)
  if (outcome !== 'ok' || !before || before.status === 'paid' || before.status === 'review') return outcome
  const after = await loadOrder(env.DB, params.orderId)
  if (!after || (after.status !== 'paid' && after.status !== 'review') || after.total_cents <= 0 || !env.CONTACT_EMAIL) return outcome
  const event = await env.DB.prepare('SELECT * FROM tournaments WHERE id = ?').bind(after.tournament_id).first<{ name: string; cancelled_at?: unknown }>()
  if (!event || !isCancelled(event.cancelled_at)) return outcome
  const amount = money(after.total_cents)
  const lines = [
    `A household order payment of ${amount} came in for ${event.name} after the event was cancelled.`,
    'Refund the entry fees in the Stripe dashboard. A membership bought with the order is not part of the cancellation.',
  ]
  await sendKept(env, 'refund_note', {
    to: env.CONTACT_EMAIL,
    subject: `Paid for a cancelled event: ${event.name}, ${amount}`,
    html: lines.map((l) => `<p>${escapeHtml(l)}</p>`).join(''),
    text: lines.join(' '),
  })
  return outcome
}

/**
 * Settles the order once. `chargedCents` is what Stripe says it charged; null, which is an answer that did not say,
 * holds the order for review, as does a charge that is not the order's total. `eventId` is the Stripe event, looked
 * up first and recorded with the claim. With `force`, an admin who confirmed the payment in Stripe settles an order
 * held in review: the amount is not checked again, everything else still is.
 */
async function settleOrder(
  env: Env,
  siteUrl: string,
  params: { orderId: string; paymentIntent: string | null; chargedCents: number | null; eventId?: string | null; force?: boolean },
): Promise<HouseholdSettleOutcome> {
  const db = env.DB
  const order = await loadOrder(db, params.orderId)
  if (!order) return 'ok'
  // Paid, with a membership on it still waiting: an earlier run was cut off after the claim. It is finished here, before the
  // event is looked up, because that run recorded the event with the claim.
  if (order.status === 'paid') return finishPaidOrder(env, siteUrl, order, params.paymentIntent)
  if (params.eventId) {
    const seen = await db.prepare('SELECT 1 AS seen FROM stripe_events WHERE id = ?').bind(params.eventId).first()
    if (seen) return 'ok'
  }
  // Money for an order that was cancelled or let lapse is never dropped: its entries are gone, so it goes to review.
  if (order.status === 'cancelled' || order.status === 'expired') {
    await holdForReview(
      db, order,
      `A payment arrived after the order was ${order.status}. Its entries were released: refund it in Stripe, or enter the players again.`,
      params.paymentIntent, [], [order.status], params.eventId ?? null,
    )
    return 'ok'
  }
  const reviewing = order.status === 'review'
  if (order.status !== 'pending' && !(params.force && reviewing)) return 'ok'

  const lines = await loadOrderLines(db, order.id)
  const entryLines = lines.filter((l) => l.kind === 'entry')
  const entryIds = entryLines.map((l) => l.registration_id).filter((id): id is string => !!id)
  const paymentIds = entryLines.map((l) => l.payment_id).filter((id): id is string => !!id)

  // ── What the payment is checked against ─────────────────────────────────
  const problems: string[] = []
  const refunds: Array<{ memberId: string | null; registrationId: string; label: string; cents: number }> = []
  if (!params.force) {
    if (params.chargedCents === null) problems.push('Stripe did not say what was charged.')
    else if (params.chargedCents !== order.total_cents) problems.push(`Charged ${params.chargedCents} cents; the order is ${order.total_cents} cents.`)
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
  // An order held after its entries were paid (a membership that would not activate) is only finished, not paid again.
  const finishing = reviewing && states.size > 0 && [...states.values()].every((s) => s.payment_status === 'paid')
  if (!finishing && [...states.values()].some((s) => s.payment_status !== 'pending')) problems.push('An entry was already paid another way.')
  for (const l of entryLines) {
    const s = l.registration_id ? states.get(l.registration_id) : undefined
    if (s?.withdrawn_at) {
      problems.push('An entry was withdrawn before the payment arrived.')
      refunds.push({ memberId: l.member_id, registrationId: s.id, label: `Refund needed: ${l.label}`, cents: l.amount_cents })
    }
  }
  // Each entry is still due what its line of the order says. A fee that moved after the order was made (a section
  // change) is not what the order's total paid for, so the order is checked by a person.
  if (!finishing && paymentIds.length > 0) {
    const { results: dueRows } = await db.prepare(`SELECT id, amount FROM payments WHERE id IN (SELECT value FROM json_each(?))`)
      .bind(JSON.stringify(paymentIds)).all<{ id: string; amount: number }>()
    const due = new Map((dueRows ?? []).map((r) => [r.id, Math.round(r.amount * 100)]))
    if (entryLines.some((l) => l.payment_id && due.has(l.payment_id) && due.get(l.payment_id) !== l.amount_cents)) {
      problems.push("An entry's fee changed after the order was made.")
    }
  }
  const membershipLines = lines.filter((l) => l.kind === 'membership' && l.payment_id && l.member_id)
  if (membershipLines.length > 0) {
    const { results: held } = await db.prepare(`SELECT id FROM members WHERE id IN (SELECT value FROM json_each(?))`)
      .bind(JSON.stringify(membershipLines.map((l) => l.member_id))).all<{ id: string }>()
    if ((held ?? []).length < new Set(membershipLines.map((l) => l.member_id)).size) problems.push('A player to be given a membership was removed from the site.')
  }
  const heldCovered = lines.filter((l) => l.kind === 'family_covered' && !l.payment_id && l.member_id)
  if (heldCovered.length > 0 && !(payer?.membership_type === 'family' && payer.membership_status === 'active')) {
    problems.push('The payer no longer holds an active Family membership.')
  }
  if (problems.length > 0) {
    await holdForReview(db, order, [...new Set(problems)].join(' '), params.paymentIntent, refunds, reviewing ? ['review' as HoldFrom] : ['pending'], params.eventId ?? null)
    return 'ok'
  }

  // ── The claim: the order, its entries, their payment rows and the Family places, together ──
  const fromStatuses = params.force ? `('pending', 'review')` : `('pending')`
  const unchanged = finishing
    ? '1 = 1'
    : `NOT EXISTS (SELECT 1 FROM registrations WHERE id IN (SELECT value FROM json_each(?3)) AND (payment_status != 'pending' OR withdrawn_at IS NOT NULL))`
  // A place a held Family membership has left is taken inside the claim: a second order for the same last place
  // finds it marked, and misses.
  const familyPurchase = lines.some((l) => l.kind === 'family_covered' && l.payment_id)
  const heldIds = heldCovered.map((l) => l.member_id as string)
  const room = heldIds.length > 0
    ? `AND (SELECT COUNT(*) FROM members WHERE guardian_id = ?4 AND (family_covered_by = ?4 OR (membership_type = 'family' AND membership_status = 'active')) AND id NOT IN (SELECT value FROM json_each(?5))) + ?6 <= 3`
    : 'AND ?4 IS NOT NULL AND ?5 IS NOT NULL AND ?6 IS NOT NULL'
  const stillPaidByOrder = `EXISTS (SELECT 1 FROM registration_orders WHERE id = ?1 AND status = 'paid' AND (stripe_payment_intent IS ?2 OR ?2 IS NULL))`
  const namedIds = lines.filter((l) => l.kind === 'family_covered' && l.member_id && (familyPurchase ? l.payment_id : !l.payment_id)).map((l) => l.member_id as string)
  const statements: D1PreparedStatement[] = [
    db.prepare(
      `UPDATE registration_orders
          SET status = 'paid', stripe_payment_intent = COALESCE(?2, stripe_payment_intent), completed_at = datetime('now'), review_reason = NULL
        WHERE id = ?1 AND status IN ${fromStatuses} AND ${unchanged} ${room}`,
    ).bind(order.id, params.paymentIntent, JSON.stringify(entryIds), order.payer_member_id, JSON.stringify(heldIds), heldIds.length),
    db.prepare(
      `UPDATE registrations SET payment_status = 'paid'
        WHERE id IN (SELECT value FROM json_each(?3)) AND ${stillPaidByOrder} AND ?4 IS NOT NULL AND ?5 IS NOT NULL AND ?6 IS NOT NULL`,
    ).bind(order.id, params.paymentIntent, JSON.stringify(entryIds), order.payer_member_id, JSON.stringify(heldIds), heldIds.length),
    db.prepare(
      `UPDATE payments SET status = 'completed', stripe_payment_intent = COALESCE(?2, stripe_payment_intent)
        WHERE id IN (SELECT value FROM json_each(?3)) AND status != 'completed' AND ${stillPaidByOrder} AND ?4 IS NOT NULL AND ?5 IS NOT NULL AND ?6 IS NOT NULL`,
    ).bind(order.id, params.paymentIntent, JSON.stringify(paymentIds), order.payer_member_id, JSON.stringify(heldIds), heldIds.length),
    ...(familyPurchase
      ? [db.prepare(
          `UPDATE members SET family_covered_by = NULL WHERE guardian_id = ?4 AND family_covered_by = ?4 AND ${stillPaidByOrder} AND ?3 IS NOT NULL AND ?5 IS NOT NULL AND ?6 IS NOT NULL`,
        ).bind(order.id, params.paymentIntent, JSON.stringify(entryIds), order.payer_member_id, JSON.stringify(heldIds), heldIds.length)]
      : []),
    ...(namedIds.length > 0
      ? [db.prepare(
          `UPDATE members SET family_covered_by = ?4 WHERE id IN (SELECT value FROM json_each(?5)) AND guardian_id = ?4 AND ${stillPaidByOrder} AND ?3 IS NOT NULL AND ?6 IS NOT NULL`,
        ).bind(order.id, params.paymentIntent, JSON.stringify(entryIds), order.payer_member_id, JSON.stringify(namedIds.slice(0, 3)), 0)]
      : []),
  ]
  if (params.eventId) {
    statements.push(db.prepare(`INSERT OR IGNORE INTO stripe_events (id, type) SELECT ?2, 'checkout.session.completed' WHERE EXISTS (SELECT 1 FROM registration_orders WHERE id = ?1 AND status = 'paid')`).bind(order.id, params.eventId))
  }
  let claim
  try {
    ;[claim] = await db.batch(statements)
  } catch (err) {
    console.error('household order settle failed:', err)
    return 'retry'
  }
  if (!claim || claim.meta.changes === 0) {
    // An entry changed between the checks and the claim, a Family place was taken, or another delivery claimed the
    // order: look again. Nothing was activated, so nothing needs undoing.
    const now = await loadOrder(db, order.id)
    if (now && (now.status === 'pending' || now.status === 'review' || now.status === 'cancelled' || now.status === 'expired')) {
      const reason = now.status === 'cancelled' || now.status === 'expired'
        ? `A payment arrived after the order was ${now.status}. Its entries were released: refund it in Stripe, or enter the players again.`
        : 'An entry or a Family place changed while the payment was being recorded.'
      await holdForReview(db, now, reason, params.paymentIntent, [], [now.status as HoldFrom], params.eventId ?? null)
    }
    return 'ok'
  }

  // ── After the claim: the memberships, safe to repeat ────────────────────
  const claimed = await loadOrder(db, order.id)
  try {
    await activateOrderMemberships(env, siteUrl, claimed ?? order, lines, params.paymentIntent)
  } catch (err) {
    console.error('household order membership activation failed:', err)
    await holdForReview(db, claimed ?? order, `Activating a membership failed: ${err instanceof Error ? err.message : String(err)}. The entries are paid; settle the order again to finish.`, params.paymentIntent, [], ['paid'])
    // Held in review, the order sends nothing: the payer was told the payment is being checked. The confirmations go
    // out when an admin settles it again and the memberships are in.
    return 'ok'
  }
  await sendRegistrationConfirmations(env, siteUrl, entryIds)
  await noteOverLimit(env, entryIds)
  return 'ok'
}

/** SQL, true for the registrations row aliased `r` when the director has checked the player in or given them a game. */
const ENTRY_IN_PLAY = `(r.checked_in_at IS NOT NULL OR EXISTS (
  SELECT 1 FROM tournament_games g WHERE g.tournament_id = r.tournament_id AND (g.white_member_id = r.member_id OR g.black_member_id = r.member_id)))`

/**
 * Gives an order back: 'expired' when Stripe closed its checkout, 'cancelled' when the payer did (after Stripe closed
 * the page), 'released' when an admin did. The entries still unpaid are removed (their seats are free again), their
 * payment rows and the membership payment rows are marked failed. An unpaid entry that is checked in or has a game
 * (ENTRY_IN_PLAY) stays on the entry list with its payment row as it was, no longer held by the order. Only a pending
 * order moves, or, for an admin's release, one in review (which then also records that a refund is owed). Safe to run
 * again.
 */
export async function releaseHouseholdOrder(
  db: D1Database,
  orderId: string,
  status: 'expired' | 'cancelled' | 'released',
  admin?: MemberRow,
): Promise<boolean> {
  const order = await loadOrder(db, orderId)
  if (!order) return false
  const allowed = status === 'released' ? ['pending', 'review'] : ['pending']
  if (!allowed.includes(order.status)) return false
  const lines = await loadOrderLines(db, orderId)
  const entryIds = lines.filter((l) => l.kind === 'entry' && l.registration_id).map((l) => l.registration_id as string)
  const paymentIds = lines.filter((l) => l.payment_id && (l.kind === 'entry' || l.kind === 'membership')).map((l) => l.payment_id as string)
  // An admin's release gives the payment back by hand in Stripe, so it must not leave a paid entry or an active
  // membership behind: it is refused while any is paid (settle the order to finish it instead).
  if (status === 'released' && (await orderHasPaidRows(db, entryIds, paymentIds))) return false
  const wasReview = order.status === 'review'
  const released = `EXISTS (SELECT 1 FROM registration_orders WHERE id = ?1 AND status = ?2)`
  const statements: D1PreparedStatement[] = [
    db.prepare(
      `UPDATE registration_orders SET status = ?2, completed_at = datetime('now'),
              review_reason = CASE WHEN ?2 = 'released' THEN 'Released by an admin. The payment of ' || total_cents || ' cents is to be refunded in Stripe.' ELSE review_reason END
        WHERE id = ?1 AND status IN (${allowed.map((a) => `'${a}'`).join(', ')})
          AND (?2 != 'released' OR NOT EXISTS (
                SELECT 1 FROM registrations WHERE id IN (SELECT value FROM json_each(?3)) AND payment_status = 'paid'
                UNION ALL SELECT 1 FROM payments WHERE id IN (SELECT value FROM json_each(?4)) AND status = 'completed'))`,
    ).bind(orderId, status, JSON.stringify(entryIds), JSON.stringify(paymentIds)),
    db.prepare(
      `UPDATE payments SET status = 'failed' WHERE id IN (SELECT value FROM json_each(?3)) AND status = 'pending' AND ${released}
          AND NOT (type = 'tournament' AND EXISTS (SELECT 1 FROM registrations r WHERE r.id = payments.reference_id AND ${ENTRY_IN_PLAY}))`,
    ).bind(orderId, status, JSON.stringify(paymentIds)),
    // A row still waiting after that is a kept entry's. The order's closed page is taken off it, so it is paid from
    // here on as an entry of its own; checkout_at stays, so it takes no place until it is paid (seats.ts).
    db.prepare(
      `UPDATE payments SET stripe_session_id = NULL
        WHERE id IN (SELECT value FROM json_each(?3)) AND status = 'pending' AND type = 'tournament' AND ${released}`,
    ).bind(orderId, status, JSON.stringify(paymentIds)),
    db.prepare(
      `DELETE FROM registrations AS r WHERE r.id IN (SELECT value FROM json_each(?3)) AND r.payment_status = 'pending' AND ${released}
          AND NOT ${ENTRY_IN_PLAY}`,
    ).bind(orderId, status, JSON.stringify(entryIds)),
  ]
  if (status === 'released') {
    statements.push(db.prepare(
      `INSERT INTO registration_order_lines (order_id, kind, member_id, registration_id, payment_id, label, amount_cents)
       SELECT ?1, 'refund_needed', NULL, NULL, NULL, 'Refund needed in Stripe: the whole payment', total_cents FROM registration_orders
        WHERE id = ?1 AND status = ?2
          AND NOT EXISTS (SELECT 1 FROM registration_order_lines WHERE order_id = ?1 AND kind = 'refund_needed' AND registration_id IS NULL)`,
    ).bind(orderId, status))
  }
  const [claim] = await db.batch(statements)
  const moved = !!claim && claim.meta.changes > 0
  if (moved && status === 'released' && admin) {
    await logOrderAction(db, order, { from: wasReview ? 'review' : 'pending', to: 'released', refund: 'needed in Stripe' }, admin)
  }
  return moved
}

/** Whether any of the order's entries is paid or any of its entry or membership payments is completed. */
export async function orderHasPaidRows(db: D1Database, entryIds: readonly string[], paymentIds: readonly string[]): Promise<boolean> {
  const row = await db.prepare(
    `SELECT 1 AS paid WHERE EXISTS (SELECT 1 FROM registrations WHERE id IN (SELECT value FROM json_each(?1)) AND payment_status = 'paid')
        OR EXISTS (SELECT 1 FROM payments WHERE id IN (SELECT value FROM json_each(?2)) AND status = 'completed')`,
  ).bind(JSON.stringify(entryIds), JSON.stringify(paymentIds)).first()
  return !!row
}

/** What a buyer reads when an earlier order for the same membership turned out to be paid. */
export const EARLIER_ORDER_PAID = 'A payment for an earlier order with this membership has just come through, so nothing more was charged. Reload the page to see it.'

/**
 * One open payment page for a person's membership at a time. Before a membership is sold to `memberId`, every order
 * still waiting for payment that also sells that person one (their own line, or a place under a Family membership
 * the order buys) has its payment page closed and is given back, as when the page lapses. An order whose page turns
 * out to be paid is settled instead, and the answer is 'paid': the caller then sells nothing. A page Stripe cannot
 * be asked about is left as it is. Never throws.
 */
export async function closeOpenOrdersSelling(env: Env, siteUrl: string, memberId: string): Promise<'paid' | 'clear'> {
  let paid = false
  try {
    const { results } = await env.DB.prepare(
      `SELECT DISTINCT o.id, o.stripe_session_id AS session FROM registration_orders o
         JOIN registration_order_lines l ON l.order_id = o.id
        WHERE o.status = 'pending' AND o.stripe_session_id IS NOT NULL
          AND l.member_id = ? AND l.payment_id IS NOT NULL AND l.kind IN ('membership', 'family_covered')
        ORDER BY o.created_at DESC LIMIT 5`,
    ).bind(memberId).all<{ id: string; session: string }>()
    for (const order of results ?? []) {
      const settleIfPaid = async (): Promise<boolean | null> => {
        const session = await retrieveCheckoutSession(env.STRIPE_SECRET_KEY, order.session).catch(() => null)
        if (!session) return null
        if (session.payment_status !== 'paid') return false
        await settleHouseholdOrder(env, siteUrl, { orderId: order.id, paymentIntent: session.payment_intent, chargedCents: session.amount_total })
        return true
      }
      const before = await settleIfPaid()
      if (before) paid = true
      if (before !== false) continue
      const closed = await expireCheckoutSession(env.STRIPE_SECRET_KEY, order.session)
      if (closed === 'failed') continue
      // Not open any more: it was paid or it lapsed. Look once more before the order is given back.
      if (closed === 'closed') {
        const after = await settleIfPaid()
        if (after) paid = true
        if (after !== false) continue
      }
      await releaseHouseholdOrder(env.DB, order.id, 'expired')
    }
  } catch (err) {
    console.warn('open orders for a membership could not be closed:', err instanceof Error ? err.message : String(err))
  }
  return paid ? 'paid' : 'clear'
}
