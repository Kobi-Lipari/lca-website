// src/hooks/useManagesLiveEvent.ts
//
// Whether the viewer manages one event, for the manager-only items of the live
// pages: the US Chess rating report in the Download menu, the rating report
// checklist, and the final report sheet. One rule for the standings page, the
// print page and the print kit.
//
// An LCA admin, a view-only admin and anyone assigned to direct the event
// manage it at once. A club rep manages only the events of their own club, which
// the server alone knows, so a club rep is asked about it through the same
// check the manage page uses (useManagesEvent); anyone else does not manage.
import { isViewOnlyAdmin } from '@/areas/admin/roles'
import { useManagesEvent } from '@/areas/clubs/useManagesEvent'
import { useAuth } from '@/contexts/auth-context'

export type ManagerRole = Parameters<typeof isViewOnlyAdmin>[0]

/** The answer that needs no question: true for an admin and an assigned director, false for most others, null when the server must say. */
export function managesWithoutAsking(role: ManagerRole, tournamentId: string, directedTournamentIds: readonly string[]): boolean | null {
  if (role === 'lca_admin' || isViewOnlyAdmin(role)) return true
  if (directedTournamentIds.includes(tournamentId)) return true
  if (role === 'club_rep') return null
  return false
}

export function useManagesLiveEvent(tournamentId: string | undefined): boolean {
  const { role, directedTournamentIds, member } = useAuth()
  const quick = tournamentId ? managesWithoutAsking(role, tournamentId, directedTournamentIds) : false
  const asked = useManagesEvent(quick === null, tournamentId, member?.id)
  return quick ?? asked.manages
}
