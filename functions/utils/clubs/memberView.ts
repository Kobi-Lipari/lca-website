// functions/utils/clubs/memberView.ts
//
// What the admin club endpoints show of a club's members to the people
// they admit. requireClubView and requireClubRep let in an LCA admin, an
// observer (lca_observer or lca_officer, for reading), the club's own rep,
// and anyone who holds a regional seat that covers the club's region
// (canManageClub in functions/utils/admin/permissions.ts). The first three
// see the club's roster and its officers' emails as before.
//
// A person admitted by the region alone keeps the club's listing, its news
// and its logo, but not its members: no roster (no member's email, US Chess
// ID, rating or membership status) and no officer's email. That rule is the
// answer to choice 1 of the WS09 plan, which keeps the roster and the
// officers' emails with LCA admins and the club's own rep once the clubs'
// regions are filled; the roster and officers tools leave the admin club
// page for everyone later in WS09. permissions.ts is not changed: the
// seat still admits the person, and these endpoints answer them less.

import { isObserver } from '../auth'

/**
 * The 403 the roster endpoint answers a person admitted by the region alone,
 * and the officers endpoint's POST and the removal of an officer answer them
 * only with the club pages off (CLUB_PAGES_ON unset); with it set they are
 * among the keepers of the people who run the club (decision 19).
 */
export const ROSTER_KEPT_BACK = 'A club\'s roster is kept for LCA admins and the club\'s own rep.'

/**
 * True when the member reached a club's endpoint only through a regional
 * seat: not an LCA admin, not an observer and not this club's own rep. Read
 * it only after requireClubView or requireClubRep has admitted the member.
 */
export function admittedByRegionAlone(member: { role: string; club_id: string | null }, clubId: string): boolean {
  if (member.role === 'lca_admin') return false
  if (isObserver(member)) return false
  if (member.role === 'club_rep' && member.club_id === clubId) return false
  return true
}

/** One of the people who run a club, as the keepers' answers give them while CLUB_PAGES_ON is set: never an email. */
export interface ClubPersonRow {
  id: string
  member_id: string
  role: string
  full_name: string
}

/**
 * The people who run a club (decision 19), in the order they were added,
 * read with no email at all: the admin answers give this list in place of
 * the officers while CLUB_PAGES_ON is set (functions/utils/clubs/pages.ts).
 */
export async function listClubPeople(db: D1Database, clubId: string): Promise<ClubPersonRow[]> {
  const { results } = await db
    .prepare(
      `SELECT co.id, co.member_id, co.role, m.full_name
       FROM club_officers co
       JOIN members m ON co.member_id = m.id
       WHERE co.club_id = ?
       ORDER BY co.created_at, co.rowid`,
    )
    .bind(clubId)
    .all<ClubPersonRow>()
  return results ?? []
}

/** The members named as a club's reps, who may edit its page: id and full name alone. */
export async function listClubReps(db: D1Database, clubId: string): Promise<Array<{ member_id: string; full_name: string }>> {
  const { results } = await db
    .prepare(`SELECT id AS member_id, full_name FROM members WHERE club_id = ? AND role = 'club_rep' ORDER BY full_name, id`)
    .bind(clubId)
    .all<{ member_id: string; full_name: string }>()
  return results ?? []
}

/**
 * The people who run a club as its public page may name them: role and full
 * name alone, in the order they were added. A child's profile and a walk-in
 * row are left out, so a row added from a roster before the club pages were
 * on never puts a child's name on a public page (decision 19).
 */
export async function listPublicClubPeople(db: D1Database, clubId: string): Promise<Array<{ role: string; full_name: string }>> {
  const { results } = await db
    .prepare(
      `SELECT co.role, m.full_name FROM club_officers co JOIN members m ON m.id = co.member_id
        WHERE co.club_id = ? AND m.guardian_id IS NULL AND m.role != 'guest' ORDER BY co.created_at, co.rowid`,
    )
    .bind(clubId)
    .all<{ role: string; full_name: string }>()
  return results ?? []
}

/** The officer rows without their email, every other key kept in its order. */
export function officersWithoutEmail<T extends Record<string, unknown>>(rows: T[]): Array<Omit<T, 'email'>> {
  return rows.map((row) => {
    const rest: Record<string, unknown> = { ...row }
    delete rest.email
    return rest as Omit<T, 'email'>
  })
}
