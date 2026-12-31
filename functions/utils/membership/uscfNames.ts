// functions/utils/membership/uscfNames.ts
//
// Admin's "US Chess names": when a US Chess ID is saved on a profile, the name US Chess has for it is read and kept beside
// the member's own (uscf_name_checks, migration 0117), and an LCA admin sees the ones that do not go together
// (domain/members/uscfName.ts). Nothing here refuses or changes a profile.
//
// - noteSavedId, as an ID is saved: a row that waits for the name.
// - noteUscfName, with US Chess's answer: the lookup right after the save, or, when that one did not answer, the nightly
//   rating run (ratingSnapshots.ts), which reads the same record. A name that goes with the member's is not kept.
// - listUscfNames and markUscfNameFine, for the admin's list. A row is shown while the member still holds that ID and the
//   names still differ, so one that is mended leaves the list by itself. One marked as fine stays so for that ID.
//
// The first two never throw: a save is never undone or refused by them, and a database without the table goes on as before.
import { sameNameAsUscf } from '../../../domain/members/uscfName'

/** One row of the list; the answer's contract is uscfNamesResponseSchema (domain/contracts/members.ts). */
interface ListedName {
  id: string
  fullName: string
  email: string
  uscfId: string
  uscfName: string | null
  savedAt: string
  guardian: string | null
}

/** The most rows the list shows. */
export const USCF_NAMES_SHOWN = 100

function said(what: string, err: unknown): void {
  console.warn(`US Chess names: ${what} (${err instanceof Error ? err.name : typeof err})`)
}

/** An ID saved on a member's profile: its name waits to be read. An ID an admin found fine for this member stays so. */
export async function noteSavedId(db: D1Database, memberId: string, uscfId: string): Promise<void> {
  try {
    await db.prepare(
      `INSERT INTO uscf_name_checks (member_id, uscf_id, state) VALUES (?1, ?2, 'waiting')
       ON CONFLICT (member_id) DO UPDATE SET uscf_id = excluded.uscf_id, uscf_name = NULL, state = 'waiting', saved_at = datetime('now'), marked_by = NULL
        WHERE uscf_name_checks.uscf_id <> excluded.uscf_id OR uscf_name_checks.state <> 'fine'`,
    ).bind(memberId, uscfId).run()
  } catch (err) {
    said('a saved ID was not noted', err)
  }
}

/** US Chess's answers for some members, by their ID; `name` null for an ID US Chess does not know. Only a waiting row is written. */
export async function noteUscfNames(db: D1Database, answers: ReadonlyArray<{ memberId: string; uscfId: string; name: string | null }>): Promise<void> {
  if (answers.length === 0) return
  try {
    const { results } = await db.prepare(
      `SELECT c.member_id, c.uscf_id, m.full_name FROM uscf_name_checks c JOIN members m ON m.id = c.member_id
        WHERE c.state = 'waiting' AND c.member_id IN (SELECT value FROM json_each(?))`,
    ).bind(JSON.stringify(answers.map((a) => a.memberId))).all<{ member_id: string; uscf_id: string; full_name: string }>()
    const writes: D1PreparedStatement[] = []
    for (const row of results ?? []) {
      const answer = answers.find((a) => a.memberId === row.member_id && a.uscfId === row.uscf_id)
      if (!answer) continue
      const same = answer.name !== null && sameNameAsUscf(row.full_name, answer.name)
      writes.push(same
        ? db.prepare("DELETE FROM uscf_name_checks WHERE member_id = ? AND uscf_id = ? AND state = 'waiting'").bind(row.member_id, row.uscf_id)
        : db.prepare("UPDATE uscf_name_checks SET uscf_name = ?, state = 'differs' WHERE member_id = ? AND uscf_id = ? AND state = 'waiting'").bind(answer.name, row.member_id, row.uscf_id))
    }
    if (writes.length > 0) await db.batch(writes)
  } catch (err) {
    said('a name was not compared', err)
  }
}

/** The members whose name and US Chess name do not go together, the latest saved first. */
export async function listUscfNames(db: D1Database): Promise<{ total: number; members: ListedName[] }> {
  const { results } = await db.prepare(
    `SELECT m.id, m.full_name, m.email, m.uscf_id, c.uscf_name, c.saved_at, g.full_name AS guardian
       FROM uscf_name_checks c
       JOIN members m ON m.id = c.member_id AND m.uscf_id = c.uscf_id
       LEFT JOIN members g ON g.id = m.guardian_id
      WHERE c.state = 'differs'
      ORDER BY c.saved_at DESC, m.id`,
  ).all<{ id: string; full_name: string; email: string; uscf_id: string; uscf_name: string | null; saved_at: string; guardian: string | null }>()
  const differing = (results ?? []).filter((r) => r.uscf_name === null || !sameNameAsUscf(r.full_name, r.uscf_name))
  return {
    total: differing.length,
    members: differing.slice(0, USCF_NAMES_SHOWN).map((r) => ({
      id: r.id, fullName: r.full_name, email: r.email, uscfId: r.uscf_id, uscfName: r.uscf_name, savedAt: r.saved_at, guardian: r.guardian,
    })),
  }
}

/** An admin found the member and the ID to go together. Answers the member's name, or null when that row is not waiting for anyone. */
export async function markUscfNameFine(db: D1Database, actorId: string, memberId: string, uscfId: string): Promise<string | null> {
  const done = await db.prepare("UPDATE uscf_name_checks SET state = 'fine', marked_by = ? WHERE member_id = ? AND uscf_id = ? AND state = 'differs'")
    .bind(actorId, memberId, uscfId).run()
  if ((done.meta.changes ?? 0) === 0) return null
  return (await db.prepare('SELECT full_name FROM members WHERE id = ?').bind(memberId).first<{ full_name: string }>())?.full_name ?? null
}
