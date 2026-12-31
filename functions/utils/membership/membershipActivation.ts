// functions/utils/membership/membershipActivation.ts
//
// Turning a paid membership into an active one, in one place.
//
// This used to live only in the Stripe webhook, which made webhook delivery
// the single point of failure for every membership sold: if it did not
// arrive, the payment stayed 'pending' and the member stayed 'pending'
// forever, with nothing in the product able to notice or recover. The
// success page asked D1 whether the webhook had landed and, when it had not,
// simply said so.
//
// Both the webhook and the success page now call this, so a membership
// activates on whichever arrives first.

import { scanDay } from '../../../domain/scanner/scanDay'
import { isMissingTableOrColumn } from '../clubs/migrationLag'
import { syncFamilyCoverage } from '../family'
import { boughtRow } from './membershipTerms'
import { renewedFrom } from './renewal'

/**
 * A year on from whichever is later: today, or the membership already held.
 *
 * Renewing used to always set expiry to twelve months from the day the payment
 * cleared, so anyone who renewed before lapsing paid a full year and forfeited
 * whatever they had left. Extending from the existing expiry is what "renew"
 * means everywhere else.
 *
 * Today is Louisiana's day, not UTC's, which is already tomorrow from the early evening.
 *
 * Falls back to today when there is no current expiry, or when the stored one
 * is in the past — a lapsed member starts their year now, not from the date
 * they let it slide.
 */
export function renewalExpiry(
  currentExpiry: string | null | undefined,
  today: Date = new Date(),
): string {
  return renewedFrom(currentExpiry, scanDay(today))
}

/**
 * renewalExpiry written for the UPDATE itself, so it adds the year to the expiry the row holds at that moment: two
 * payments for one member recorded together each add theirs. A test holds the two equal.
 */
export const RENEWED_EXPIRY_SQL = "date(max(coalesce(date(membership_expiry), ?1), ?1), '+1 year')"

const KNOWN_TIERS = new Set(['adult', 'scholastic', 'family', 'senior'])

export type ActivationResult = 'activated' | 'already-completed' | 'no-member'

/**
 * Completes a membership payment and activates the member, once.
 *
 * Two callers can race: the webhook and the success page can arrive in
 * either order, or together. Reading the status and then writing it would let
 * both win, and both would extend the expiry, handing someone two years for
 * one payment. So the member update and the payment claim go in one batch,
 * which D1 runs as a transaction: the member row changes only while the
 * payment is still unclaimed, and only the caller whose claim actually
 * changed a row reports 'activated'.
 *
 * The two writes used to be separate statements, payment first. A failure
 * between them left the payment 'completed' and the member 'pending', and
 * every retry then stopped at 'already-completed', so nothing ever repaired
 * it. In one transaction either both land or neither, and Stripe's retry or
 * the success page runs it again.
 */
export async function activateMembershipPayment(
  db: D1Database,
  params: { paymentId: string; memberId: string; paymentIntent?: string | null },
): Promise<ActivationResult> {
  const member = await db
    .prepare('SELECT 1 AS found FROM members WHERE id = ?')
    .bind(params.memberId)
    .first<{ found: number }>()

  if (!member) return 'no-member'

  // The tier bought is stored on the payment (reference_id). Recording it on
  // the member is what lets a family membership extend to the children.
  const payment = await db
    .prepare('SELECT reference_id, status FROM payments WHERE id = ?')
    .bind(params.paymentId)
    .first<{ reference_id: string | null; status: string }>()
  if (payment?.status === 'completed') return 'already-completed'
  const tier = payment?.reference_id && KNOWN_TIERS.has(payment.reference_id) ? payment.reference_id : null

  // What the payment adds is written down with it (membershipTerms.ts), so a refund can take exactly that back.
  const day = scanDay()
  const row = boughtRow(db, { memberId: params.memberId, paymentId: params.paymentId, tier, day, renewedSql: RENEWED_EXPIRY_SQL })
  const writes = [
    db
      .prepare(
        `UPDATE members
            SET membership_status = 'active', membership_expiry = ${RENEWED_EXPIRY_SQL},
                membership_type = COALESCE(?2, membership_type)
          WHERE id = ?3
            AND EXISTS (SELECT 1 FROM payments WHERE id = ?4 AND status != 'completed')`,
      )
      .bind(day, tier, params.memberId, params.paymentId),
    db
      .prepare(
        `UPDATE payments
            SET status = 'completed',
                stripe_payment_intent = COALESCE(?, stripe_payment_intent)
          WHERE id = ? AND status != 'completed'`,
      )
      .bind(params.paymentIntent ?? null, params.paymentId),
  ]
  let results: D1Result[]
  try {
    results = await db.batch([row, ...writes])
  } catch (err) {
    // A database migration 0116 has not reached yet: the membership is still turned on, with nothing written down.
    if (!isMissingTableOrColumn(err)) throw err
    results = await db.batch(writes)
  }
  const claim = results[results.length - 1]

  if (!claim || claim.meta.changes === 0) return 'already-completed'

  if (tier === 'family') await syncFamilyCoverage(db, params.memberId)

  return 'activated'
}
