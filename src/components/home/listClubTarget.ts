// src/components/home/listClubTarget.ts
//
// Where "List or update your club" goes. A signed-in club keeper (clubKeepers
// on) goes straight to the club's own editor; everyone else goes to the
// contact form, as the navigation model has it. The keeper rule is the one
// the editor's own route uses (keepsAnyClub), read from what the session
// already holds.
import { keepsAnyClub, type MemberRole } from '@/areas/admin/roles'
import { FEATURES, type Features } from '@/lib/features'
import { navEntry } from '@/lib/nav'

/** The editor's address before the club's name or id. The navigation model has no entry for it: it takes a club. */
const YOUR_CLUB = '/my/club'

/** What the session holds, as AuthContext gives it. */
export interface ListClubSession {
  role: MemberRole
  member: { club_id: string | null } | null
  managedClubs: ReadonlyArray<{ id: string }>
}

/**
 * The address for the link.
 * - A club's rep with a club, or a region representative who covers exactly one club: that club's editor.
 * - A representative who covers several clubs: My LCA's list of them, since no one club is theirs.
 * - Anyone else, an LCA admin included, or with clubKeepers off: the contact form.
 */
export function listClubTarget(session: ListClubSession | null, features: Features = FEATURES): string {
  const form = navEntry('listClub').href ?? '/contact'
  if (!features.clubKeepers || !session || !session.member) return form
  const regional = session.managedClubs.map((c) => c.id)
  if (!keepsAnyClub(session.role, session.member.club_id, regional) || session.role === 'lca_admin') return form
  if (session.role === 'club_rep' && session.member.club_id) return `${YOUR_CLUB}/${encodeURIComponent(session.member.club_id)}`
  if (regional.length === 1) return `${YOUR_CLUB}/${encodeURIComponent(regional[0])}`
  return navEntry('myRegionClubs').href ?? form
}
