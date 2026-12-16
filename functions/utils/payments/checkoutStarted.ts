// functions/utils/payments/checkoutStarted.ts
//
// payments.checkout_at (migration 0075): the time a checkout last began for a
// row. The member delete reads it to tell a checkout in progress from a
// pending row that was left (functions/api/admin/members/[id].ts), since
// "Pay now" reuses an older row and at most fills in a missing
// stripe_session_id, so neither created_at nor the session id says when the
// payer was last sent to pay.
//
// Each writer that sends a payer to a checkout marks its rows here, in a
// statement of its own after the row is written. The site's pages can be
// deployed before migrate-db.yml applies 0075, so a database without the
// column must not stop a payment: the mark is skipped with one log line, and
// the delete reads created_at for a row with none.

import { isMissingTableOrColumn } from '../clubs/migrationLag'

/** The one log line for a mark a database before 0075 has no column for; it names no payment and no member. */
export const CHECKOUT_UNMARKED_LOG = 'checkout started: payments.checkout_at could not be written; the row keeps its created_at'

/** The one log line, a plain code, for a mark that failed for any other reason; it names no payment and no member. */
export const CHECKOUT_MARK_FAILED_LOG = 'checkout_mark_failed'

/** Mark the given payment rows as sent to a checkout now. Never throws: a payment is never stopped for its mark. */
export async function markCheckoutStarted(db: D1Database, paymentIds: readonly string[]): Promise<void> {
  if (paymentIds.length === 0) return
  try {
    await db
      .prepare("UPDATE payments SET checkout_at = datetime('now') WHERE id IN (SELECT value FROM json_each(?))")
      .bind(JSON.stringify(paymentIds))
      .run()
  } catch (err) {
    if (isMissingTableOrColumn(err)) console.warn(CHECKOUT_UNMARKED_LOG)
    else console.error(CHECKOUT_MARK_FAILED_LOG)
  }
}
