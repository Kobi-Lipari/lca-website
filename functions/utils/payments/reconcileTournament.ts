// functions/utils/payments/reconcileTournament.ts
//
// Asking Stripe about tournament checkouts the site still shows as unpaid.
//
// Single and family entries are recorded as paid by the webhook
// (functions/api/stripe/webhook.ts). When a delivery never arrives (the
// webhook secret was rotated or mistyped, or Stripe turned the endpoint off
// after repeated failures), the player has been charged and the entry still
// reads "payment pending". Memberships and household orders already ask Stripe
// directly when the payer comes back; this gives entries the same second path.
//
// A household order's entry rows carry its checkout too: such a checkout settles its order, as the webhook would.
//
// Which checkouts: the session on each tournament payment row that is still
// pending and carries a session id. For each one, Stripe is asked how the
// checkout stands (retrieveCheckoutSession). One that Stripe says is paid is
// settled by the same functions the webhook calls (settleTournament.ts), with
// the checkout's own metadata and amount, so a checkout is settled the same
// way whichever path saw it first. Those functions are idempotent: a payment
// intent already on a payment row is never recorded again, and a row that
// moved while it was read is left for the next look. So this can run beside
// the webhook, and run again, without settling anything twice.
//
// A checkout that is still open, finished but not yet paid (a bank debit on
// its way), lapsed, or that Stripe could not be asked about changes nothing.
//
// Pay now on an entry of a family checkout keeps the family checkout's session
// on the row (functions/api/registrations/[id]/pay.ts), so the checkout Pay now
// made is not on record and is not asked about here; the webhook remains its
// only path. Every other checkout a payer can be sent to is on its row.
//
// Memberships and donations bought on their own have the same gap when the
// payer never comes back to the site's own page: their checkouts are asked
// about as well (pendingOtherCheckouts), by the admin's press only, and a paid
// one is recorded as the webhook records it.
//
// Callers: the event page when the payer comes back from Stripe (only that
// person's own entries and their children's), and an LCA admin's "Check with
// Stripe now" (every pending row within a week, newest checkout first, capped).

import type { Env } from '../../types'
import { loadOrder, settleHouseholdOrder } from '../registration/householdOrders'
import { retrieveCheckoutSession } from '../stripe'
import { activateMembershipPayment } from '../membership/membershipActivation'
import { sendMembershipConfirmation } from '../membership/confirmationEmail'
import { settleFamilyCheckout, settleSingleCheckout } from './settleTournament'

/** What one look at the pending checkouts came to. */
export interface ReconcileReport {
  /** Checkouts Stripe was asked about. */
  checked: number
  /** Checkouts Stripe said were paid and that were recorded now (or had just been recorded by the webhook). */
  settled: number
  /** Checkouts that are still open, on their way, or lapsed: nothing to record. */
  unpaid: number
  /** Checkouts Stripe could not be asked about, or that moved while they were being recorded; the next look tries again. */
  failed: number
}

/** The most checkouts one look asks Stripe about, so one request stays well inside a function's outside calls. */
export const RECONCILE_LIMIT = 25

/** How far back a pending checkout is still asked about: Stripe closes a checkout after a day, and retries a webhook for three. */
export const RECONCILE_WINDOW_DAYS = 7

interface PendingCheckout {
  session_id: string
}

/**
 * The sessions on pending tournament payment rows, newest checkout first, within the window. With registrationIds,
 * only those entries' rows. With olderThanMinutes, only checkouts begun at least that long ago, so a look that runs
 * beside a payer who is still on Stripe's page does not ask about it.
 */
export async function pendingTournamentCheckouts(
  db: D1Database,
  opts: { registrationIds?: readonly string[]; olderThanMinutes?: number; limit?: number } = {},
): Promise<string[]> {
  const where: string[] = [
    "p.type = 'tournament'",
    "p.status = 'pending'",
    'p.stripe_session_id IS NOT NULL',
    "p.reference_id NOT LIKE 'extra:%'",
    `COALESCE(p.checkout_at, p.created_at) > datetime('now', '-${RECONCILE_WINDOW_DAYS} days')`,
  ]
  const binds: unknown[] = []
  if (opts.registrationIds) {
    if (opts.registrationIds.length === 0) return []
    where.push('p.reference_id IN (SELECT value FROM json_each(?))')
    binds.push(JSON.stringify(opts.registrationIds))
  }
  if (opts.olderThanMinutes && opts.olderThanMinutes > 0) {
    where.push(`COALESCE(p.checkout_at, p.created_at) <= datetime('now', ?)`)
    binds.push(`-${Math.floor(opts.olderThanMinutes)} minutes`)
  }
  const limit = Math.max(1, Math.min(opts.limit ?? RECONCILE_LIMIT, RECONCILE_LIMIT))
  const { results } = await db.prepare(
    `SELECT p.stripe_session_id AS session_id, MAX(COALESCE(p.checkout_at, p.created_at)) AS started
       FROM payments p
      WHERE ${where.join(' AND ')}
      GROUP BY p.stripe_session_id
      ORDER BY started DESC, p.stripe_session_id
      LIMIT ${limit}`,
  ).bind(...binds).all<PendingCheckout>()
  return (results ?? []).map((r) => r.session_id)
}

