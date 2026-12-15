// src/components/DonateFromAddress.tsx
//
// The donation dialog opened by an address: /donate sends a visitor to the home page as /?donate=1 (with newMembership
// off; with it on /donate goes to the Give page), and this opens the same dialog the Donate buttons open, once, over
// the home page. Closing the dialog takes ?donate=1 out of the address, so a refresh or Back does not open it again.
// It is drawn once, by App, and fetches the dialog's code only when the address asks for it.
import { lazy, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { OnDemand } from '@/components/layout/OnDemand'

const DonateDialog = lazy(() => import('@/components/DonateButton').then((m) => ({ default: m.DonateDialog })))

/** The query that asks for the dialog. */
export const DONATE_QUERY = 'donate'

/** Whether an address's query asks for the donation dialog. */
export function asksForDonate(search: string): boolean {
  return new URLSearchParams(search).get(DONATE_QUERY) === '1'
}

export function DonateFromAddress() {
  const { pathname, search, hash } = useLocation()
  const navigate = useNavigate()
  const asked = pathname === '/' && asksForDonate(search)
  // Once asked for, the dialog stays drawn (closed) so its exit is not cut short; it opens again if asked for again.
  const [drawn, setDrawn] = useState(false)
  const [tries, setTries] = useState(0)
  const [seen, setSeen] = useState(false)
  if (asked !== seen) {
    setSeen(asked)
    if (asked) {
      setDrawn(true)
      setTries((n) => n + 1)
    }
  }
  if (!drawn) return null

  function close() {
    const params = new URLSearchParams(search)
    params.delete(DONATE_QUERY)
    const rest = params.toString()
    navigate({ pathname, search: rest ? `?${rest}` : '', hash }, { replace: true })
  }

  return (
    <OnDemand notice="The donation form could not be loaded. Reload the page to try again." onFailed={close} returnFocus={() => null} tries={tries}>
      <DonateDialog open={asked} onOpenChange={(open) => { if (!open) close() }} returnFocus={() => document.getElementById('main-content') ?? document.querySelector('main')} />
    </OnDemand>
  )
}
