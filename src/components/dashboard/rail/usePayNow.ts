// src/components/dashboard/rail/usePayNow.ts
//
// The state of Pay now on the rail (decision 126, step 7). It starts the
// payment flow the site already has: payRegistration() posts to
// /api/registrations/:id/pay, which answers with the checkout address, and the
// browser goes there, as the event page's and the child page's Pay now do.
// Nothing here adds a call, an amount or a status. While the call is out every
// Pay now of the panel is off (a second press cannot start a second checkout),
// a failure is kept for one alert with Try again, and coming back with the
// Back button (a page kept in memory) turns the buttons on again.
import { useCallback, useEffect, useRef, useState } from 'react'

import { payRegistration } from '@/areas/registration/api'

export interface PayNow {
  /** The entry whose checkout is being opened, or null. */
  busy: string | null
  /** The entry whose last try failed, with the words to say. */
  failed: { id: string; message: string } | null
  start: (registrationId: string) => void
}

export function usePayNow(): PayNow {
  const [busy, setBusy] = useState<string | null>(null)
  const [failed, setFailed] = useState<PayNow['failed']>(null)
  const inFlight = useRef(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    // Back from the payment page: the page comes out of memory with its buttons as they were.
    const back = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      inFlight.current = false
      setBusy(null)
    }
    window.addEventListener('pageshow', back)
    return () => {
      mounted.current = false
      window.removeEventListener('pageshow', back)
    }
  }, [])
  const start = useCallback((registrationId: string) => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(registrationId)
    setFailed(null)
    payRegistration(registrationId)
      .then(({ paymentUrl }) => {
        if (!paymentUrl) throw new Error('The payment page could not be opened.')
        // The page is leaving: the buttons stay off until it is back.
        window.location.assign(paymentUrl)
      })
      .catch((err: unknown) => {
        inFlight.current = false
        if (!mounted.current) return
        setBusy(null)
        setFailed({ id: registrationId, message: err instanceof Error && err.message ? err.message : 'The payment page could not be opened.' })
      })
  }, [])
  return { busy, failed, start }
}
