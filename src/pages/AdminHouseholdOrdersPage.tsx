// src/pages/AdminHouseholdOrdersPage.tsx
//
// /admin/household-orders: the household orders held in review, for an LCA admin to settle or release (the Needs
// attention queue's "Payment held for review" rows open it). Not behind householdCheckout: it is for money already
// taken, and shows an empty list when nothing is held.
import { useCallback, useEffect, useState } from 'react'
import { usePageTitle } from '@/hooks/usePageTitle'
import { HeldOrdersList } from '@/areas/registration/components/HeldOrdersList'
import {
  adminGetHeldHouseholdOrders, adminReleaseHouseholdOrder, adminSettleHouseholdOrder, type ApiHeldHouseholdOrder,
} from '@/areas/registration/api'

export function AdminHouseholdOrdersPage() {
  usePageTitle('Household orders held for review')
  const [orders, setOrders] = useState<ApiHeldHouseholdOrder[] | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(() => adminGetHeldHouseholdOrders().then(setOrders), [])
  useEffect(() => {
    let cancelled = false
    adminGetHeldHouseholdOrders()
      .then((o) => { if (!cancelled) setOrders(o) })
      .catch((e: unknown) => { if (!cancelled) setMessage({ ok: false, text: e instanceof Error ? e.message : 'Could not load the held orders.' }) })
    return () => { cancelled = true }
  }, [])

  async function act(orderId: string, run: (id: string) => Promise<unknown>, done: string) {
    setBusyId(orderId)
    setMessage(null)
    try {
      await run(orderId)
      setMessage({ ok: true, text: done })
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'That did not work.' })
    } finally {
      setBusyId(null)
      await load().catch(() => undefined)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-8">
      <h1 className="text-2xl font-semibold text-ink">Household orders held for review</h1>
      <p className="text-sm text-muted-foreground">
        A payment came in that the order could not settle as it stood. Look it up in Stripe with the ids shown, then settle the order if it is paid and still good, or release it and refund the payment there.
      </p>
      {message && <p role={message.ok ? 'status' : 'alert'} className={message.ok ? 'text-sm text-ok' : 'text-sm text-destructive'}>{message.text}</p>}
      {orders === null && !message ? <p className="text-sm text-muted-foreground">Loading&hellip;</p> : (
        <HeldOrdersList
          orders={orders ?? []}
          busyId={busyId}
          onSettle={(id) => void act(id, adminSettleHouseholdOrder, 'The order was settled.')}
          onRelease={(id) => void act(id, adminReleaseHouseholdOrder, 'The order was released. Refund the payment in Stripe.')}
        />
      )}
    </div>
  )
}
