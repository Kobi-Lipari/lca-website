// src/components/dashboard/rail/payNow.tsx
//
// The Pay now button of an entry and the one notice of a Pay now that is
// opening or failed (decision 126, step 7). The state is usePayNow.ts.
import { useEffect, useRef } from 'react'

import { type PayNow } from '@/components/dashboard/rail/usePayNow'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** The Pay now button of one entry. */
export function PayNowButton({ pay, registrationId, label, variant = 'outline', className, children = 'Pay now' }: {
  pay: PayNow
  registrationId: string
  /** The accessible name. */
  label: string
  variant?: 'gold' | 'outline'
  className?: string
  children?: React.ReactNode
}) {
  const opening = pay.busy === registrationId
  // The entry named in the alert: the label without its leading button words.
  const subject = label.replace(/^[^,]*, /, '')
  return (
    <Button
      type="button"
      variant={variant}
      className={cn('min-h-11 shrink-0 aria-disabled:cursor-not-allowed aria-disabled:opacity-50', className)}
      aria-disabled={pay.busy !== null || undefined}
      aria-busy={opening || undefined}
      data-registration-id={registrationId}
      aria-label={opening ? `Opening the payment page, ${label}` : label}
      onClick={() => pay.start(registrationId, subject)}
    >
      {opening ? 'Opening…' : children}
    </Button>
  )
}

/** One alert for a Pay now that failed, with Try again; one status while the page opens. */
export function PayNowNotice({ pay }: { pay: PayNow }) {
  const alert = useRef<HTMLDivElement>(null)
  // Each failure (a new object) takes the focus from the page or from a Pay now button, which is where a press leaves it. This runs after the alert is drawn, so by then the person may have moved on, to Try again or anything else: focus in a control is never taken.
  useEffect(() => {
    if (!pay.failed) return
    const active = document.activeElement
    const onPage = !active || active === document.body || active.hasAttribute('data-registration-id')
    if (onPage) alert.current?.focus()
  }, [pay.failed])
  return (
    <>
      <p role="status" aria-live="polite" className={pay.busy ? 'mb-3 text-sm text-muted-foreground' : 'sr-only'}>{pay.busy ? 'Opening the payment page…' : ''}</p>
      {pay.failed && (
        <div ref={alert} tabIndex={-1} role="alert" className="mb-4 flex flex-col gap-3 rounded-xl border border-destructive bg-card p-4 text-ink shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="break-words font-semibold">{pay.failed.message}</p>
            <p className="break-words text-sm text-muted-foreground">{pay.failed.subject}</p>
          </div>
          <Button type="button" variant="outline" className="min-h-11 shrink-0 self-start aria-disabled:cursor-not-allowed aria-disabled:opacity-50" aria-disabled={pay.busy !== null || undefined} aria-label={`Try again, ${pay.failed.subject}`} onClick={() => pay.start(pay.failed!.id, pay.failed!.subject)}>Try again</Button>
        </div>
      )}
    </>
  )
}
