// test/unit/migration-0077-club-photos.test.ts
//
// Migration 0077 (WS09 step 36) on a real SQLite database with foreign keys
// on, as on D1, and its record in drizzle/meta:
// - migrations 0001 to 0076 run first, then rows of a few kinds, then 0077;
// - exactly one table is added, club_photos, with the brief's columns (id,
//   club_id, r2_key, caption NOT NULL, share_crop, sort, added_by,
//   created_at), its references to clubs and members with no delete action,
//   and one index, idx_club_photos_club on (club_id, sort);
// - no table is rebuilt and no row changes: every row of every table keeps
//   its values and its rowid, and every other definition is as it was;
// - a caption is required, a photo needs a club that is there, and a club
//   or a member a photo names cannot be deleted until the photo or its name
//   goes, which the club delete and the member delete see to;
// - the file was made by npm run db:generate with --custom and --number,
//   its header naming the staged file, and drizzle/meta holds the journal's
//   twenty-third entry and 0022_snapshot.json, staged on top of
//   0021_snapshot.json, the member delete, since the mail stream's 0075
//   came in first.
// Every club and person here is made up.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { DatabaseSync, SQLInputValue } from 'node:sqlite'
import { beforeAll, describe, expect, it } from 'vitest'
import { splitSql } from '../shared/splitSql'
import { applyMigrations, foreignKeysOn, migrationFiles, MIGRATIONS_DIR, openMigratedDb, userTables } from './helpers/sqlite'

const ROOT = resolve(__dirname, '../..')
const FILE = '0077_club_photos.sql'
const BEFORE = migrationFiles().filter((f) => f < '0077')
const COLUMNS = [
  { name: 'id', type: 'INTEGER', notnull: 0, dflt_value: null, pk: 1 },
  { name: 'club_id', type: 'TEXT', notnull: 1, dflt_value: null, pk: 0 },
  { name: 'r2_key', type: 'TEXT', notnull: 1, dflt_value: null, pk: 0 },
  { name: 'caption', type: 'TEXT', notnull: 1, dflt_value: null, pk: 0 },
  { name: 'share_crop', type: 'TEXT', notnull: 0, dflt_value: null, pk: 0 },
  { name: 'sort', type: 'INTEGER', notnull: 1, dflt_value: '0', pk: 0 },
  { name: 'added_by', type: 'TEXT', notnull: 0, dflt_value: null, pk: 0 },
  { name: 'created_at', type: 'TEXT', notnull: 1, dflt_value: 'datetime(\'now\')', pk: 0 },
]

type Row = Record<string, unknown>
const all = <T = Row>(db: DatabaseSync, sql: string, ...args: SQLInputValue[]) => db.prepare(sql).all(...args) as unknown as T[]

const ROWS = `
  INSERT INTO clubs (id, name, city) VALUES ('example-chess-club', 'Example Chess Club', 'Baton Rouge');
  INSERT INTO members (id, email, full_name, role, club_id) VALUES ('player-one', 'player.one@example.org', 'Player One', 'club_rep', 'example-chess-club');
  INSERT INTO club_places (club_id, name, sort) VALUES ('example-chess-club', 'Example Library', 0);
`
const contents = (db: DatabaseSync) =>
  Object.fromEntries(userTables(db).map((t) => [t, all(db, `SELECT rowid AS _rowid, * FROM "${t}" ORDER BY rowid`)]))
const schemaRows = (db: DatabaseSync) =>
  Object.fromEntries(all<{ type: string; name: string; tbl_name: string; sql: string | null }>(db, 'SELECT type, name, tbl_name, sql FROM sqlite_master ORDER BY type, name')
    .map((r) => [`${r.type} ${r.name}`, r]))

