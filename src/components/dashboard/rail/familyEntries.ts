// src/components/dashboard/rail/familyEntries.ts
//
// A child's entries for the Family item: those the account lists for that
// child, withdrawn ones left out, the ones to come first (soonest first), then
// the past ones (most recent first).
import type { ApiRegistration } from '@/areas/registration/api'
import type { ApiChild } from '@/lib/api'
import { dayWords, splitRegistrations } from '@/components/dashboard/rail/railWords'
import { centralToday } from '@/components/dashboard/rail/todoRules'

export { centralToday }

export function splitRegistrationsFor(registrations: ReadonlyArray<ApiRegistration>, childId: string, now: Date): ApiRegistration[] {
  const { upcoming, past } = splitRegistrations(registrations.filter((reg) => reg.member_id === childId), now)
  return [...upcoming, ...past]
}

/** The child's US Chess details in the rail's words: "US Chess ID", never the old initials. */
export function usChessLines(child: Pick<ApiChild, 'uscf_id' | 'uscf_rating' | 'uscf_expiration'>, today: string): string[] {
  if (!child.uscf_id) return ['No US Chess ID yet']
  const lines = [`US Chess ID ${child.uscf_id}`, child.uscf_rating !== null && child.uscf_rating !== undefined ? `Rating ${child.uscf_rating}` : 'No rating yet']
  if (child.uscf_expiration) {
    const day = child.uscf_expiration.slice(0, 10)
    lines.push(day >= today ? `US Chess membership until ${dayWords(day)}` : `US Chess membership ended ${dayWords(day)}`)
  }
  return lines
}

