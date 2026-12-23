// src/areas/registration/components/HouseholdRegisterLinks.tsx
//
// The event page's Register and Register my family controls while householdCheckout is on: both open the household
// checkout, where the person picks who is playing. Someone who is already entered gets the family one alone, to add the
// rest of the household. With the switch off the page keeps today's form and family panel, and a full event keeps
// today's form either way, since that is where the waitlist is joined.
import { Link } from 'react-router-dom'

const BUTTON = 'inline-flex min-h-11 w-full items-center justify-center rounded-lg px-4 text-sm font-medium'

export function HouseholdRegisterLinks({ tournamentId, signedIn, familyOnly = false }: { tournamentId: string; signedIn: boolean; familyOnly?: boolean }) {
  const to = `/tournaments/${encodeURIComponent(tournamentId)}/register`
  return (
    <div className="mt-5 space-y-3">
      {!familyOnly && <Link to={to} className={`${BUTTON} bg-primary text-primary-foreground`}>Register</Link>}
      <Link to={to} className={`${BUTTON} border`}>Register my family</Link>
      {!signedIn && <p className="text-center text-xs text-muted-foreground">You&rsquo;ll be asked to log in or create an account.</p>}
    </div>
  )
}
