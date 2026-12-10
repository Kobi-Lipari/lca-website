// src/hooks/useManagesLiveEvent.ts
//
// Whether the viewer manages one event, for the manager-only items of the live
// pages: the US Chess rating report in the Download menu, the rating report
// checklist, and the final report sheet. One rule for the standings page, the
// print page and the print kit.
//
// An LCA admin, a view-only admin and anyone assigned to direct the event
// manage it at once. Anyone else who is signed in is asked through the same check
// the manage page uses (useManagesEvent): a club rep manages only the events of
// their own club and a regional representative those of their region, which
// the server alone knows. Someone signed out, or a guest, does not manage.
import { isViewOnlyAdmin } from '@/areas/admin/roles'
import { useManagesEvent } from '@/areas/clubs/useManagesEvent'
import { useAuth } from '@/contexts/auth-context'

export type ManagerRole = Parameters<typeof isViewOnlyAdmin>[0]

/** The answer that needs no question: true for an admin and an assigned director, false for most others, null when the server must say. */
export function managesWithoutAsking(role: ManagerRole, tournamentId: string, directedTournamentIds: readonly string[]): boolean | null {
  if (role === 'lca_admin' || isViewOnlyAdmin(role)) return true
  if (directedTournamentIds.includes(tournamentId)) return true
  // Anyone else signed in, a club rep or a regional representative among them, is asked of the server, which alone
  // knows who manages which event; someone signed out or a guest never does.
  if (!role || role === 'guest') return false
  return null
}

export function useManagesLiveEvent(tournamentId: string | undefined): boolean {
  const { role, directedTournamentIds, member } = useAuth()
  const quick = tournamentId ? managesWithoutAsking(role, tournamentId, directedTournamentIds) : false
  const asked = useManagesEvent(quick === null, tournamentId, member?.id)
  return quick ?? asked.manages
}
