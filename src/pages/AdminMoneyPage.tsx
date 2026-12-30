// src/pages/AdminMoneyPage.tsx
//
// /admin/money: all payments and donations, read only, for an LCA admin (with the second sign-in step) and the
// President and Secretary-Treasurer seats' holders; the server decides (functions/api/admin/money.ts). Totals for the month chosen and by
// kind, held and problem card payments, each payment as a card, every month's total, and a CSV download.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/usePageTitle'
import { adminDownloadMoney, adminGetMoney } from '@/areas/admin/moneyApi'
import { needsSecondStep } from '@/areas/admin/secondStep'
import { formatDate } from '@/lib/format'
import type { MoneyPayment, MoneyProblemGroup, MoneyResponse } from '@domain/contracts/money'
import { MONEY_KIND_WORDS, MONEY_STATUS_WORDS } from '@domain/payments/moneyWords'

/** How many payments are drawn at a time. */
const STEP = 50

const money = (cents: number) =>
  `${cents < 0 ? '-' : ''}$${(Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const monthWords = (month: string) => (month === 'all' ? 'All months' : `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`)
/** A day as words. Read at noon UTC, so it is the same day in Louisiana. */
const dayWords = (day: string) => formatDate(`${day.slice(0, 10)}T12:00:00Z`, { year: true })

const PROBLEM_WORDS: Record<MoneyProblemGroup['key'], { title: string; line: string }> = {
  held: { title: 'Held for review', line: 'The card was charged and an admin still has to settle or release the order. Records that still read not paid are not in the totals.' },
  refundsNeeded: { title: 'Refunds to make', line: 'The site asked for these to be refunded in Stripe. It does not know whether that was done.' },
  extraCharges: { title: 'Charges that did not settle an entry', line: 'Paid twice, or the wrong amount, in the last six months. These are in the totals.' },
  paidAfterWithdrawal: { title: 'Paid, then withdrawn or removed', line: 'In the last six months, and not marked refunded, so still in the totals.' },
  unconfirmed: { title: 'Checkouts not confirmed', line: 'Begun in the last week and never confirmed. Most were not paid. Not in the totals.' },
}

const CARD = 'rounded-lg border border-border bg-card p-4'

function PaymentCard({ p }: { p: MoneyPayment }) {
  const counted = p.status === 'paid' || p.status === 'refunded'
  return (
    <li className={CARD}>
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 break-words font-semibold text-ink">{p.who}</p>
        <p className="shrink-0 font-semibold tabular-nums text-ink">{money(p.amountCents)}</p>
      </div>
      <p className="mt-1 break-words text-sm text-ink">{p.what}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {dayWords(p.day)} · <span className={p.status === 'paid' ? '' : 'font-semibold text-ink'}>{MONEY_STATUS_WORDS[p.status]}</span>
        {counted && ` · ${p.card ? 'Card' : 'Marked paid on the site'}`}
      </p>
      {p.note && <p className="mt-1 text-sm text-muted-foreground">{p.note}</p>}
    </li>
  )
}

function Line({ label, cents, strong }: { label: string; cents: number; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${strong ? 'font-semibold text-ink' : 'text-sm text-ink'}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{money(cents)}</dd>
    </div>
  )
}

export function AdminMoneyPage() {
  usePageTitle('Money')
  const [month, setMonth] = useState<string | null>(null)
  const [unpaid, setUnpaid] = useState(false)
  const [data, setData] = useState<MoneyResponse | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [shown, setShown] = useState(STEP)

  useEffect(() => {
    let current = true
    adminGetMoney(month, unpaid)
      .then((d) => { if (current) { setData(d); setError(null) } })
      .catch((e: unknown) => { if (current) { setData(null); setError(e) } })
    return () => { current = false }
  }, [month, unpaid])

  async function download() {
    if (!data) return
    setDownloading(true)
    setDownloadError(null)
    try {
      const { blob, filename } = await adminDownloadMoney(data.month)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (e) {
      setDownloadError(e instanceof Error ? e.message : 'The download did not work.')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold text-ink">Money</h1>
        <p className="text-sm text-muted-foreground">
          Payments and donations as the site recorded them. Nothing here can be changed. Days and months are Louisiana time, by the day the checkout began or the record was made.
        </p>
      </div>

      {error ? (
        needsSecondStep(error) ? (
          <p role="alert" className="text-sm text-ink">
            Two-factor sign-in is required to see this page.{' '}
            <Link to="/account/security" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">Set it up in Account security</Link>
          </p>
        ) : (
          <p role="alert" className="text-sm text-destructive">{error instanceof Error ? error.message : 'The payments could not be loaded.'}</p>
        )
      ) : !data ? (
        <p className="text-sm text-muted-foreground">Loading&hellip;</p>
      ) : (
        <>
          <div className="space-y-3">
            <label className="block text-sm font-semibold text-ink">
              Month
              <select
                value={month ?? data.month}
                onChange={(e) => { setMonth(e.target.value); setShown(STEP) }}
                className="mt-1 block min-h-11 w-full rounded-md border border-input bg-background px-3 text-base text-ink"
              >
                <option value="all">All months</option>
                {data.months.map((m) => <option key={m.month} value={m.month}>{monthWords(m.month)}</option>)}
              </select>
            </label>
            <Button type="button" onClick={() => void download()} disabled={downloading || (month !== null && month !== data.month)} className="min-h-11 w-full sm:w-auto">
              {downloading ? 'Preparing…' : 'Download CSV'}
            </Button>
            {downloadError && <p role="alert" className="text-sm text-destructive">{downloadError}</p>}
          </div>

          <section aria-labelledby="totals-heading" className={`${CARD} space-y-3`}>
            <h2 id="totals-heading" className="text-lg font-semibold text-ink">Totals, {monthWords(data.month)}</h2>
            <dl className="space-y-1">
              <Line label="Received" cents={data.totals.receivedCents} />
              <Line label="Refunded" cents={data.totals.refundedCents} />
              <Line label="Net" cents={data.totals.netCents} strong />
            </dl>
            {data.totals.byKind.length > 0 && (
              <>
                <h3 className="border-t border-border pt-3 text-sm font-semibold text-ink">Net by kind</h3>
                <dl className="space-y-1">
                  {data.totals.byKind.map((k) => <Line key={k.kind} label={`${MONEY_KIND_WORDS[k.kind]} (${k.count})`} cents={k.netCents} />)}
                </dl>
              </>
            )}
            <p className="text-sm text-muted-foreground">
              Refunds made in Stripe are shown from when the site began recording them. Earlier ones show only for entries marked refunded. Disputes show only where they marked an entry refunded. Check Stripe for the rest.
            </p>
          </section>

          {data.problems.length > 0 && (
            <section aria-labelledby="problems-heading" className="space-y-3">
              <h2 id="problems-heading" className="text-lg font-semibold text-ink">Held and problem card payments</h2>
              <p className="text-sm text-muted-foreground">All months. An LCA admin handles these.</p>
              {data.problems.map((g) => (
                <div key={g.key} className={`${CARD} space-y-2`}>
                  <h3 className="font-semibold text-ink">{PROBLEM_WORDS[g.key].title} ({g.rows.length})</h3>
                  <p className="text-sm text-muted-foreground">{PROBLEM_WORDS[g.key].line}</p>
                  <ul className="divide-y divide-border">
                    {g.rows.map((r) => (
                      <li key={r.id} className="py-2 text-sm">
                        <div className="flex items-start justify-between gap-3">
                          <p className="min-w-0 break-words font-semibold text-ink">{r.who}</p>
                          <p className="shrink-0 font-semibold tabular-nums text-ink">{money(r.amountCents)}</p>
                        </div>
                        <p className="break-words text-ink">{r.what}</p>
                        <p className="text-muted-foreground">{dayWords(r.since)}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          )}

          <section aria-labelledby="payments-heading" className="space-y-3">
            <h2 id="payments-heading" className="text-lg font-semibold text-ink">Payments, {monthWords(data.month)}</h2>
            {data.notReceived > 0 && (
              <label className="flex min-h-11 items-center gap-3 text-sm text-ink">
                <input type="checkbox" checked={unpaid} onChange={(e) => { setUnpaid(e.target.checked); setShown(STEP) }} className="size-5" />
                Show not paid and failed ({data.notReceived})
              </label>
            )}
            {data.payments.length === 0 ? (
              <p className="text-sm text-muted-foreground">No payments.</p>
            ) : (
              <ul className="space-y-3">{data.payments.slice(0, shown).map((p) => <PaymentCard key={p.id} p={p} />)}</ul>
            )}
            {data.payments.length > shown && (
              <Button type="button" variant="outline" onClick={() => setShown((n) => n + STEP)} className="min-h-11 w-full">
                Show more ({data.payments.length - shown} left)
              </Button>
            )}
          </section>

          {data.months.length > 0 && (
            <section aria-labelledby="months-heading" className="space-y-3">
              <h2 id="months-heading" className="text-lg font-semibold text-ink">Net by month</h2>
              <dl className={`${CARD} space-y-1`}>
                {data.months.map((m) => <Line key={m.month} label={monthWords(m.month)} cents={m.netCents} />)}
              </dl>
            </section>
          )}
        </>
      )}
    </div>
  )
}
