// src/components/SeatSecondStepNotice.tsx
//
// While the authenticator switch is on (Admin, Site settings): a strip above the page for a board seat's holder or a
// read-only account whose session has no code yet, saying so and where to set it up or enter it. Drawn on every page
// but the sign-in ones, so whichever private page they open, the way through is in front of them. Draws nothing, and
// asks the server nothing, for anyone else.
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'

import { secondStepOpens, switchCovers } from '@/areas/admin/secondStepNeeded'
import { authenticatorSwitchOn } from '@/areas/admin/siteSettingsApi'
import { useAuth } from '@/contexts/auth-context'

export function SeatSecondStepNotice() {
  const { role, seats, assuranceLevel } = useAuth()
  const { pathname } = useLocation()
  const covered = assuranceLevel !== null && assuranceLevel !== 'aal2' && switchCovers(role, seats ?? [])
  const [on, setOn] = useState(false)

  useEffect(() => {
    if (!covered) return
    let current = true
    void authenticatorSwitchOn().then((is) => { if (current) setOn(is) })
    return () => { current = false }
  }, [covered, pathname])

  if (!covered || !on || pathname === '/account/security' || pathname === '/login') return null
  return (
    <div role="status" className="flex items-start gap-3 border-b border-lca-gold bg-lca-gold/10 px-4 py-3">
      <ShieldAlert className="mt-0.5 size-5 flex-shrink-0 text-ink" aria-hidden="true" />
      <div className="text-sm text-ink">
        <p className="font-semibold">You need a code from your phone to {secondStepOpens(role, seats, true)}.</p>
        <p className="mt-1">It takes about two minutes to set up the first time.</p>
        <Link to="/account/security" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
          Set up or enter your code
        </Link>
      </div>
    </div>
  )
}
