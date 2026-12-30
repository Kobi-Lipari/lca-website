// functions/utils/payments/stripeRefunds.ts
//
// Records every refund Stripe reports (refund.created, refund.updated, refund.failed), whatever the payment was for and
// wherever the refund was made. It only records: what a refund does to entries, and what the organizers are told, is
// ./moneyReturned.ts. The Money page reads these rows (./moneyReport.ts).
//
// One row for each refund id, so a repeated delivery adds nothing and part refunds of one payment add up. Deliveries
// can come out of order, so a status only moves forward: pending, then succeeded, then failed or canceled.

export const REFUND_EVENTS = ['refund.created', 'refund.updated', 'refund.failed'] as const

export const isRefundEvent = (type: string | undefined) => (REFUND_EVENTS as readonly string[]).includes(type ?? '')

/** The part of a Stripe refund read here. */
export interface RefundObject {
  id?: string
  amount?: number | null
  charge?: string | { id?: string } | null
  payment_intent?: string | { id?: string } | null
  /** 'pending', 'requires_action', 'succeeded', 'failed' or 'canceled'. */
  status?: string | null
  /** Seconds since 1970. */
  created?: number | null
}

const idOf = (ref: string | { id?: string } | null | undefined) => (typeof ref === 'string' ? ref : ref?.id ?? null)

/**
 * Writes one refund. A write that fails throws, so Stripe sends the event again. A refund of a charge the site has no
 * record of (yet) is kept too: the checkout's own event may arrive after it.
 */
export async function recordRefund(db: D1Database, refund: RefundObject): Promise<void> {
  const { id, amount, status, created } = refund
  if (!id || !status || typeof amount !== 'number' || !Number.isInteger(amount) || amount <= 0) return
  await db.prepare(
    `INSERT INTO stripe_refunds (id, payment_intent, charge_id, amount_cents, status, refunded_at)
     VALUES (?, ?, ?, ?, ?, datetime(?, 'unixepoch'))
     ON CONFLICT (id) DO UPDATE SET status = excluded.status
      WHERE stripe_refunds.status NOT IN ('failed', 'canceled') AND excluded.status IN ('succeeded', 'failed', 'canceled')`,
  ).bind(id, idOf(refund.payment_intent), idOf(refund.charge), amount, status, typeof created === 'number' ? created : null).run()
}
