// src/areas/registration/components/HeldOrdersList.tsx
//
// The admin's list of household orders held in review: why each is held, who paid, what it holds, any refund already
// known to be owed, and Stripe's ids as plain text to look the payment up by. Two actions per order, each asking
// first: "Settle this order" (the admin has found the payment paid in Stripe) and "Release this order" (its seats are
// freed and the whole payment is to be refunded by hand in Stripe). Nothing is refunded or charged here.
import { useState } from 'react'
import { formatCents } from '@domain/registration/householdCart'
import type { ApiHeldHouseholdOrder } from '../api'

const BUTTON = 'inline-flex min-h-11 items-center rounded-lg border px-4 text-sm font-medium disabled:opacity-60'

export function HeldOrdersList({ orders, busyId = null, onSettle, onRelease }: {
  orders: readonly ApiHeldHouseholdOrder[]
  busyId?: string | null
  onSettle: (orderId: string) => void
  onRelease: (orderId: string) => void
}) {
  const [asking, setAsking] = useState<{ id: string; action: 'settle' | 'release' } | null>(null)
  if (orders.length === 0) return <p className="text-sm text-muted-foreground">No household order is held for review.</p>
  return (
    <ul className="space-y-4">
      {orders.map((o) => {
        const busy = busyId === o.orderId
        const confirming = asking?.id === o.orderId ? asking.action : null
        return (
          <li key={o.orderId} className="rounded-lg border p-4">
            <h2 className="text-base font-semibold text-ink">Order {o.orderId}</h2>
            <p className="mt-1 text-sm">{o.reason}</p>
            <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[max-content_1fr]">
              <dt className="text-muted-foreground">Paid by</dt><dd>{o.payerName ?? 'A member who was removed'}</dd>
              <dt className="text-muted-foreground">Total</dt><dd className="tabular-nums">{formatCents(o.totalCents)}</dd>
              <dt className="text-muted-foreground">Held since</dt><dd>{o.createdAt}</dd>
              <dt className="text-muted-foreground">Stripe session</dt><dd className="break-all font-mono text-xs">{o.stripeSessionId ?? 'none'}</dd>
              <dt className="text-muted-foreground">Stripe payment</dt><dd className="break-all font-mono text-xs">{o.stripePaymentIntent ?? 'none yet'}</dd>
            </dl>
            <ul className="mt-3 divide-y text-sm">
              {o.entries.map((e, i) => (
                <li key={i} className="flex items-baseline justify-between gap-4 py-2"><span>{e.label}</span><span className="tabular-nums">{formatCents(e.amountCents)}</span></li>
              ))}
              {o.refundsNeeded.map((r, i) => (
                <li key={`r${i}`} className="flex items-baseline justify-between gap-4 py-2 font-medium"><span>{r.label}</span><span className="tabular-nums">{formatCents(r.amountCents)}</span></li>
              ))}
            </ul>
            {!o.canSettle && o.canRelease && <p className="mt-3 text-sm">An entry is gone or withdrawn, so this order can only be released.</p>}
            {!o.canRelease && <p className="mt-3 text-sm">An entry or a membership of this order is already paid, so it cannot be released. Settle it to finish it.</p>}
            {confirming ? (
              <div role="group" aria-label={`Confirm for order ${o.orderId}`} className="mt-4 space-y-3">
                <p className="text-sm font-medium">
                  {confirming === 'settle'
                    ? 'Have you looked this payment up in Stripe and found it paid? The entries will be marked paid and the memberships activated.'
                    : 'This frees the seats and marks the payments failed. The whole payment must then be refunded by hand in Stripe.'}
                </p>
                <div className="flex flex-wrap gap-3">
                  <button type="button" disabled={busy} className={BUTTON} onClick={() => { setAsking(null); (confirming === 'settle' ? onSettle : onRelease)(o.orderId) }}>
                    {confirming === 'settle' ? 'Yes, settle it' : 'Yes, release it'}
                  </button>
                  <button type="button" className={BUTTON} onClick={() => setAsking(null)}>Not yet</button>
                </div>
              </div>
            ) : (
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" disabled={busy || !o.canSettle} className={BUTTON} onClick={() => setAsking({ id: o.orderId, action: 'settle' })}>Settle this order</button>
                {o.canRelease && <button type="button" disabled={busy} className={BUTTON} onClick={() => setAsking({ id: o.orderId, action: 'release' })}>Release this order</button>}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
