// functions/utils/payments/staleCheckouts.ts
//
// Closing checkouts an entry no longer needs, so an old Stripe page cannot
// take a payment for an entry that was withdrawn, repriced, recorded as paid
// by a manager, or never written. Pay now closes the checkout it replaces
// (functions/api/registrations/[id]/pay.ts).
//
// Which checkouts: the session on an entry's unpaid payment row (status
// 'pending'). A completed row is left alone: its checkout was paid. A family
// checkout (functions/api/registrations/batch.ts) is one session shared by
// the rows of several entries, and Stripe can only close it whole, which
// would cancel the payment for every entry on it. So a shared session is
// closed only once no other entry on it still needs it: every other row on
// it is paid, or its entry is withdrawn or gone. Until then it stays open,
// and if it is paid the webhook records the payment for each row on it,
// and tells the organizers of any entry that was withdrawn by then
// (functions/api/stripe/webhook.ts), so the money can be refunded.
//
// The close itself runs after the caller's write, in context.waitUntil, so
// it never holds up or undoes the write, and a failure is only logged
// (expireCheckoutSession).

import type { Env } from '../../types'
import { expireCheckoutSession } from '../stripe'

/**
 * The Checkout Sessions on these entries' unpaid payment rows. Read before the
 * write that withdraws, reprices or settles the entries, since a reprice to a
 * free section completes the row; then pass them to unneededCheckoutSessions
 * after the write.
 */
export async function pendingCheckoutSessions(db: D1Database, registrationIds: readonly string[]): Promise<string[]> {
  if (registrationIds.length === 0) return []
  const { results } = await db.prepare(
    `SELECT DISTINCT stripe_session_id AS id FROM payments
      WHERE reference_id IN (SELECT value FROM json_each(?))
        AND type = 'tournament' AND status = 'pending' AND stripe_session_id IS NOT NULL
      ORDER BY id`,
  ).bind(JSON.stringify(registrationIds)).all<{ id: string }>()
  return (results ?? []).map((r) => r.id)
}

/**
 * The one read of an event's open checkouts that its delete makes before it
 * deletes the entries (functions/api/admin/tournaments/[id].ts): the sessions
 * on the unpaid payment rows of the event's entries. Exported so the delete's
 * pinned test (test/integration/tournament-delete-edges.test.ts) can tell
 * this read from the delete's own statements.
 */
export const EVENT_CHECKOUTS_SQL = `SELECT DISTINCT p.stripe_session_id AS id FROM payments p JOIN registrations r ON r.id = p.reference_id
  WHERE r.tournament_id = ? AND p.type = 'tournament' AND p.status = 'pending' AND p.stripe_session_id IS NOT NULL
  ORDER BY id`

/** The sessions on the unpaid payment rows of an event's entries; then pass them to unneededCheckoutSessions after the delete. */
export async function eventCheckoutSessions(db: D1Database, tournamentId: string): Promise<string[]> {
  const { results } = await db.prepare(EVENT_CHECKOUTS_SQL).bind(tournamentId).all<{ id: string }>()
  return (results ?? []).map((r) => r.id)
}

/**
 * Of these sessions, the ones no entry other than the given ones still needs:
 * no other row on the session is unpaid with its entry still entered. Read
 * after the write, so that two requests withdrawing the last two children of
 * a family at once each see the other's withdrawal, or the later one does.
 */
export async function unneededCheckoutSessions(
  db: D1Database,
  sessionIds: readonly string[],
  registrationIds: readonly string[],
): Promise<string[]> {
  if (sessionIds.length === 0) return []
  const { results } = await db.prepare(UNNEEDED_CHECKOUTS_SQL)
    .bind(JSON.stringify(sessionIds), JSON.stringify(registrationIds)).all<{ id: string }>()
  return (results ?? []).map((r) => r.id)
}

/** unneededCheckoutSessions' read; exported, as EVENT_CHECKOUTS_SQL is, for the event delete's pinned test. */
export const UNNEEDED_CHECKOUTS_SQL = `SELECT s.value AS id FROM json_each(?1) s
  WHERE NOT EXISTS (
    SELECT 1 FROM payments o JOIN registrations r ON r.id = o.reference_id
     WHERE o.stripe_session_id = s.value
       AND o.type = 'tournament' AND o.status = 'pending' AND r.withdrawn_at IS NULL
       AND o.reference_id NOT IN (SELECT value FROM json_each(?2)))
  ORDER BY id`

/**
 * Whether an entry was written by a family checkout
 * (functions/api/registrations/batch.ts), told by its id alone: that writer
 * names an entry reg-<event>-<stamp>-<n><4 hex>, with n from 0 to 8, so the
 * whole part after the stamp is exactly 5 characters. A single entry
 * (functions/api/registrations.ts) and a walk-in
 * (functions/api/admin/tournaments/[id]/walk-ins.ts) never end that way. A
 * family checkout of one paid entry shares its session id with no other
 * row, so this is how it is known.
 */
export function madeByFamilyCheckout(registrationId: string, tournamentId: string): boolean {
  const prefix = `reg-${tournamentId}-`
  return registrationId.startsWith(prefix)
    && /^[0-9a-z]+-[0-8][0-9a-f]{4}$/.test(registrationId.slice(prefix.length))
}

/** The part of a Pages context this needs: Stripe's key and a place for work that outlives the response. */
interface BackgroundContext {
  env: Pick<Env, 'STRIPE_SECRET_KEY'>
  waitUntil: (work: Promise<unknown>) => void
}

/** How many checkouts are closed at once: an event's delete can hold many, and Stripe limits how fast it is asked. */
const EXPIRE_BATCH = 5

/** The one log line for a close that could not even decide what to close; it names no session, entry or member. */
export const CHECKOUT_CLOSE_SKIPPED_LOG = 'stale checkouts could not be read, so none were closed'

/** Closes each session, a few at a time. Never throws (expireCheckoutSession does not). */
async function expireAll(secretKey: string, sessionIds: readonly string[]): Promise<void> {
  for (let i = 0; i < sessionIds.length; i += EXPIRE_BATCH) {
    await Promise.all(sessionIds.slice(i, i + EXPIRE_BATCH).map((id) => expireCheckoutSession(secretKey, id)))
  }
}

/** Closes each session after the response, without waiting for Stripe. Never throws. */
export function expireCheckoutsLater(context: BackgroundContext, sessionIds: readonly string[]): void {
  if (sessionIds.length === 0) return
  context.waitUntil(expireAll(context.env.STRIPE_SECRET_KEY, sessionIds))
}

/**
 * After a write, closes the sessions read before it that no entry other than
 * the given ones still needs (unneededCheckoutSessions). The read of which
 * are needed runs in the work handed to waitUntil, so nothing after the
 * write can fail the response or hold up what the caller does next; a read
 * that fails is logged in one line and closes nothing. Never throws.
 */
export function expireUnneededCheckoutsLater(
  context: BackgroundContext,
  db: D1Database,
  sessionIds: readonly string[],
  registrationIds: readonly string[],
): void {
  if (sessionIds.length === 0) return
  const work = async () => {
    let unneeded: string[]
    try {
      unneeded = await unneededCheckoutSessions(db, sessionIds, registrationIds)
    } catch {
      console.warn(CHECKOUT_CLOSE_SKIPPED_LOG)
      return
    }
    await expireAll(context.env.STRIPE_SECRET_KEY, unneeded)
  }
  context.waitUntil(work())
}
