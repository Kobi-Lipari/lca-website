// functions/utils/membership/renewal.ts
//
// The year a membership payment adds, from the day it was paid on. Used by the renewal itself (membershipActivation.ts)
// and when a refunded payment is taken out and the ones after it are added on again (membershipTerms.ts).

/** A membership as a member's row holds it. */
export interface MembershipState {
  status: string
  expiry: string | null
  type: string | null
}

/** A year on from whichever is later: `day`, or the expiry already held. A date that cannot be read counts as none. */
export function renewedFrom(currentExpiry: string | null | undefined, day: string): string {
  const from = new Date(`${day}T00:00:00Z`)

  if (currentExpiry) {
    const existing = new Date(`${currentExpiry}T00:00:00Z`)
    if (!Number.isNaN(existing.getTime()) && existing > from) {
      existing.setUTCFullYear(existing.getUTCFullYear() + 1)
      return existing.toISOString().slice(0, 10)
    }
  }

  from.setUTCFullYear(from.getUTCFullYear() + 1)
  return from.toISOString().slice(0, 10)
}
