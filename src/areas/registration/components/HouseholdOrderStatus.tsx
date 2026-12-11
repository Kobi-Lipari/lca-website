// src/areas/registration/components/HouseholdOrderStatus.tsx
//
// Where a household order stands, in plain words: waiting for payment, paid, held for review, expired or cancelled.
// A held order is never shown as a success: it says the payment is being checked and that nothing is confirmed.
import { formatCents } from '@domain/registration/householdCart'
import type { ApiHouseholdOrder } from '../api'

const REVIEW_FALLBACK = 'Your payment is being checked by LCA. Nothing has been confirmed yet, and you do not need to pay again.'

const HEADINGS: Record<ApiHouseholdOrder['status'], string> = {
  pending: 'Waiting for your payment',
  paid: 'You’re registered',
  review: 'Your payment is being checked',
  expired: 'This checkout timed out',
  cancelled: 'This order was cancelled',
  released: 'LCA released this order',
}

export function HouseholdOrderStatus({ order, busy = false, onCancel, onRefresh }: {
  order: ApiHouseholdOrder
  busy?: boolean
  onCancel?: () => void
  onRefresh?: () => void
}) {
  return (
    <section aria-labelledby="household-order-title" className="rounded-lg border p-4">
      <h2 id="household-order-title" className="text-base font-semibold text-ink">{HEADINGS[order.status]}</h2>
      <p role="status" className="mt-2 text-sm text-muted-foreground">
        {order.status === 'pending' && 'Nothing is confirmed until the payment goes through. Your places are held while you pay.'}
        {order.status === 'paid' && 'A confirmation for each player is on its way by email. Each player has their own Withdraw link there.'}
        {order.status === 'review' && (order.message ?? REVIEW_FALLBACK)}
        {order.status === 'expired' && 'Nothing was charged and the places were let go. You can start again.'}
        {order.status === 'cancelled' && 'Nothing was charged and the places were let go. You can start again.'}
        {order.status === 'released' && (order.message ?? 'LCA released this order, so nothing is confirmed. Your payment will be refunded.')}
      </p>
      <ul className="mt-3 divide-y text-sm">
        {order.lines.map((l, i) => (
          <li key={i} className="flex items-baseline justify-between gap-4 py-2">
            <span>{l.label}</span>
            <span className="tabular-nums">{l.kind === 'family_covered' ? 'Included' : formatCents(l.amountCents)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 flex justify-between gap-4 border-t pt-2 text-sm font-semibold text-ink">
        <span>Total</span><span className="tabular-nums">{formatCents(order.totalCents)}</span>
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        {order.status === 'pending' && order.paymentUrl && (
          <a href={order.paymentUrl} className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">Continue to payment</a>
        )}
        {order.status === 'pending' && onCancel && (
          <button type="button" disabled={busy} onClick={onCancel} className="inline-flex min-h-11 items-center rounded-lg border px-4 text-sm font-medium disabled:opacity-60">Cancel this order</button>
        )}
        {(order.status === 'pending' || order.status === 'review') && onRefresh && (
          <button type="button" disabled={busy} onClick={onRefresh} className="inline-flex min-h-11 items-center rounded-lg border px-4 text-sm font-medium disabled:opacity-60">Check again</button>
        )}
      </div>
    </section>
  )
}