describe('0077_club_photos.sql on a database that holds rows', () => {
  let db: DatabaseSync
  let before: ReturnType<typeof contents>
  let schemaBefore: ReturnType<typeof schemaRows>

  beforeAll(() => {
    db = openMigratedDb({ files: BEFORE, extra: ROWS })
    before = contents(db)
    schemaBefore = schemaRows(db)
    applyMigrations(db, [FILE])
  })

  it('runs straight after 0076, with foreign keys on and every reference whole', () => {
    expect(BEFORE.at(-1)).toBe('0076_ws16_club_event.sql')
    expect(migrationFiles().filter((f) => f.startsWith('0077_'))).toEqual([FILE])
    expect(foreignKeysOn(db)).toBe(1)
    expect(all(db, 'PRAGMA foreign_key_check')).toEqual([])
  })

  it('adds exactly the one table, with the brief\'s columns, its two references with no delete action, and its one index', () => {
    expect(userTables(db).filter((t) => !Object.keys(before).includes(t))).toEqual(['club_photos'])
    expect(all(db, `SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_info('club_photos')`)).toEqual(COLUMNS)
    expect(all(db, `SELECT "from", "table", "to", on_update, on_delete FROM pragma_foreign_key_list('club_photos') ORDER BY "from"`)).toEqual([
      { from: 'added_by', table: 'members', to: 'id', on_update: 'NO ACTION', on_delete: 'NO ACTION' },
      { from: 'club_id', table: 'clubs', to: 'id', on_update: 'NO ACTION', on_delete: 'NO ACTION' },
    ])
    expect(all<{ name: string }>(db, `SELECT name FROM pragma_index_list('club_photos')`).map((i) => i.name)).toEqual(['idx_club_photos_club'])
    expect(all<{ name: string }>(db, `SELECT name FROM pragma_index_info('idx_club_photos_club')`).map((c) => c.name)).toEqual(['club_id', 'sort'])
    expect(all(db, 'SELECT * FROM club_photos')).toEqual([])
  })

  it('changes no row and rebuilds no table: every row keeps its values and its rowid, and every other definition is as it was', () => {
    const after = contents(db)
    for (const table of Object.keys(before)) expect(after[table], table).toEqual(before[table])
    const schemaAfter = schemaRows(db)
    expect(Object.keys(schemaAfter).filter((k) => !(k in schemaBefore)).sort()).toEqual(['index idx_club_photos_club', 'table club_photos'])
    for (const [key, row] of Object.entries(schemaBefore)) expect(schemaAfter[key], key).toEqual(row)
  })

  it('holds two statements, the table\'s CREATE and its index\'s, and nothing that drops, changes rows or switches foreign keys', () => {
    const text = readFileSync(join(MIGRATIONS_DIR, FILE), 'utf8')
    const statements = splitSql(text)
    expect(statements).toHaveLength(2)
    expect(statements[0]).toMatch(/^CREATE TABLE club_photos \(/)
    expect(statements[1]).toMatch(/^CREATE INDEX idx_club_photos_club ON club_photos \(club_id, sort\)/)
    expect(text.replace(/--.*$/gm, '')).not.toMatch(/\b(?:DROP|UPDATE|INSERT|DELETE|PRAGMA|ALTER)\b|__new_|ON DELETE/i)
  })

  it('stops at its statement if run again, so it runs once, as wrangler runs every file', () => {
    expect(() => applyMigrations(db, [FILE])).toThrow(/0077_club_photos\.sql/)
  })

  it('requires a caption and a club that is there, and holds a club or a member a photo names until the photo or its name goes', () => {
    const add = db.prepare('INSERT INTO club_photos (club_id, r2_key, caption, added_by) VALUES (?, ?, ?, ?) RETURNING id, sort, share_crop, created_at')
    const photo = add.get('example-chess-club', 'photos/example-chess-club/example.jpg', 'Two players at a board', 'player-one') as Row
    expect(photo).toMatchObject({ sort: 0, share_crop: null })
    expect(String(photo.created_at)).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
    expect(() => add.get('example-chess-club', 'photos/example-chess-club/two.jpg', null, null)).toThrow(/NOT NULL/)
    expect(() => add.get('no-such-club', 'photos/no-such-club/one.jpg', 'A made up photo', null)).toThrow(/FOREIGN KEY/)
    expect(() => db.prepare('DELETE FROM members WHERE id = ?').run('player-one')).toThrow(/FOREIGN KEY/)
    db.prepare('UPDATE club_photos SET added_by = NULL WHERE added_by = ?').run('player-one')
    expect(() => db.prepare('DELETE FROM clubs WHERE id = ?').run('example-chess-club')).toThrow(/FOREIGN KEY/)
    db.prepare('DELETE FROM club_photos WHERE club_id = ?').run('example-chess-club')
    expect(all(db, 'SELECT * FROM club_photos')).toEqual([])
  })
})

describe('drizzle/meta', () => {
  it('records the change as the journal\'s twenty-third entry, with its snapshot, and the file names the staged file', () => {
    const journal = JSON.parse(readFileSync(join(ROOT, 'drizzle/meta/_journal.json'), 'utf8')) as { entries: Array<{ idx: number; tag: string; when: number }> }
    // Since the newsletter hidden column (0078), staged after it as 23, the journal holds 24.
    // And since the entrant sends (0079), staged after that as 24, it holds 25.
    expect(journal.entries).toHaveLength(55) // moved by the entrant sends (migration 0079), the kept mail (migration 0081), then by the newsletter's logo (migration 0086), then by the payments indexes (migration 0082) and the board bios (migration 0085), merged after it, then by a member's first and last name (migration 0087), then by the Instagram feed's copy (migration 0089), then by a letter to chosen people sent later (migration 0090), then by the rating's checked time (migration 0091), then by the player's US Chess state (migration 0092), then by live mode's data model (migration 0094), then by the scanned games (migration 0098), then by the News rebuild (migration 0097), then by a news post's last day to show (migration 0110), then by the mail archive (migration 0111), then by the mail archive's searchable text and junk flag (migration 0112), then by the price tick on payments (migration 0114)
    expect(journal.entries[22]).toMatchObject({ idx: 22, tag: '0022_club_photos' })
    expect(journal.entries[22].when).toBeGreaterThan(journal.entries[21].when)
    expect(existsSync(join(ROOT, 'drizzle/meta/0022_snapshot.json'))).toBe(true)
    const text = readFileSync(join(MIGRATIONS_DIR, FILE), 'utf8')
    expect(text.split('\n')[0]).toBe('-- 0077_club_photos.sql')
    expect(text).toContain('-- Hand-written migration (npm run db:generate -- <name> --custom), staged as\n-- drizzle/0022_club_photos.sql.')
    const snapshot = JSON.parse(readFileSync(join(ROOT, 'drizzle/meta/0022_snapshot.json'), 'utf8')) as {
      prevId: string; tables: Record<string, { columns: Record<string, { type: string; primaryKey: boolean; notNull: boolean }>; foreignKeys: Record<string, { onDelete: string }>; indexes: Record<string, { columns: string[] }> }>
    }
    expect(snapshot.prevId).toBe((JSON.parse(readFileSync(join(ROOT, 'drizzle/meta/0021_snapshot.json'), 'utf8')) as { id: string }).id)
    const table = snapshot.tables.club_photos
    expect(Object.keys(table.columns)).toEqual(['id', 'club_id', 'r2_key', 'caption', 'share_crop', 'sort', 'added_by', 'created_at'])
    expect(table.columns.caption).toMatchObject({ type: 'text', notNull: true })
    expect(Object.values(table.foreignKeys).map((fk) => fk.onDelete)).toEqual(['no action', 'no action'])
    expect(table.indexes.idx_club_photos_club.columns).toEqual(['club_id', 'sort'])
  })
})
