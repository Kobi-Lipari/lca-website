// functions/utils/events/cancelColumn.ts
//
// What the column of migration 0113 needs of the database's side.
//
// Reading whether an event is cancelled reads its row whole, which answers before and after the migration.
//
// Creating an event in the short window between the site's build going live and migration 0113 (tournaments.cancelled_at)
// running on the database. Drizzle names every column of the schema in an insert, so the create's insert names
// cancelled_at, which the database does not have yet, and D1 refuses it. Reads need nothing like this: D1 reads a
// missing column's double-quoted name as text, which isCancelled refuses (domain/events/cancelled.ts).
//
// Once 0113 has run everywhere this file can go, with its one caller's use of it.

import { isCancelled } from '../../../domain/events/cancelled'

/** Whether this event is cancelled. The row is read whole, so a database migration 0113 has not reached says no. */
export async function eventIsCancelled(db: D1Database, tournamentId: string): Promise<boolean> {
  const row = await db.prepare('SELECT * FROM tournaments WHERE id = ?').bind(tournamentId).first<{ cancelled_at?: unknown }>()
  return isCancelled(row?.cancelled_at)
}

/**
 * Entry rows with the cancel time on those whose event was cancelled. The events are read whole, so a database the
 * migration has not reached has no such key, on any SQLite.
 */
export async function withCancelTimes<Row extends { tournament_id: string }>(db: D1Database, rows: Row[]): Promise<Array<Row & { cancelled_at?: string }>> {
  if (rows.length === 0) return rows
  const { results } = await db
    .prepare('SELECT * FROM tournaments WHERE id IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify([...new Set(rows.map((r) => r.tournament_id))]))
    .all<{ id: string; cancelled_at?: unknown }>()
  const times = new Map((results ?? []).filter((t) => isCancelled(t.cancelled_at)).map((t) => [t.id, t.cancelled_at as string]))
  return rows.map((r) => (times.has(r.tournament_id) ? { ...r, cancelled_at: times.get(r.tournament_id) } : r))
}

/** The column, last in the schema, and the NULL a new event's insert writes into it, also last. */
const NAMED = ', "cancelled_at") values ('
const VALUE = /, null\)$/

/** An insert into tournaments without cancelled_at, or the statement as it was. */
export function withoutCancelColumn(sql: string): string {
  if (!sql.startsWith('insert into "tournaments" (') || !sql.includes(NAMED) || !VALUE.test(sql)) return sql
  return sql.replace(NAMED, ') values (').replace(VALUE, ')')
}

/**
 * The database an event is created through: `db` itself where the column is there, and otherwise one that leaves the
 * column out of the event's insert. A new event is never cancelled, so nothing is lost.
 */
export async function createDatabase(db: D1Database): Promise<D1Database> {
  try {
    await db.prepare('SELECT cancelled_at FROM tournaments LIMIT 0').all()
    return db
  } catch (err) {
    if (!/no such column: cancelled_at/.test(String(err))) return db
  }
  return {
    prepare: (sql: string) => db.prepare(withoutCancelColumn(sql)),
    batch: (statements: D1PreparedStatement[]) => db.batch(statements),
  } as unknown as D1Database
}
