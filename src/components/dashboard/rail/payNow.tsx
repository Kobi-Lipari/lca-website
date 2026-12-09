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
  return (
    <Button
      type="button"
      variant={variant}
      className={cn('min-h-11 shrink-0', className)}
      disabled={pay.busy !== null}
      aria-busy={opening || undefined}
      aria-label={label}
      onClick={() => pay.start(registrationId)}
    >
      {opening ? 'Opening…' : children}
    </Button>
  )
}

/** One alert for a Pay now that failed, with Try again; one status while the page opens. */
export function PayNowNotice({ pay }: { pay: PayNow }) {
  const alert = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (pay.failed) alert.current?.focus()
  }, [pay.failed])
  return (
    <>
      <p role="status" aria-live="polite" className={pay.busy ? 'mb-3 text-sm text-muted-foreground' : 'sr-only'}>{pay.busy ? 'Opening the payment page…' : ''}</p>
      {pay.failed && (
        <div ref={alert} tabIndex={-1} role="alert" className="mb-4 flex flex-col gap-3 rounded-xl border border-destructive bg-card p-4 text-ink shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="break-words font-semibold">{pay.failed.message}</p>
          <Button type="button" variant="outline" className="min-h-11 shrink-0 self-start" disabled={pay.busy !== null} onClick={() => pay.start(pay.failed!.id)}>Try again</Button>
        </div>
      )}
    </>
  )
}
