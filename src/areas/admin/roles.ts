import { MEDIA_MANAGER_NEEDS_SECOND_FACTOR, PRESIDENT_NEEDS_SECOND_FACTOR } from '@domain/mail/senders'
import { FEATURES } from '@/lib/features'

/** Least to most privileged; the admin panel offers them in this order. */
export type MemberRole =
  | 'member'
  | 'lca_auditor'
  | 'lca_officer'
  | 'lca_observer'
  | 'club_rep'
  | 'tournament_director'
  | 'lca_admin'

export const MEMBER_ROLES: MemberRole[] = [
  'member',
  'lca_auditor',
  'lca_officer',
  'lca_observer',
  'club_rep',
  'tournament_director',
  'lca_admin',
]

/** The roles offered for a new choice: LCA Officer is retired, and is shown only on an account that already has it. */
export function offeredRoles(current?: MemberRole): MemberRole[] {
  return MEMBER_ROLES.filter((role) => role !== 'lca_officer' || current === 'lca_officer')
}

export const ROLE_LABELS: Record<MemberRole, string> = {
  member: 'Member',
  lca_auditor: 'LCA Auditor',
  lca_officer: 'LCA Officer',
  lca_observer: 'LCA Observer',
  club_rep: 'Club Representative',
  // With standingDirectors on, the role is named for what it is (D20). A
  // getter, so the switch is read each time a page draws the label.
  get tournament_director() {
    return FEATURES.standingDirectors ? 'Standing director' : 'Tournament Director'
  },
  lca_admin: 'LCA Admin',
}

/**
 * The one line on what the standing director role allows (D20, Q4), drawn
 * beside the role choice on the Members page while standingDirectors is on.
 */
export const STANDING_DIRECTOR_LINE =
  'A standing director creates and runs their own LCA-run tournaments here. An LCA admin grants the role on the Members page.'

export function isMemberRole(value: string | undefined | null): value is MemberRole {
  return !!value && MEMBER_ROLES.includes(value as MemberRole)
}

export function resolveRole(
  memberRole?: string | null,
  metadataRole?: string | null,
): MemberRole {
  if (isMemberRole(memberRole)) return memberRole
  if (isMemberRole(metadataRole)) return metadataRole
  return 'member'
}

/**
 * lca_observer and lca_officer see the admin panel and change nothing. Group
 * email is for an LCA admin and the President seat's holder
 * (holdsPresidentSeat below), and the newsletter for the media manager too.
 * Mirrors OBSERVER_ROLES in functions/utils/auth.ts.
 */
export const OBSERVER_ROLES: MemberRole[] = ['lca_observer', 'lca_officer']

/** Roles that open the admin panel. Observers and officers see it view-only. */
export const ADMIN_PANEL_ROLES: MemberRole[] = ['lca_admin', ...OBSERVER_ROLES]

export function canAccessAdmin(role: MemberRole): boolean {
  return ADMIN_PANEL_ROLES.includes(role)
}

/** Sees everything an admin sees; can't change anything except a few tools. */
export function isViewOnlyAdmin(role: MemberRole): boolean {
  return OBSERVER_ROLES.includes(role)
}

/** Emailing a tournament's entrants. */
export function canUseMailing(role: MemberRole): boolean {
  return role === 'lca_admin'
}

/**
 * Whether the session's seats include the President seat, by its slug, as
 * the server's mail guards read it (functions/utils/admin/presidentSeat.ts):
 * its holder sends Group email and the newsletter whatever their role. The
 * server reads the seat again at each request, so this only draws the page.
 */
export function holdsPresidentSeat(seats: ReadonlyArray<{ slug: string }>): boolean {
  return seats.some((s) => s.slug === 'president')
}

/**
 * Whether the session's seats include the Scholastic Director seat: its holder creates and runs LCA scholastic events
 * from the Workspace, free ones for now. The server reads the seat again at each request, so this only draws the page.
 */
export function holdsScholasticSeat(seats: ReadonlyArray<{ slug: string }>): boolean {
  return seats.some((s) => s.slug === 'scholastic-director')
}

/**
 * Whether the session's seats include the President seat or the Secretary-Treasurer seat, by their slugs, as the server's guard for
 * the mail archive reads them (functions/utils/admin/mailArchiveSeats.ts): with an LCA admin, they are the people who may read
 * it, whatever their role. The server reads the seats again at each request, so this only draws the page and its links.
 */
export function holdsMailArchiveSeat(seats: ReadonlyArray<{ slug: string }>): boolean {
  return seats.some((s) => s.slug === 'president' || s.slug === 'secretary-treasurer' || s.slug === 'treasurer')
}

/**
 * Whether the session's seats include the President seat or the Secretary-Treasurer seat, as the server's guard for the Money
 * page reads them (functions/utils/admin/moneySeat.ts): with an LCA admin, their holders may read the payment records, whatever their role.
 * The server reads the seat again at each request, so this only draws the page and its link.
 */
export function holdsMoneySeat(seats: ReadonlyArray<{ slug: string }>): boolean {
  return seats.some((s) => s.slug === 'president' || s.slug === 'secretary-treasurer')
}