/** The fewest membership and donation checkouts one press asks about, however many entry checkouts are waiting. */
export const RECONCILE_OTHER_MIN = 5

/**
 * The sessions on pending membership and donation payment rows, newest checkout first, within the window. A session
 * that is also a household order's is left to the order's own entry rows.
 */
export async function pendingOtherCheckouts(db: D1Database, limit: number): Promise<string[]> {
  const capped = Math.max(0, Math.min(Math.floor(limit), RECONCILE_LIMIT))
  if (capped === 0) return []
  const { results } = await db.prepare(
    `SELECT p.stripe_session_id AS session_id, MAX(COALESCE(p.checkout_at, p.created_at)) AS started
       FROM payments p
      WHERE p.type IN ('membership', 'donation') AND p.status = 'pending' AND p.stripe_session_id IS NOT NULL
        AND COALESCE(p.checkout_at, p.created_at) > datetime('now', '-${RECONCILE_WINDOW_DAYS} days')
        AND NOT EXISTS (SELECT 1 FROM payments t WHERE t.stripe_session_id = p.stripe_session_id AND t.type = 'tournament')
      GROUP BY p.stripe_session_id
      ORDER BY started DESC, p.stripe_session_id
      LIMIT ${capped}`,
  ).all<PendingCheckout>()
  return (results ?? []).map((r) => r.session_id)
}

/**
 * The checkouts one admin press asks about: entries first, with room always kept for a few memberships and
 * donations, and never more than RECONCILE_LIMIT together.
 */
export async function pendingCheckoutsForAdmin(db: D1Database): Promise<string[]> {
  const entries = await pendingTournamentCheckouts(db)
  const others = await pendingOtherCheckouts(db, Math.max(RECONCILE_OTHER_MIN, RECONCILE_LIMIT - entries.length))
  return [...entries.slice(0, RECONCILE_LIMIT - others.length), ...others]
}

/**
 * Asks Stripe about each given checkout and settles the ones it says are paid. Never throws for one checkout: a
 * failure is counted and the rest are still asked about.
 */
export async function reconcileTournamentCheckouts(
  env: Env,
  siteUrl: string,
  sessionIds: readonly string[],
): Promise<ReconcileReport> {
  const report: ReconcileReport = { checked: 0, settled: 0, unpaid: 0, failed: 0 }
  for (const sessionId of sessionIds) {
    report.checked++
    try {
      const session = await retrieveCheckoutSession(env.STRIPE_SECRET_KEY, sessionId)
      if (!session) {
        report.failed++
        continue
      }
      if (session.payment_status !== 'paid') {
        report.unpaid++
        continue
      }
      const type = session.metadata.type
      let outcome: 'ok' | 'retry'
      if (type === 'tournament' && session.metadata.payment_id && session.metadata.registration_id) {
        outcome = await settleSingleCheckout(env, siteUrl, {
          paymentId: session.metadata.payment_id,
          registrationId: session.metadata.registration_id,
          paymentIntent: session.payment_intent,
          chargedCents: session.amount_total,
        })
      } else if (type === 'tournament_batch') {
        outcome = await settleFamilyCheckout(env, siteUrl, {
          sessionId,
          paymentIntent: session.payment_intent,
          chargedCents: session.amount_total,
        })
      } else if (type === 'household_order' && session.metadata.order_id) {
        const orderId = session.metadata.order_id
        outcome = await settleHouseholdOrder(env, siteUrl, {
          orderId, paymentIntent: session.payment_intent, chargedCents: session.amount_total,
        })
        // An order that could not settle is held for review, on the admin's own queue: nothing was recorded as paid.
        if (outcome === 'ok' && (await loadOrder(env.DB, orderId))?.status !== 'paid') {
          report.failed++
          continue
        }
      } else if (type === 'membership' && session.metadata.payment_id && session.metadata.member_id) {
        // The claim is on the payment row itself, so a membership the webhook or the buyer's return recorded is left alone.
        const paymentId = session.metadata.payment_id
        const activation = await activateMembershipPayment(env.DB, { paymentId, memberId: session.metadata.member_id, paymentIntent: session.payment_intent })
        if (activation === 'activated') await sendMembershipConfirmation(env, siteUrl, paymentId)
        if (activation !== 'activated' && activation !== 'already-completed') {
          report.failed++
          continue
        }
        outcome = 'ok'
      } else if (type === 'donation' && session.metadata.payment_id) {
        // Only the row this checkout was made for, and only while it still waits.
        await env.DB.prepare(
          `UPDATE payments SET status = 'completed', stripe_payment_intent = ?
            WHERE id = ? AND type = 'donation' AND status = 'pending' AND stripe_session_id = ?`,
        ).bind(session.payment_intent, session.metadata.payment_id, sessionId).run()
        outcome = 'ok'
      } else {
        // A checkout of another kind is not one this can settle; the admin list shows the row.
        report.failed++
        continue
      }
      if (outcome === 'retry') report.failed++
      else report.settled++
    } catch (err) {
      console.warn(RECONCILE_FAILED_LOG, { sessionId, reason: err instanceof Error ? err.message : String(err) })
      report.failed++
    }
  }
  return report
}

/** The one log line for a checkout that could not be checked; it names the session and the reason, never a person. */
export const RECONCILE_FAILED_LOG = 'tournament checkout could not be checked with Stripe'
