import type { ReactNode } from 'react'
import { Navigate, useLocation, useParams } from 'react-router-dom'

import { useAuth } from '@/contexts/auth-context'
import { MediaManagerAnswerContext } from '@/areas/admin/mediaManagerAnswer'
import { canManageClub, holdsMailArchiveSeat, holdsMoneySeat, holdsPresidentSeat, holdsScholasticSeat, holdsSitePhotosSeat, holdsSponsorSeat, isViewOnlyAdmin, keepsAnyClub, toolsHomeFor, type MemberRole } from '@/areas/admin/roles'
import { useMediaManager } from '@/areas/admin/useMediaManager'
import { regionEventsOn } from '@/areas/clubs/switches'
import { useManagesEvent } from '@/areas/clubs/useManagesEvent'
import { FEATURES } from '@/lib/features'
import { FINISH_PROFILE_PATH, profileStep } from '@/components/auth/profileStep'
import { PagePlaceholder } from '@/components/layout/PagePlaceholder'

interface RoleProtectedRouteProps {
  children: ReactNode
  roles?: MemberRole[]
  requireClubMatch?: boolean
  /**
   * Lets in only a person who may open this event's manage page. With
   * regionEvents on, a person the rules below leave out is let in when the
   * server says they manage the event (useManagesEvent), as a regional
   * representative runs the club events of their region whatever their role
   * (WS09 step 19); while that answer is on the way the route shows its
   * loading line. With regionEvents off nothing is asked and the rules are
   * as before.
   */
  requireTournamentAccess?: boolean
  /**
   * On a role mismatch, send the person to their own tools page (workspace
   * for reps/directors/auditors) rather than the dashboard.
   */
  fallbackToToolsHome?: boolean
  /** Also let in anyone assigned to direct at least one event. */
  allowDirectors?: boolean
  /**
   * With mailLists on, also let in the media manager (WS16 step 6), a member
   * whose role the roles list does not hold, when the server says they hold
   * the Media manager seat, and hand the page inside the answer it was let in
   * on. While that answer is on the way the route shows its loading line, as
   * while a session loads. An LCA officer or LCA Observer who holds a seat,
   * whom the roles list lets in, is asked too (checkpoint M's review) and
   * handed the answer when it comes, never waiting on it. With mailLists off
   * this changes nothing and nothing is asked. Whatever the switch, the
   * President seat's holder is let in too, without waiting on the answer:
   * they send Group email whatever their role.
   */
  allowMediaManager?: boolean
  /**
   * Also lets in the holder of the President seat or the Secretary-Treasurer seat, whatever their role, as the mail archive's routes do
   * (mailArchive). The server reads the seat again at each request and decides.
   */
  allowMailArchive?: boolean
  /** Also lets in the holders of the President and Secretary-Treasurer seats, whatever their role, for the Money page. The server decides. */
  allowMoneySeat?: boolean
  /**
   * Also lets in the holder of the President seat or the Media manager seat, whatever their role, as the sponsors' routes do
   * (sponsors). The server reads the seat again at each request and decides.
   */
  allowSponsorSeats?: boolean
  /**
   * Let in the holder of the President seat or the Media manager seat whatever their role, for Site photos (sitePhotos). The
   * server reads the seat again at each request and decides.
   */
  allowSitePhotos?: boolean
  /**
   * Lets in only a person who keeps a club: an LCA admin, a club's rep who
   * has a club, or a member whose regional seat covers a club, as
   * canManageClub admits them. The route's address names the club by its
   * page address, which the sign-in does not load, so the page itself checks
   * the club it is answered against the same rule, and the server decides
   * (WS09 step 9).
   */
  keepsAClub?: boolean
  /**
   * Lets in only a holder of an active regional seat, whatever their role,
   * or an LCA admin, as the server's My region does: the seats the sign-in
   * loads from GET /api/board/my-seats are each held now on an active seat,
   * so one of the regional representative's kind is the server's rule. A
   * guest is let in by no seat. The server decides, and the page says its
   * refusal in words (WS09 step 11).
   */
  requireSeat?: boolean
}

/** What the route shows while a session, or the media manager's answer, is on the way. */
function StillLoading() {
  if (FEATURES.loadingShapes) return <PagePlaceholder />
  return (
    <div className="mx-auto flex max-w-6xl items-center justify-center px-4 sm:px-6 py-24">
      <p className="text-muted-foreground">Loading...</p>
    </div>
  )
}

function canAccessTournament(
  role: MemberRole,
  tournamentId: string,
  directedTournamentIds: string[],
): boolean {
  if (role === 'lca_admin' || isViewOnlyAdmin(role)) return true
  // Anyone assigned to direct this event, whatever their role.
  if (directedTournamentIds.includes(tournamentId)) return true
  if (role === 'club_rep') return true
  return false
}

/** An LCA admin, or a member other than a guest who holds an active regional seat: the rule of GET /api/workspace/region. */
function holdsRegionalSeat(role: MemberRole, accountRole: string | null | undefined, seats: ReadonlyArray<{ category: string }>): boolean {
  if (role === 'lca_admin') return true
  if (accountRole === 'guest') return false
  return seats.some((seat) => seat.category === 'regional_rep')
}