/**
 * Whether the session's seats include the President seat or the Media manager seat, by their slugs, as the server's guard for
 * managing the sponsors reads them (requireSponsorManager in functions/utils/auth.ts): with an LCA admin, they are the people who
 * may manage the sponsors, whatever their role. The server reads the seats again at each request, so this only draws the page
 * and its links.
 */
export function holdsSponsorSeat(seats: ReadonlyArray<{ slug: string }>): boolean {
  return seats.some((s) => s.slug === 'president' || s.slug === 'media-manager')
}

/**
 * Whether the session's seats include the President seat or the Media manager seat, by their slugs, as the server's guard for
 * the site's photos reads them (functions/utils/admin/sitePhotoSeats.ts): with an LCA admin, they are the people who may
 * manage them, whatever their role. The server reads the seats again at each request, so this only draws the page and its links.
 */
export function holdsSitePhotosSeat(seats: ReadonlyArray<{ slug: string }>): boolean {
  return seats.some((s) => s.slug === 'president' || s.slug === 'media-manager')
}

/** Whether the President seat's holder may call the mail endpoints in this session: always while PRESIDENT_NEEDS_SECOND_FACTOR is unset, as it ships; with a second factor while it is set. */
export function presidentMayCall(assuranceLevel: string | null): boolean {
  return !PRESIDENT_NEEDS_SECOND_FACTOR || assuranceLevel === 'aal2'
}

/**
 * Whether the media manager may call the newsletter's endpoints in this
 * session: always while MEDIA_MANAGER_NEEDS_SECOND_FACTOR is unset, as it
 * ships; while it is set, only when GET /api/me/media-manager answered that
 * the session has a second factor.
 */
export function mediaManagerMayCall(secondFactor: boolean): boolean {
  return !MEDIA_MANAGER_NEEDS_SECOND_FACTOR || secondFactor
}

/** Whether the session's seats include the Secretary - Treasurer seat, as the server reads it (functions/utils/admin/seatRights.ts). */
export function holdsSecretaryTreasurerSeat(seats: ReadonlyArray<{ slug: string }>): boolean {
  return seats.some((s) => s.slug === 'secretary-treasurer' || s.slug === 'treasurer')
}

/**
 * Adding, editing and removing bylaws, rules, minutes and treasurer's reports: an LCA admin, the President and the
 * Secretary - Treasurer. The server decides again at each save.
 */
export function canEditGovernance(role: MemberRole, seats: ReadonlyArray<{ slug: string }> = []): boolean {
  return role === 'lca_admin' || holdsPresidentSeat(seats) || holdsSecretaryTreasurerSeat(seats)
}

/**
 * A club's management page. `regionalClubIds` are the clubs this member
 * manages as a regional representative (from their board seat).
 */
export function canManageClub(
  role: MemberRole,
  memberClubId: string | null | undefined,
  clubId: string,
  regionalClubIds: string[] = [],
): boolean {
  if (role === 'lca_admin') return true
  if (role === 'club_rep' && memberClubId === clubId) return true
  return regionalClubIds.includes(clubId)
}

/**
 * Whether canManageClub admits this member to any club at all: an LCA
 * admin, a club's rep who has a club, or a member whose regional seat covers
 * a club. Your club's page asks it before it knows which club its address
 * names, then asks canManageClub of the club it is answered.
 */
export function keepsAnyClub(
  role: MemberRole,
  memberClubId: string | null | undefined,
  regionalClubIds: string[] = [],
): boolean {
  if (role === 'lca_admin') return true
  if (role === 'club_rep' && !!memberClubId) return true
  return regionalClubIds.length > 0
}

/** Roles that get the club/event workspace rather than the admin panel. */
export const WORKSPACE_ROLES: MemberRole[] = ['lca_auditor', 'club_rep', 'tournament_director']

/**
 * Where "back to my tools" should go for this role: admins have the admin
 * panel, reps/directors/auditors have the workspace, everyone else the
 * dashboard. `section` picks the tournaments view in either.
 */
export function toolsHomeFor(role: MemberRole, section?: 'tournaments'): string {
  if (canAccessAdmin(role)) return section ? `/admin/${section}` : '/admin'
  if (WORKSPACE_ROLES.includes(role)) return section ? '/workspace?tab=events' : '/workspace'
  return '/dashboard'
}

/**
 * The "Your club" and "My region" links, for the person who has them: the
 * phone's Menu and the top of My LCA draw them. A club's rep has their club;
 * a holder of a regional seat, on an account that is not a guest's, has
 * their region while clubKeepers is on, as My region's guard reads it.
 */
export function myPlaceLinks(
  person: { role: MemberRole; accountRole: string | null | undefined; clubId: string | null | undefined; seats: ReadonlyArray<{ category: string }> },
  keepers: boolean = FEATURES.clubKeepers,
): Array<{ label: string; href: string }> {
  const links: Array<{ label: string; href: string }> = []
  if (person.role === 'club_rep' && person.clubId) {
    links.push({ label: 'Your club', href: keepers ? `/my/club/${person.clubId}` : `/admin/clubs/${person.clubId}` })
  }
  if (keepers && person.accountRole !== 'guest' && person.seats.some((s) => s.category === 'regional_rep')) {
    links.push({ label: 'My region', href: '/workspace/region' })
  }
  return links
}
