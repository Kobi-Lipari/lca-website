// src/components/dashboard/rail/PaymentsPanel.tsx
//
// Payments of My LCA (memberPayments): what the person has paid and what was
// paid for their children, newest first, each with who it was for, the day,
// the amount and a link to its receipt. It reads GET /api/me/payments once
// when it is opened and changes nothing. 20 rows at a time with "Show more",
// as Registrations does; showing more moves the focus to the first new row.
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { RotateCcw } from 'lucide-react'

import { getMyPayments, type MemberPaymentAnswer } from '@/areas/membership/paymentsApi'
import { forWords, moneyWords, paidDayShort, RECEIPT_PARAM, receiptPath, REFUNDED_NOTE } from '@/areas/membership/paymentWords'
import { ReceiptView } from '@/components/dashboard/rail/ReceiptView'
import { Chip } from '@/components/dashboard/rail/RailParts'
import { Button } from '@/components/ui/button'

/** How many payments the list shows at first and each time "Show more" is pressed. */
export const PAYMENTS_PAGE_SIZE = 20

export const PAYMENTS_FAILED = 'We could not load your payments.'

type State =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'ready'; payments: MemberPaymentAnswer[]; more: boolean }

function PaymentRow({ payment, linkRef }: { payment: MemberPaymentAnswer; linkRef?: (el: HTMLAnchorElement | null) => void }) {
  const amount = moneyWords(payment.amountCents)
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <p className="break-words font-semibold text-ink">{payment.what}</p>
        <p className="break-words text-sm text-muted-foreground">{[forWords(payment), paidDayShort(payment.paidAt)].join(' · ')}</p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {payment.refunded && (
          <Chip className="bg-muted text-ink">
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Marked refunded
          </Chip>
        )}
        <p className="text-base font-semibold tabular-nums text-ink">{amount}</p>
        <Link
          ref={linkRef}
          to={receiptPath(payment.id)}
          aria-label={`Receipt, ${amount}, ${payment.what}, ${forWords(payment).replace(/^For /, 'for ')}`}
          className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-ink underline underline-offset-4"
        >
          Receipt
        </Link>
      </div>
    </li>
  )
}

/** Payments: the list, or the receipt of the payment the address names (?receipt=). */
export function PaymentsPanel() {
  const [params] = useSearchParams()
  const receiptId = params.get(RECEIPT_PARAM)
  return receiptId ? <ReceiptView key={receiptId} paymentId={receiptId} /> : <PaymentsList />
}

/** The person's own payments and their children's. */
function PaymentsList() {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [shown, setShown] = useState(PAYMENTS_PAGE_SIZE)
  const firstNew = useRef<HTMLAnchorElement | null>(null)
  const grew = useRef(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    getMyPayments()
      .then((answer) => { if (alive) setState({ kind: 'ready', payments: answer.payments, more: answer.more }) })
      .catch(() => { if (alive) setState({ kind: 'failed' }) })
    return () => { alive = false }
  }, [attempt])

  const retry = () => {
    setState({ kind: 'loading' })
    setAttempt((n) => n + 1)
  }

  useEffect(() => {
    if (grew.current) {
      grew.current = false
      firstNew.current?.focus()
    }
  }, [shown])

  return (
    <div id="payments" className="scroll-mt-24">
      <p className="mb-5 text-muted-foreground">What you have paid on this site, for you and your children.</p>
      {state.kind === 'loading' && <p role="status" className="rounded-xl border bg-card px-4 py-4 text-sm text-muted-foreground shadow-sm">Loading your payments…</p>}
      {state.kind === 'failed' && (
        <div role="alert" className="rounded-xl border border-destructive bg-card p-4 text-ink shadow-sm">
          <p className="font-semibold">{PAYMENTS_FAILED}</p>
          <p className="mt-1 text-sm text-muted-foreground">Check your connection and try again.</p>
          <Button type="button" variant="outline" className="mt-3 min-h-11" onClick={retry}>Try again</Button>
        </div>
      )}
      {state.kind === 'ready' && state.payments.length === 0 && (
        <div className="rounded-xl border bg-card px-4 py-4 shadow-sm">
          <p className="text-sm text-muted-foreground">No payments yet. A payment shows here once it has gone through.</p>
          <Link to="/tournaments" className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-ink underline underline-offset-4">Browse tournaments</Link>
        </div>
      )}
      {state.kind === 'ready' && state.payments.length > 0 && (() => {
        const visible = state.payments.slice(0, shown)
        const left = state.payments.length - visible.length
        const startOfNew = shown - PAYMENTS_PAGE_SIZE
        return (
          <>
            <p className="mb-3 text-sm text-muted-foreground">
              {state.more
                ? `Your ${state.payments.length.toLocaleString('en-US')} most recent payments`
                : state.payments.length === 1 ? '1 payment' : `${state.payments.length.toLocaleString('en-US')} payments`}
            </p>
            <ul aria-label="Payments" className="divide-y divide-border overflow-hidden rounded-xl border bg-card shadow-sm">
              {visible.map((payment, i) => (
                <PaymentRow key={payment.id} payment={payment} linkRef={i === startOfNew && startOfNew > 0 ? (el) => { firstNew.current = el } : undefined} />
              ))}
            </ul>
            {left > 0 && (
              <Button
                type="button"
                variant="outline"
                className="mt-3 min-h-11"
                onClick={() => {
                  grew.current = true
                  setShown((n) => n + PAYMENTS_PAGE_SIZE)
                }}
              >
                Show more ({Math.min(left, PAYMENTS_PAGE_SIZE)} of {left.toLocaleString('en-US')} left)
              </Button>
            )}
            {state.payments.some((p) => p.refunded) && <p className="mt-3 text-sm text-muted-foreground">{REFUNDED_NOTE}</p>}
            <p className="mt-3 text-sm text-muted-foreground">
              An entry that still needs paying is under{' '}
              <Link to="/dashboard?tab=registrations" className="font-semibold text-ink underline underline-offset-4">Registrations</Link>.
            </p>
          </>
        )
      })()}
    </div>
  )
}