export function RoleProtectedRoute({
  children,
  roles,
  requireClubMatch,
  requireTournamentAccess,
  fallbackToToolsHome,
  allowDirectors,
  allowMediaManager,
  allowMailArchive,
  allowSponsorSeats,
  allowSitePhotos,
  allowMoneySeat,
  keepsAClub,
  requireSeat,
}: RoleProtectedRouteProps) {
  const {
    user,
    role,
    member,
    loading,
    memberLoading,
    directedTournamentIds,
    managedClubs,
    seats,
    mfaRequired,
    impersonating,
  } = useAuth()
  const location = useLocation()
  const { id } = useParams<{ id: string }>()
  // Asked only with mailLists on, for a route that lets the media manager in, and for a signed-in member whose role
  // Admin does not let in or an LCA officer who holds a seat; called ahead of every return below, so on every draw.
  const mediaManager = useMediaManager(!!allowMediaManager)
  // With regionEvents on, a signed-in member, never a guest, whom the event's rules below leave out is asked about on the
  // server; called ahead of every return below, so on every draw. With it off nothing is asked.
  const tournamentRefused = !!requireTournamentAccess && !!id && !canAccessTournament(role, id, directedTournamentIds)
  const rolesRefused = !!roles && !roles.includes(role) && !(allowDirectors && directedTournamentIds.length > 0)
  const askManager = regionEventsOn() && !!requireTournamentAccess && !!id && !!user && !loading && !memberLoading &&
    !!member && member.role !== 'guest' && (tournamentRefused || rolesRefused)
  const eventManager = useManagesEvent(askManager, id, member?.id)
  const letInAsManager = askManager && eventManager.manages

  if (loading || memberLoading) {
    return <StillLoading />
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}${location.hash}` }} />
  }

  // "Finish your profile" (memberImport): the same check as ProtectedRoute's, before any rule of the role.
  if (profileStep({ member, memberLoading, impersonating }) === 'finish') {
    return <Navigate to={FINISH_PROFILE_PATH} replace state={{ from: `${location.pathname}${location.search}` }} />
  }

  const regionalClubIds = managedClubs.map((c) => c.id)
  if (requireClubMatch && id && !isViewOnlyAdmin(role) && !canManageClub(role, member?.club_id, id, regionalClubIds)) {
    return <Navigate to="/dashboard" replace />
  }

  if (keepsAClub && !keepsAnyClub(role, member?.club_id, regionalClubIds)) {
    return <Navigate to="/dashboard" replace />
  }

  if (requireSeat && !holdsRegionalSeat(role, member?.role, seats)) {
    return <Navigate to="/dashboard" replace />
  }

  if (
    requireTournamentAccess &&
    id &&
    !canAccessTournament(role, id, directedTournamentIds)
  ) {
    if (askManager && eventManager.asking) return <StillLoading />
    if (!letInAsManager) return <Navigate to="/dashboard" replace />
  }

  const isDirector = directedTournamentIds.length > 0
  // The President seat's holder sends Group email whatever their role, so a route that lets the media manager in lets
  // them in too; the server reads the seat again at each request.
  const letInAsPresident = !!allowMediaManager && holdsPresidentSeat(seats)
  const letInAsArchiveSeat = (!!allowMailArchive && holdsMailArchiveSeat(seats)) || (!!allowSponsorSeats && holdsSponsorSeat(seats))
  const letInAsPhotosSeat = !!allowSitePhotos && holdsSitePhotosSeat(seats)
  // Where a director is let in, so is the Scholastic Director seat's holder, who may not direct an event yet; an
  // event's own page still asks for that event (requireTournamentAccess, above).
  const letInAsScholastic = !!allowDirectors && holdsScholasticSeat(seats ?? [])
  const letInAsMoneySeat = !!allowMoneySeat && holdsMoneySeat(seats)
  if (roles && !roles.includes(role) && !letInAsMoneySeat && !(allowDirectors && isDirector) && !letInAsScholastic && !letInAsManager && !letInAsPresident && !letInAsArchiveSeat && !letInAsPhotosSeat) {
    if (askManager && eventManager.asking) return <StillLoading />
    // The media manager is let in by the server's answer, never by a guess: until it comes, nothing of the page is drawn
    // and nobody is sent away, and anyone it does not name is sent where today's rule sends them.
    if (allowMediaManager && FEATURES.mailLists && mediaManager.asking) return <StillLoading />
    if (!(allowMediaManager && FEATURES.mailLists && mediaManager.mediaManager)) {
      return <Navigate to={fallbackToToolsHome ? toolsHomeFor(role) : '/dashboard'} replace />
    }
  }

  // Admin endpoints refuse a password-only session, so send them to set up
  // their second factor rather than into a page that will only 403.
  if (mfaRequired) {
    return <Navigate to="/account/security" replace />
  }

  if (!allowMediaManager || !FEATURES.mailLists) return children
  return <MediaManagerAnswerContext.Provider value={mediaManager}>{children}</MediaManagerAnswerContext.Provider>
}
