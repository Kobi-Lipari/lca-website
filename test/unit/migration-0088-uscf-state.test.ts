// test/unit/migration-0088-uscf-state.test.ts
//
// Migration 0088 (the player's US Chess state) on a real SQLite database
// built from migrations/*.sql: members gains uscf_state, a nullable text
// column, empty for every member there before it; every other value of
// those members comes through as it was, and nothing else changes. Every
// name and address here is made up.
import { describe, expect, it } from 'vitest'
import type { DatabaseSync } from 'node:sqlite'
import { applyMigrations, migrationFiles, openMigratedDb, userTables } from './helpers/sqlite'

const before = migrationFiles().filter((f) => f < '0088')
const the0088 = migrationFiles().filter((f) => f.startsWith('0088'))

function columns(db: DatabaseSync, table: string): Array<{ name: string; type: string; notnull: number; dflt_value: unknown }> {
  return db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string; type: string; notnull: number; dflt_value: unknown }>
}

describe('migration 0088', () => {
  it('is one file, the player\'s US Chess state', () => {
    expect(the0088).toEqual(['0088_uscf_state.sql'])
  })

  it('adds members.uscf_state, nullable and empty, and keeps every member as it was', () => {
    const db = openMigratedDb({ files: before })
    db.exec(`INSERT INTO members (id, email, full_name, uscf_id, uscf_rating, uscf_expiration)
      VALUES ('player-one', 'player.one@example.org', 'Player One', '10000001', 1500, '2027-03-31')`)
    db.exec("INSERT INTO members (id, email, full_name) VALUES ('player-two', 'player.two@example.org', 'Player Two')")
    const membersBefore = db.prepare('SELECT * FROM members ORDER BY id').all()
    const tablesBefore = userTables(db)
    const otherColumns = columns(db, 'members')

    applyMigrations(db, the0088)

    const after = columns(db, 'members')
    expect(after.slice(0, otherColumns.length)).toEqual(otherColumns)
    expect(after.slice(otherColumns.length)).toEqual([
      expect.objectContaining({ name: 'uscf_state', type: 'TEXT', notnull: 0, dflt_value: null }),
    ])
    const rows = db.prepare('SELECT * FROM members ORDER BY id').all() as Array<Record<string, unknown>>
    // Every member, the two here and any a migration seeded, starts with no state.
    expect(rows.length).toBe(membersBefore.length)
    expect(rows.filter((r) => r.uscf_state !== null)).toEqual([])
    const withoutState = (r: Record<string, unknown>) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'uscf_state'))
    expect(rows.map(withoutState)).toEqual(membersBefore)
    expect(userTables(db)).toEqual(tablesBefore)

    // The rating lookups write two capital letters, and null clears it.
    db.exec("UPDATE members SET uscf_state = 'LA' WHERE id = 'player-one'")
    expect(db.prepare("SELECT uscf_state FROM members WHERE id = 'player-one'").get()).toEqual({ uscf_state: 'LA' })
    db.exec("UPDATE members SET uscf_state = NULL WHERE id = 'player-one'")
    expect(db.prepare("SELECT uscf_state FROM members WHERE id = 'player-one'").get()).toEqual({ uscf_state: null })
  })
})
