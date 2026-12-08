// functions/utils/family.ts
//
// Family accounts. A child is a members row whose guardian_id is the parent's
// id; the parent acts for the child (registers, pays, edits bye requests).
// The family size rule itself lives in domain/households/family.ts.
import { FAMILY_MEMBERSHIP_CHILDREN } from '../../domain/households/family'

export { FAMILY_MEMBERSHIP_CHILDREN }

export interface ChildRow {
  id: string
  full_name: string
  uscf_id: string | null
  uscf_rating: number | null
  membership_status: string
  membership_expiry: string | null
  membership_type: string | null
  created_at: string
  uscf_expiration: string | null
  /** The name in two parts (migration 0087), or null while it is not split or the columns are not there yet. */
  first_name: string | null
  last_name: string | null
}

/**
 * A child as the parent's pages read it, picked from the whole row: the row is read with `*` so that a database the
 * first and last name columns of migration 0087 have not reached yet answers it the same, with the parts null.
 */
function childRowOf(row: Record<string, unknown>): ChildRow {
  const text = (key: string) => (typeof row[key] === 'string' ? (row[key] as string) : null)
  return {
    id: String(row.id),
    full_name: String(row.full_name),
    uscf_id: text('uscf_id'),
    uscf_rating: typeof row.uscf_rating === 'number' ? row.uscf_rating : null,
    membership_status: String(row.membership_status),
    membership_expiry: text('membership_expiry'),
    membership_type: text('membership_type'),
    created_at: String(row.created_at),
    uscf_expiration: text('uscf_expiration'),
    first_name: text('first_name'),
    last_name: text('last_name'),
  }
}

export async function listChildren(db: D1Database, guardianId: string): Promise<ChildRow[]> {
  const { results } = await db
    .prepare(
      `SELECT *
         FROM members
        WHERE guardian_id = ?
        ORDER BY created_at ASC, rowid ASC`,
    )
    .bind(guardianId)
    .all<Record<string, unknown>>()
  return (results ?? []).map(childRowOf)
}

/** The acting member may act for `memberId`: it is them, or their child. */
export async function canActFor(
  db: D1Database,
  actingMemberId: string,
  memberId: string,
): Promise<boolean> {
  if (actingMemberId === memberId) return true
  const row = await db
    .prepare('SELECT 1 FROM members WHERE id = ? AND guardian_id = ?')
    .bind(memberId, actingMemberId)
    .first()
  return !!row
}

/**
 * Gives the guardian's family membership to their first N children (in the
 * order they were added): same status, same expiry. Children past the limit
 * are left as they are. Safe to call repeatedly — it only ever copies the
 * guardian's current state, and only while that is an active family
 * membership.
 */
export async function syncFamilyCoverage(db: D1Database, guardianId: string): Promise<void> {
  const guardian = await db
    .prepare('SELECT membership_status, membership_expiry, membership_type FROM members WHERE id = ?')
    .bind(guardianId)
    .first<{ membership_status: string; membership_expiry: string | null; membership_type: string | null }>()
  if (!guardian || guardian.membership_type !== 'family' || guardian.membership_status !== 'active') return

  const children = await listChildren(db, guardianId)
  const covered = children.slice(0, FAMILY_MEMBERSHIP_CHILDREN)
  if (covered.length === 0) return

  await db.batch(
    covered.map((c) =>
      db
        .prepare(
          `UPDATE members
              SET membership_status = 'active', membership_expiry = ?, membership_type = 'family'
            WHERE id = ? AND guardian_id = ?`,
        )
        // Never shorten a child's own longer membership.
        .bind(
          laterDate(c.membership_expiry, guardian.membership_expiry),
          c.id,
          guardianId,
        ),
    ),
  )
}

function laterDate(a: string | null, b: string | null): string | null {
  if (!a) return b
  if (!b) return a
  return a > b ? a : b
}

