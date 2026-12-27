// functions/utils/payments/closeCheckouts.ts
//
// Closing payment pages before a fee changes, and knowing that they closed.
//
// staleCheckouts.ts closes a page after a write and only logs a failure,
// which is right when the write must not wait. Here the order is the other
// way round: a player's own section move may change a fee that is on a
// family payment page still open (functions/api/registrations/[id].ts), and
// that is safe only once nobody can pay the page at the old price. So each
// page is closed first, Stripe's answer is read, and the fee changes only if
// every page is known to be closed with nothing paid on it:
//
// - Stripe closed it now: closed.
// - Stripe says it is no longer open: it lapsed or it was paid, and the two
//   are told apart by reading the session. Lapsed is closed. Paid means the
//   money has moved, so nothing here may change what the entry owes.
// - Anything else (Stripe did not answer, the session could not be read, or
//   it reads as still open): not known, and the fee stays as it is.
//
// It asks Stripe and reads its answers; it writes nothing.

import { expireCheckoutSession, retrieveCheckoutSession } from '../stripe'

/** What closing a set of payment pages came to. */
export type CloseOutcome = 'closed' | 'paid' | 'unknown'

/**
 * Closes each session and says what is now known of them all together: 'paid' as soon as one was paid, 'unknown' if
 * any could not be shown closed, 'closed' when every one is closed with nothing paid. Every session is asked, so a
 * page that can be closed is closed even when another could not be. Never throws.
 */
export async function closeCheckoutsNow(secretKey: string, sessionIds: readonly string[]): Promise<CloseOutcome> {
  let unknown = false
  for (const id of sessionIds) {
    const asked = await expireCheckoutSession(secretKey, id)
    if (asked === 'expired') continue
    if (asked === 'failed') {
      unknown = true
      continue
    }
    // No longer open: lapsed, or paid.
    const session = await retrieveCheckoutSession(secretKey, id).catch(() => null)
    if (!session) {
      unknown = true
      continue
    }
    if (session.payment_status === 'paid' || session.status === 'complete') return 'paid'
    if (session.status !== 'expired') unknown = true
  }
  return unknown ? 'unknown' : 'closed'
}
