// test/unit/migration-0087-name-parts.test.ts
//
// Migration 0087 (a member's first and last name) on a real SQLite database
// with foreign keys on, as on D1:
// - every migration before it runs first, then a few members, then 0087;
// - members gains first_name, last_name and name_check, each nullable with
//   no default, and the index idx_members_name_check; no table is rebuilt
//   and no row changes: every member keeps its values and its rowid, and
//   every row of the tables that hang off members is still there;
// - name_check takes 'auto', 'check', 'confirmed' or null, on insert and on
//   update, and nothing else;
// - the file was made by npm run db:generate with --custom and --number.
// Every person here is made up.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { NAME_CHECKS } from '../../domain/members/nameParts'
import { applyMigrations, migrationFiles, MIGRATIONS_DIR, openMigratedDb } from './helpers/sqlite'

const FILE = '0087_name_parts.sql'
const BEFORE = migrationFiles().filter((f) => f < '0087')

function seeded(): DatabaseSync {
  const db = openMigratedDb({ files: BEFORE })
  db.exec("INSERT INTO members (id, email, full_name, role) VALUES ('admin-sample', 'admin.sample@example.org', 'Admin Sample', 'lca_admin')")
  db.exec("INSERT INTO members (id, email, full_name, uscf_id) VALUES ('player-one', 'player.one@example.org', 'Sample, Ava', '12345678')")
  db.exec("INSERT INTO members (id, email, full_name, guardian_id) VALUES ('child-one', 'player.one@example.org', 'Ben Sample', 'player-one')")
  db.exec("INSERT INTO tournaments (id, name, date, location, created_by) VALUES ('t-one', 'Sample Winter Open', '2026-12-12', 'Sample Hall', 'admin-sample')")
  db.exec("INSERT INTO tournament_directors (tournament_id, member_id) VALUES ('t-one', 'admin-sample')")
  db.exec("INSERT INTO registrations (id, tournament_id, member_id, section) VALUES ('reg-one', 't-one', 'child-one', 'Open')")
  return db
}

const columns = (db: DatabaseSync) =>
  db.prepare('PRAGMA table_info(members)').all() as Array<{ name: string; type: string; notnull: number; dflt_value: unknown }>

describe('migration 0087', () => {
  it('is one file, and the last one this change adds', () => {
    expect(migrationFiles().filter((f) => f.startsWith('0087'))).toEqual([FILE])
  })

  it('adds three nullable columns with no default, and keeps every row as it was', () => {
    const db = seeded()
    const membersBefore = db.prepare('SELECT rowid, * FROM members ORDER BY id').all()
    const others = ['tournaments', 'tournament_directors', 'registrations'].map((t) => db.prepare(`SELECT * FROM ${t}`).all())
    const columnsBefore = columns(db)

    applyMigrations(db, [FILE])

    const after = columns(db)
    expect(after.slice(0, columnsBefore.length)).toEqual(columnsBefore)
    expect(after.slice(columnsBefore.length)).toEqual([
      expect.objectContaining({ name: 'first_name', type: 'TEXT', notnull: 0, dflt_value: null }),
      expect.objectContaining({ name: 'last_name', type: 'TEXT', notnull: 0, dflt_value: null }),
      expect.objectContaining({ name: 'name_check', type: 'TEXT', notnull: 0, dflt_value: null }),
    ])
    const names = columnsBefore.map((c) => c.name)
    expect(db.prepare(`SELECT rowid, ${names.join(', ')} FROM members ORDER BY id`).all()).toEqual(membersBefore)
    expect(db.prepare('SELECT first_name, last_name, name_check FROM members').all()).toEqual(
      membersBefore.map(() => ({ first_name: null, last_name: null, name_check: null })),
    )
    expect(['tournaments', 'tournament_directors', 'registrations'].map((t) => db.prepare(`SELECT * FROM ${t}`).all())).toEqual(others)
  })

  it('adds the index on name_check', () => {
    const db = seeded()
    applyMigrations(db, [FILE])
    const index = db.prepare("SELECT name FROM pragma_index_list('members') WHERE name = 'idx_members_name_check'").all()
    expect(index).toEqual([{ name: 'idx_members_name_check' }])
    expect(db.prepare("SELECT name FROM pragma_index_info('idx_members_name_check')").all()).toEqual([{ name: 'name_check' }])
  })

  it('takes each check state and null, on insert and on update', () => {
    const db = seeded()
    applyMigrations(db, [FILE])
    for (const state of [...NAME_CHECKS, null]) {
      const id = `p-${state ?? 'none'}`
      db.prepare("INSERT INTO members (id, email, full_name, first_name, last_name, name_check) VALUES (?, 'p@example.org', 'Ava Sample', 'Ava', 'Sample', ?)").run(id, state)
      db.prepare('UPDATE members SET name_check = ? WHERE id = ?').run(state, 'player-one')
      expect(db.prepare('SELECT name_check FROM members WHERE id = ?').get(id)).toEqual({ name_check: state })
      expect(db.prepare("SELECT name_check FROM members WHERE id = 'player-one'").get()).toEqual({ name_check: state })
    }
  })

  it('refuses any other check state, on insert and on update', () => {
    const db = seeded()
    applyMigrations(db, [FILE])
    for (const state of ['sure', 'Auto', '', 'checked']) {
      expect(() =>
        db.prepare("INSERT INTO members (id, email, full_name, name_check) VALUES ('p-bad', 'p@example.org', 'Ava Sample', ?)").run(state),
      ).toThrow(/name_check not allowed/)
      expect(() => db.prepare("UPDATE members SET name_check = ? WHERE id = 'player-one'").run(state)).toThrow(/name_check not allowed/)
    }
    expect(db.prepare("SELECT name_check FROM members WHERE id = 'player-one'").get()).toEqual({ name_check: null })
  })

  it('changes no row and rebuilds no table, so nothing cascades', () => {
    const sql = readFileSync(join(MIGRATIONS_DIR, FILE), 'utf8')
    expect(sql).not.toMatch(/DROP\s+TABLE|__new_|PRAGMA|INSERT\s+INTO|UPDATE\s+members\s+SET|DELETE\s+FROM/i)
    expect(sql).toMatch(/^-- 0087_name_parts\.sql\n--\n-- Hand-written migration \(npm run db:generate -- <name> --custom\), staged as\n-- drizzle\/0029_name_parts\.sql\./)
  })
})
