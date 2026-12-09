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
// reads the entries again quietly (only if a payment was started), so a paid entry no longer offers Pay now.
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
  /** Starts the checkout of an entry; subject says which one, for the alert. A second press for the entry already sent on goes to the same address again and makes no new checkout. */
  start: (registrationId: string, subject: string) => void
}

export interface PayNowOptions {
  /** Reads the entries again, quietly; called on a return from memory only if a payment was started. May answer when it is done. */
  onReturn?: () => void | Promise<unknown>
  /** Whether an entry still owes a payment in the entries as they are now; a failure for one that does not is dropped. */
  owes?: (registrationId: string) => boolean
  /** Where the focus goes after a return if the pressed button is gone. */
  focusFallback?: () => HTMLElement | null
}

export function usePayNow(options: PayNowOptions | (() => void) = {}): PayNow {
  const opts = typeof options === 'function' ? { onReturn: options } : options
  const [busy, setBusy] = useState<string | null>(null)
  const [failed, setFailed] = useState<PayNow['failed']>(null)
  const inFlight = useRef(false)
  const mounted = useRef(true)
  const giveUp = useRef<ReturnType<typeof setTimeout> | null>(null)
  const due = useRef(false)
  // The entry and address the browser was last sent to; set only while that checkout may still be loading.
  const sent = useRef<{ registrationId: string; address: string } | null>(null)
  const pressed = useRef<HTMLElement | null>(null)
  const latest = useRef(opts)
  useEffect(() => {
    latest.current = opts
  })
  const stopTimer = () => {
    if (giveUp.current !== null) clearTimeout(giveUp.current)
    giveUp.current = null
    due.current = false
  }
  useEffect(() => {
    mounted.current = true
    // Back from the payment page: the page comes out of memory with its buttons as they were, and its entries may have changed.
    const back = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      const wasSent = sent.current !== null
      sent.current = null
      stopTimer()
      inFlight.current = false
      setBusy(null)
      setFailed(null)
      if (!wasSent) return
      const done = latest.current.onReturn?.()
      Promise.resolve(done).then(() => {
        // Let the entries draw, then keep the focus from falling to the page: the pressed button, else the item's heading.
        setTimeout(() => {
          if (!mounted.current) return
          const active = document.activeElement
          if (active && active !== document.body) return
          const target = pressed.current?.isConnected ? pressed.current : latest.current.focusFallback?.()
          target?.focus()
        }, 0)
      })
    }
    // The timer came due while the page was hidden: the buttons come back when it is seen again.
    const seen = () => {
      if (document.visibilityState !== 'visible' || !due.current) return
      due.current = false
      inFlight.current = false
      setBusy(null)
    }
    window.addEventListener('pageshow', back)
    document.addEventListener('visibilitychange', seen)
    return () => {
      mounted.current = false
      stopTimer()
      sent.current = null
      window.removeEventListener('pageshow', back)
      document.removeEventListener('visibilitychange', seen)
    }
  }, [])
  // If the browser never left (cancelled) and the page is still in view, the buttons come back.
  const goTo = useCallback((registrationId: string, address: string) => {
    sent.current = { registrationId, address }
    window.location.assign(address)
    stopTimer()
    giveUp.current = setTimeout(() => {
      giveUp.current = null
      if (!mounted.current) return
      if (document.visibilityState === 'hidden') {
        due.current = true
        return
      }
      inFlight.current = false
      setBusy(null)
    }, PAY_NOW_GIVE_UP_MS)
  }, [])
  const start = useCallback((registrationId: string, subject: string) => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(registrationId)
    const active = document.activeElement
    pressed.current = active instanceof HTMLElement && active !== document.body ? active : null
    // The checkout of this entry may still be loading: go to it again, never make a second one (that expires the first).
    if (sent.current && sent.current.registrationId === registrationId) {
      setFailed(null)
      goTo(registrationId, sent.current.address)
      return
    }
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
        goTo(registrationId, address)
      })
      .catch((err: unknown) => {
        inFlight.current = false
        if (!mounted.current) return
        setBusy(null)
        setFailed({ id: registrationId, subject, message: err instanceof Error && err.message ? err.message : PAY_NOW_FAILED })
      })
  }, [goTo])
  // A failure for an entry that no longer owes a payment (paid or withdrawn since) is not offered again.
  const shown = failed && opts.owes && !opts.owes(failed.id) ? null : failed
  return { busy, failed: shown, start }
}
