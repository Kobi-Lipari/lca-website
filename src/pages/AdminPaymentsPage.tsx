// src/pages/AdminPaymentsPage.tsx
//
// /admin/payments: card payments on tournament entries that need an LCA
// admin's eye (GET /api/admin/payments-attention), and "Check with Stripe now",
// which records any unconfirmed checkout Stripe says was paid. Opened from the
// admin's Tournaments section. Read only apart from that one button; refunds
// are made in the Stripe dashboard, and an entry is marked refunded on the
// event's Registration tab.
import { PinnedNote } from '@/components/PinnedNote'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatDate, formatTime } from '@/lib/format'
import {
  adminCheckPaymentsWithStripe, adminGetPaymentsAttention, type ApiPaymentAttentionRow, type ApiPaymentsAttention,
} from '@/areas/registration/api'

const money = (cents: number) => (cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`)

/** A stored UTC time ("2026-12-12 15:00:00") as a date and a time in words. */
function when(stored: string): string {
  const ms = Date.parse(/[zZ]$/.test(stored) ? stored : `${stored.replace(' ', 'T')}Z`)
  return Number.isFinite(ms) ? `${formatDate(ms)}, ${formatTime(ms)}` : stored
}

function PaymentRows({ rows, empty }: { rows: ApiPaymentAttentionRow[]; empty: string }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>
  return (
    <ul className="divide-y divide-border rounded-md border border-border">
      {rows.map((r) => (
        <li key={r.paymentId} className="space-y-1 p-3 text-sm">
          <p className="font-semibold text-ink">
            {r.playerName ?? 'Removed player'}, {r.eventName ?? 'entry no longer on the site'}: {money(r.amountCents)}
          </p>
          <p className="text-muted-foreground">{when(r.since)}</p>
          {(r.stripeSessionId || r.stripePaymentIntent) && (
            <p className="break-all text-muted-foreground">
              Look up in Stripe: <span className="font-mono">{r.stripePaymentIntent ?? r.stripeSessionId}</span>
            </p>
          )}
        </li>
      ))}
    </ul>
  )
}

export function AdminPaymentsPage() {
  usePageTitle('Card payments to check')
  const [data, setData] = useState<ApiPaymentsAttention | null>(null)
  const [checking, setChecking] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(() => adminGetPaymentsAttention().then(setData), [])
  useEffect(() => {
    let cancelled = false
    adminGetPaymentsAttention()
      .then((d) => { if (!cancelled) setData(d) })
      .catch((e: unknown) => { if (!cancelled) setMessage({ ok: false, text: e instanceof Error ? e.message : 'Could not load the payments.' }) })
    return () => { cancelled = true }
  }, [])

  async function check() {
    setChecking(true)
    setMessage(null)
    try {
      const r = await adminCheckPaymentsWithStripe()
      const text = r.checked === 0
        ? 'No unpaid card checkout from the last week to check.'
        : `Checked ${r.checked} with Stripe: ${r.settled} recorded as paid, ${r.unpaid} not paid${r.failed ? `, ${r.failed} could not be checked (try again later)` : ''}.`
      setMessage({ ok: r.failed === 0, text })
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'That did not work.' })
    } finally {
      setChecking(false)
      await load().catch(() => undefined)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold text-ink">Card payments to check</h1>
        <p className="text-sm text-muted-foreground">
          Card payments on tournament entries that need a person to look. Refunds are made in the Stripe dashboard; an entry is marked refunded on the event&apos;s Registration tab.
        </p>
        <p className="text-sm"><Link to="/admin/tournaments" className="font-semibold underline underline-offset-2">Back to Tournaments</Link></p>
      </div>
      {message && <PinnedNote><p role={message.ok ? 'status' : 'alert'} className={message.ok ? 'text-sm text-ok' : 'text-sm text-destructive'}>{message.text}</p></PinnedNote>}
      {data === null && !message ? <p className="text-sm text-muted-foreground">Loading&hellip;</p> : (
        <>
          <section aria-labelledby="unconfirmed-heading" className="space-y-3">
            <h2 id="unconfirmed-heading" className="text-lg font-semibold text-ink">Checkouts not confirmed</h2>
            <p className="text-sm text-muted-foreground">
              Checkouts begun more than half an hour ago whose entry still reads unpaid. Most were left on Stripe&apos;s page. Check with Stripe to record any that were paid.
            </p>
            <Button type="button" onClick={() => void check()} disabled={checking} className="min-h-11">
              {checking ? 'Checking…' : 'Check with Stripe now'}
            </Button>
            <PaymentRows rows={data?.unconfirmed ?? []} empty="Nothing to check." />
          </section>
          <section aria-labelledby="extra-heading" className="space-y-3">
            <h2 id="extra-heading" className="text-lg font-semibold text-ink">Charges that did not settle an entry</h2>
            <p className="text-sm text-muted-foreground">
              Paid twice, more or less than the fee, or for an entry already settled. The organizers were emailed about each one. Refund or apply each by hand.
            </p>
            <PaymentRows rows={data?.extraCharges ?? []} empty="None in the last six months." />
          </section>
          <section aria-labelledby="withdrawn-heading" className="space-y-3">
            <h2 id="withdrawn-heading" className="text-lg font-semibold text-ink">Paid, then withdrawn or removed</h2>
            <p className="text-sm text-muted-foreground">
              Card payments for entries that were withdrawn or are no longer on the site, and are not marked refunded.
            </p>
            <PaymentRows rows={data?.paidAfterWithdrawal ?? []} empty="None in the last six months." />
          </section>
        </>
      )}
    </div>
  )
}
