// src/components/SecondStepNotice.tsx
//
// Told to a board seat's holder whose session has no second sign-in step, on a page whose private part needs it
// (functions/utils/auth.ts, seatStepMissing): what is missing and where to set it up. Draws nothing once the session
// has the step, or while that is not yet known.
import { Link } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'

import { useAuth } from '@/contexts/auth-context'

export function SecondStepNotice({ what }: { what: string }) {
  const { assuranceLevel } = useAuth()
  if (assuranceLevel === null || assuranceLevel === 'aal2') return null
  return (
    <div role="status" className="mb-6 flex items-start gap-3 rounded-lg border border-lca-gold/50 bg-lca-gold/10 px-4 py-3">
      <ShieldAlert className="mt-0.5 size-5 flex-shrink-0 text-ink" aria-hidden="true" />
      <div className="text-sm text-ink">
        <p className="font-semibold">One more sign-in step is needed to {what}.</p>
        <p className="mt-1">It is a six-digit code from your phone, and setting it up takes about two minutes.</p>
        <Link to="/account/security" className="mt-1 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
          Set up or enter your code
        </Link>
      </div>
    </div>
  )
}
