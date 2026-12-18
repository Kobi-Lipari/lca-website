// src/components/DonateOnAddress.tsx
//
// The Donate dialog opened by the address /?donate=1, where /donate and /give go while the Give page is off
// (newMembership). Nothing is drawn, and nothing fetched, for any other address. The dialog's code is fetched when the
// address asks for it, as the header's own is, and if it cannot be had the header's notice says so.
import { lazy, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { OnDemand } from '@/components/layout/OnDemand'

const DonateFromAddress = lazy(() => import('@/components/DonateButton').then((m) => ({ default: m.DonateFromAddress })))

/** The query that asks for the dialog. The same word as DONATE_QUERY in src/components/DonateButton.tsx, which is not imported here so its code stays lazy. */
export const DONATE_QUERY = 'donate'

export function DonateOnAddress() {
  const { pathname, search } = useLocation()
  const [failed, setFailed] = useState(false)
  const asked = pathname === '/' && new URLSearchParams(search).get(DONATE_QUERY) === '1'
  if (!asked || failed) return null
  return (
    <OnDemand notice="The donation form could not be loaded. Reload the page to try again." onFailed={() => setFailed(true)} tries={1}>
      <DonateFromAddress />
    </OnDemand>
  )
}
