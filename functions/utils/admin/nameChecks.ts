// functions/utils/admin/nameChecks.ts
//
// Admin's "Names to check" (behind nameParts / NAME_PARTS_ON): the list of
// members whose first and last name the rules of domain/members/nameParts.ts
// could only guess, and the step that splits every name stored before the
// parts existed. A name is confirmed or fixed through the admin's name fix,
// PATCH /api/admin/members/[id]/name, with the two parts.
//
// The split step reads the stored names by id, NAMES_SPLIT_PER_REQUEST at a
// time, and splits each that has no parts yet, as storedNameFromLine does
// for any one-line name, and more: a sure split is kept as 'auto' and its
// full name written again from its parts ("Sample, Ava" is kept as "Ava
// Sample"), an unsure one as 'check' with the line as it was. Each write holds only while the row still has no parts and the same
// line, so a name a person saves in the meantime is never overwritten. The
// placeholder of an account made ahead keeps no parts. A run is one line in
// the activity log, with its counts and no name.
import type { MemberRow } from '../../types'
import { NAME_CHECK_PAGE, NAMES_SPLIT_PER_REQUEST, type SplitCounts } from '../../../domain/members/nameCheck'
import { splitName } from '../../../domain/members/nameParts'
import { PAST_MEMBER_NAME } from '../../../domain/members/pastMember'
import type { NameChecksResponse, NamesSplitResponse } from '../../../domain/contracts/members'
import { storedNameFromLine } from './members'

/** The first names to check, by last name, then first name, then id, with the two counts. */
export async function listNameChecks(db: D1Database): Promise<NameChecksResponse> {
  const [counts, rows] = await db.batch([
    db.prepare(
      `SELECT COALESCE(SUM(name_check = 'check'), 0) AS to_check,
              COALESCE(SUM(first_name IS NULL AND last_name IS NULL AND full_name != ?1), 0) AS not_split
         FROM members`,
    ).bind(PAST_MEMBER_NAME),
    db.prepare(
      `SELECT id, full_name, first_name, last_name, email, role
         FROM members
        WHERE name_check = 'check'
        ORDER BY lower(COALESCE(last_name, '')), lower(COALESCE(first_name, '')), id
        LIMIT ?1`,
    ).bind(NAME_CHECK_PAGE),
  ])
  const count = (counts.results?.[0] ?? {}) as { to_check?: number; not_split?: number }
  const members = ((rows.results ?? []) as Array<Pick<MemberRow, 'id' | 'full_name' | 'first_name' | 'last_name' | 'email' | 'role'>>).map((m) => ({
    id: m.id,
    fullName: m.full_name,
    firstName: m.first_name ?? '',
    lastName: m.last_name ?? '',
    email: m.email,
    walkIn: m.role === 'guest',
    doubts: splitName(m.full_name)?.doubts ?? [],
  }))
  return { toCheck: Number(count.to_check ?? 0), notSplit: Number(count.not_split ?? 0), members }
}

/** One request of the split step: the next stored names after `after`, by id, split where they have no parts yet. */
export async function splitStoredNames(db: D1Database, after: string): Promise<NamesSplitResponse> {
  const { results } = await db
    .prepare(
      `SELECT id, full_name FROM members
        WHERE id > ?1 AND first_name IS NULL AND last_name IS NULL
        ORDER BY id
        LIMIT ?2`,
    )
    .bind(after, NAMES_SPLIT_PER_REQUEST)
    .all<{ id: string; full_name: string }>()
  const rows = results ?? []
  const writes: Array<{ check: 'auto' | 'check'; statement: D1PreparedStatement }> = []
  for (const row of rows) {
    const name = storedNameFromLine(row.full_name, { rewriteSure: true })
    if (name.firstName === null || name.lastName === null || (name.nameCheck !== 'auto' && name.nameCheck !== 'check')) continue
    writes.push({
      check: name.nameCheck,
      statement: db
        .prepare(
          `UPDATE members SET full_name = ?1, first_name = ?2, last_name = ?3, name_check = ?4
            WHERE id = ?5 AND first_name IS NULL AND last_name IS NULL AND full_name = ?6`,
        )
        .bind(name.fullName, name.firstName, name.lastName, name.nameCheck, row.id, row.full_name),
    })
  }
  const counts: SplitCounts = { sure: 0, toCheck: 0 }
  if (writes.length > 0) {
    const done = await db.batch(writes.map((w) => w.statement))
    done.forEach((result, i) => {
      if ((result.meta?.changes ?? 0) !== 1) return
      if (writes[i].check === 'auto') counts.sure++
      else counts.toCheck++
    })
  }
  const next = rows.length === NAMES_SPLIT_PER_REQUEST ? rows[rows.length - 1].id : null
  return { ...counts, next }
}

/** The one line of a run of the split step in the activity log, made at its first request; ids come from the admin and the run. */
export function splitLineId(actorId: string, runId: string): string {
  return `aud-names-${actorId}-${runId}`
}

/** What the activity page shows in the line's target column, in place of a member: no name, ever. */
export const SPLIT_LINE_LABEL = 'Member names'

/** Adds one request's counts to its run's one line in the activity log. A failed write is logged and never fails the step. */
export async function recordSplitCounts(db: D1Database, actor: MemberRow, runId: string, counts: SplitCounts): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_member_id, target_label, detail)
         VALUES (?, ?, ?, 'names_split', NULL, ?, ?)
         ON CONFLICT(id) DO UPDATE SET detail = json_set(admin_audit_log.detail,
           '$.sure', coalesce(json_extract(admin_audit_log.detail, '$.sure'), 0) + json_extract(excluded.detail, '$.sure'),
           '$.toCheck', coalesce(json_extract(admin_audit_log.detail, '$.toCheck'), 0) + json_extract(excluded.detail, '$.toCheck'))`,
      )
      .bind(splitLineId(actor.id, runId), actor.id, actor.email, SPLIT_LINE_LABEL, JSON.stringify({ sure: counts.sure, toCheck: counts.toCheck }))
      .run()
  } catch (err) {
    console.warn(`admin audit write failed (names_split): ${err instanceof Error ? err.name : 'unknown'}`)
  }
}
