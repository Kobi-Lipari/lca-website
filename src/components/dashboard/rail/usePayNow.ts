// src/components/dashboard/rail/usePayNow.ts
//
// The state of Pay now on the rail (decision 126, step 7). It starts the
// payment flow the site already has: payRegistration() posts to
// /api/registrations/:id/pay, which answers with the checkout address, and the
// browser goes there, as the event page's and the child page's Pay now do.
// Nothing here adds a call, an amount or a status. It is held once by the page
// (RailPage), so one guard covers every Pay now whatever panel is open: while
// the call is out every Pay now is off (a second press cannot start a second
// checkout), a failure is kept for one alert with Try again, and coming back
// with the Back button (a page kept in memory) turns the buttons on again and
// reads the entries again, so a paid entry no longer offers Pay now.
import { useCallback, useEffect, useRef, useState } from 'react'

import { payRegistration } from '@/areas/registration/api'

export const PAY_NOW_FAILED = 'The payment page could not be opened.'
/** How long the buttons stay off after the browser was sent on, if the page is still here and visible. */
export const PAY_NOW_GIVE_UP_MS = 10_000

/** The checkout address if it is a string that parses as an https address; otherwise null. */
export function checkoutAddress(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null
  try {
    return new URL(value).protocol === 'https:' ? value : null
  } catch {
    return null
  }
}

export interface PayNow {
  /** The entry whose checkout is being opened, or null. */
  busy: string | null
  /** The entry whose last try failed, with the words to say and what it was for. */
  failed: { id: string; message: string; subject: string } | null
  /** Starts the checkout of an entry; subject says which one, for the alert. */
  start: (registrationId: string, subject: string) => void
}

export function usePayNow(onReturn?: () => void): PayNow {
  const [busy, setBusy] = useState<string | null>(null)
  const [failed, setFailed] = useState<PayNow['failed']>(null)
  const inFlight = useRef(false)
  const mounted = useRef(true)
  const giveUp = useRef<ReturnType<typeof setTimeout> | null>(null)
  const returned = useRef(onReturn)
  useEffect(() => {
    returned.current = onReturn
  })
  const stopTimer = () => {
    if (giveUp.current !== null) clearTimeout(giveUp.current)
    giveUp.current = null
  }
  useEffect(() => {
    mounted.current = true
    // Back from the payment page: the page comes out of memory with its buttons as they were, and its entries may have changed.
    const back = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      stopTimer()
      inFlight.current = false
      setBusy(null)
      returned.current?.()
    }
    window.addEventListener('pageshow', back)
    return () => {
      mounted.current = false
      stopTimer()
      window.removeEventListener('pageshow', back)
    }
  }, [])
  const start = useCallback((registrationId: string, subject: string) => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(registrationId)
    payRegistration(registrationId)
      .then((answer) => {
        // The page is gone: nothing here may send the browser anywhere.
        if (!mounted.current) {
          inFlight.current = false
          return
        }
        const address = checkoutAddress(answer?.paymentUrl)
        if (!address) throw new Error(PAY_NOW_FAILED)
        setFailed(null)
        window.location.assign(address)
        // If the browser never left (cancelled) and the page is still in view, the buttons come back.
        stopTimer()
        giveUp.current = setTimeout(() => {
          giveUp.current = null
          if (!mounted.current || document.visibilityState === 'hidden') return
          inFlight.current = false
          setBusy(null)
        }, PAY_NOW_GIVE_UP_MS)
      })
      .catch((err: unknown) => {
        inFlight.current = false
        if (!mounted.current) return
        setBusy(null)
        setFailed({ id: registrationId, subject, message: err instanceof Error && err.message ? err.message : PAY_NOW_FAILED })
      })
  }, [])
  return { busy, failed, start }
}
