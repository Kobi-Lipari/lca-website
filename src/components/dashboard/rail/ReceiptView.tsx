// src/components/dashboard/rail/ReceiptView.tsx
//
// The receipt of one payment (memberPayments), drawn inside My LCA's Payments
// item at /dashboard?tab=payments&receipt=<id>: what was paid for, for whom,
// when, how much and how, with the name on the account and the payment's
// reference. It is the site's own record, read from GET /api/me/payments/:id,
// and it can be printed or saved as a PDF with the browser's own Print. A
// payment that is not the reader's gets the same "could not find" words as
// one that does not exist. It sits in the dashboard's own file, so the site
// loads nothing new for it.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'

import { getMyPayment, type MemberPaymentReceiptResponse } from '@/areas/membership/paymentsApi'
import { methodWords, moneyWords, paidDayWords, PAYMENTS_PATH, REFUNDED_NOTE } from '@/areas/membership/paymentWords'
import { Button } from '@/components/ui/button'

export const RECEIPT_FAILED = 'We could not load this receipt.'

type State =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string }
  | { kind: 'ready'; receipt: MemberPaymentReceiptResponse }

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-3 sm:flex-row sm:justify-between sm:gap-6">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="break-words font-medium text-ink sm:text-right">{children}</dd>
    </div>
  )
}

export function ReceiptView({ paymentId }: { paymentId: string }) {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    let alive = true
    getMyPayment(paymentId)
      .then((receipt) => { if (alive) setState({ kind: 'ready', receipt }) })
      .catch((err: unknown) => { if (alive) setState({ kind: 'failed', message: err instanceof Error && err.message ? err.message : RECEIPT_FAILED }) })
    return () => { alive = false }
  }, [paymentId, attempt])

  // The receipt took the list's place: the focus goes to its heading once it is drawn, so a keyboard or a screen
  // reader is not left on a link that is gone.
  const ready = state.kind === 'ready'
  useEffect(() => {
    if (ready) heading.current?.focus({ preventScroll: true })
  }, [ready])

  const retry = () => {
    setState({ kind: 'loading' })
    setAttempt((n) => n + 1)
  }

  return (
    <div id="receipt" className="scroll-mt-24">
      <Link to={PAYMENTS_PATH} className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink underline underline-offset-4 print:hidden">
        <ArrowLeft className="size-4" aria-hidden="true" />
        All payments
      </Link>
      {state.kind === 'loading' && <p role="status" className="rounded-xl border bg-card px-4 py-4 text-sm text-muted-foreground shadow-sm">Loading the receipt…</p>}
      {state.kind === 'failed' && (
        <div role="alert" className="rounded-xl border border-destructive bg-card p-4 text-ink shadow-sm">
          <p className="font-semibold">{state.message}</p>
          <Button type="button" variant="outline" className="mt-3 min-h-11" onClick={retry}>Try again</Button>
        </div>
      )}
      {state.kind === 'ready' && (() => {
        const { payment, accountName } = state.receipt
        return (
          <>
            <article aria-labelledby="receipt-heading" className="max-w-2xl rounded-xl border bg-card p-5 shadow-sm sm:p-8 print:border-0 print:p-0 print:shadow-none">
              <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Louisiana Chess Association</p>
              <h3 id="receipt-heading" ref={heading} tabIndex={-1} className="mt-1 text-xl font-bold text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">Payment receipt</h3>
              <p className="mt-4 text-4xl font-bold tabular-nums text-ink">{moneyWords(payment.amountCents)}</p>
              <p className="mt-1 text-muted-foreground">{methodWords(payment)}</p>
              {payment.refunded && <p className="mt-3 rounded-lg border bg-muted px-3 py-2 text-sm text-ink">{REFUNDED_NOTE}</p>}
              <dl className="mt-5 divide-y divide-border border-y">
                <Line label="What for">{payment.what}</Line>
                <Line label="For">{payment.forName}</Line>
                <Line label="Date">{paidDayWords(payment.paidAt)}</Line>
                <Line label="Account">{accountName}</Line>
                <Line label="Reference"><span className="break-all font-mono text-sm">{payment.id}</span></Line>
              </dl>
              <p className="mt-5 text-sm text-muted-foreground">
                This is the association's record of your payment. Questions about it go to{' '}
                <Link to="/support" className="font-semibold text-ink underline underline-offset-4">Support</Link>
                ; give the reference above.
              </p>
            </article>
            <div className="mt-5 flex max-w-2xl flex-col gap-3 sm:flex-row print:hidden">
              <Button type="button" variant="do" className="min-h-11" onClick={() => window.print()}>Print or save as PDF</Button>
              {payment.eventId && (
                <Button asChild variant="outline" className="min-h-11"><Link to={`/tournaments/${encodeURIComponent(payment.eventId)}`}>View the event</Link></Button>
              )}
            </div>
          </>
        )
      })()}
    </div>
  )
}
