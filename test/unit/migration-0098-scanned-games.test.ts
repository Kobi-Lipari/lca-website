// test/unit/migration-0098-scanned-games.test.ts
//
// Migration 0098 (WS15, the scanner keeps what it reads) on a real SQLite
// database with foreign keys on, as on D1, and its record in drizzle/meta:
// - every migration before it runs first, then rows of a few kinds, then 0098;
// - exactly two tables are added, scan_jobs and scanned_games, with the
//   spec's columns (every id and every column naming a tournament, a game or
//   a member TEXT), their CHECKs, references and indexes, among them the
//   partial unique index that allows one linked game per tournament game;
// - members gains game_sharing_allowed_by and game_sharing_allowed_at, and
//   tournaments scan_allowance and key_game_id, all empty for every row;
// - no table is rebuilt and no row changes: every row keeps its values and
//   its rowid, and every other definition is as it was;
// - the header says the photo rule changed, and 0035 is not edited;
// - the file was made by npm run db:generate with --custom and --number, and
//   drizzle/meta holds the journal's thirty-seventh entry and 0036_snapshot.json (0034 is the events slug's, migration 0093, and 0035 is live mode's, migration 0094).
// Every person, event and id here is made up.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { DatabaseSync, SQLInputValue } from 'node:sqlite'
import { beforeAll, describe, expect, it } from 'vitest'
import { splitSql } from '../shared/splitSql'
import { applyMigrations, foreignKeysOn, migrationFiles, MIGRATIONS_DIR, openMigratedDb, userTables } from './helpers/sqlite'

const ROOT = resolve(__dirname, '../..')
const FILE = '0098_scanned_games.sql'
const BEFORE = migrationFiles().filter((f) => f < '0098')

type Row = Record<string, unknown>
const all = <T = Row>(db: DatabaseSync, sql: string, ...args: SQLInputValue[]) => db.prepare(sql).all(...args) as unknown as T[]

const ROWS = `
  INSERT INTO members (id, email, full_name) VALUES ('player-one', 'player.one@example.org', 'Player One');
  INSERT INTO members (id, email, full_name, guardian_id) VALUES ('player-two', 'player.two@example.org', 'Player Two', 'player-one');
  INSERT INTO tournaments (id, name, location, date) VALUES ('event-one', 'Example Open', 'Kenner, LA', '2026-10-24');
  INSERT INTO tournament_games (id, tournament_id, round, board, section, white_member_id, black_member_id)
    VALUES ('board-one', 'event-one', 1, 1, 'Open', 'player-one', 'player-two');
`
const contents = (db: DatabaseSync) =>
  Object.fromEntries(userTables(db).map((t) => [t, all(db, `SELECT rowid AS _rowid, * FROM "${t}" ORDER BY rowid`)]))
const schemaRows = (db: DatabaseSync) =>
  Object.fromEntries(all<{ type: string; name: string; tbl_name: string; sql: string | null }>(db, 'SELECT type, name, tbl_name, sql FROM sqlite_master ORDER BY type, name')
    .map((r) => [`${r.type} ${r.name}`, r]))
const columns = (db: DatabaseSync, table: string) =>
  all<{ name: string; type: string; notnull: number; dflt_value: unknown; pk: number }>(db, `SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_info('${table}')`)

describe('0098_scanned_games.sql on a database that holds rows', () => {
  let db: DatabaseSync
  let before: ReturnType<typeof contents>
  let schemaBefore: ReturnType<typeof schemaRows>

  beforeAll(() => {
    db = openMigratedDb({ files: BEFORE, extra: ROWS })
    before = contents(db)
    schemaBefore = schemaRows(db)
    applyMigrations(db, [FILE])
  })

  it('runs after every migration before it, with foreign keys on and every reference whole', () => {
    expect(migrationFiles().filter((f) => f.startsWith('0098_'))).toEqual([FILE])
    expect(foreignKeysOn(db)).toBe(1)
    expect(all(db, 'PRAGMA foreign_key_check')).toEqual([])
  })

  it('adds exactly the two tables, with every id and every reference TEXT', () => {
    expect(userTables(db).filter((t) => !Object.keys(before).includes(t)).sort()).toEqual(['scan_jobs', 'scanned_games'])
    const jobs = columns(db, 'scan_jobs')
    expect(jobs.map((c) => c.name)).toEqual([
      'id', 'started_by', 'kind', 'game_id', 'tournament_id', 'pages', 'status', 'reading_json', 'notes_json', 'sheet_result',
      'sent_to_td_at', 'td_resolved_at', 'td_resolved_by', 'photos_deleted_at', 'created_at', 'finished_at',
    ])
    const games = columns(db, 'scanned_games')
    expect(games.map((c) => c.name)).toEqual([
      'id', 'job_id', 'member_id', 'suggested_member_id', 'status', 'flags_open', 'fixes_json', 'pgn', 'final_fen', 'move_count',
      'white_name', 'black_name', 'white_rating', 'black_rating', 'event_name', 'section', 'round', 'board', 'played_on', 'result',
      'game_id', 'suggested_game_id', 'linked_at', 'linked_by', 'hidden_by_opponent_at', 'hidden_by', 'share_slug', 'keep_photo',
      'created_at', 'updated_at',
    ])
    for (const c of [...jobs, ...games]) {
      if (c.name === 'id' || /_(id|by)$/.test(c.name)) expect(c.type, c.name).toBe('TEXT')
    }
    expect(games.find((c) => c.name === 'keep_photo')).toMatchObject({ notnull: 1, dflt_value: '0' })
  })

  it('references members, tournaments and tournament games as the spec draws them, a gone tournament game setting the tie to NULL', () => {
    expect(all(db, `SELECT "from", "table", on_delete FROM pragma_foreign_key_list('scanned_games') ORDER BY "from"`)).toEqual([
      { from: 'game_id', table: 'tournament_games', on_delete: 'SET NULL' },
      { from: 'hidden_by', table: 'members', on_delete: 'NO ACTION' },
      { from: 'job_id', table: 'scan_jobs', on_delete: 'NO ACTION' },
      { from: 'linked_by', table: 'members', on_delete: 'NO ACTION' },
      { from: 'member_id', table: 'members', on_delete: 'NO ACTION' },
      { from: 'suggested_game_id', table: 'tournament_games', on_delete: 'SET NULL' },
      { from: 'suggested_member_id', table: 'members', on_delete: 'NO ACTION' },
    ])
    expect(all(db, `SELECT "from", "table", on_delete FROM pragma_foreign_key_list('scan_jobs') ORDER BY "from"`)).toEqual([
      { from: 'game_id', table: 'tournament_games', on_delete: 'SET NULL' },
      { from: 'started_by', table: 'members', on_delete: 'NO ACTION' },
      { from: 'td_resolved_by', table: 'members', on_delete: 'NO ACTION' },
      { from: 'tournament_id', table: 'tournaments', on_delete: 'NO ACTION' },
    ])
  })

  it('adds the four columns, empty on every row there before, the two that name a row referring to it', () => {
    const memberColumns = columns(db, 'members').map((c) => c.name)
    expect(memberColumns.slice(-2)).toEqual(['game_sharing_allowed_by', 'game_sharing_allowed_at'])
    expect(all(db, 'SELECT game_sharing_allowed_by, game_sharing_allowed_at FROM members WHERE game_sharing_allowed_by IS NOT NULL OR game_sharing_allowed_at IS NOT NULL')).toEqual([])
    expect(all(db, `SELECT "from", "table", on_delete FROM pragma_foreign_key_list('members') WHERE "from" = 'game_sharing_allowed_by'`))
      .toEqual([{ from: 'game_sharing_allowed_by', table: 'members', on_delete: 'NO ACTION' }])
    expect(columns(db, 'tournaments').map((c) => c.name).slice(-2)).toEqual(['scan_allowance', 'key_game_id'])
    expect(all(db, 'SELECT scan_allowance, key_game_id FROM tournaments WHERE scan_allowance IS NOT NULL OR key_game_id IS NOT NULL')).toEqual([])
    expect(all(db, `SELECT "from", "table", on_delete FROM pragma_foreign_key_list('tournaments') WHERE "from" = 'key_game_id'`))
      .toEqual([{ from: 'key_game_id', table: 'scanned_games', on_delete: 'SET NULL' }])
  })

  it('changes no row and rebuilds no table: every row keeps its values and its rowid, and every other definition but the two altered tables is as it was', () => {
    const after = contents(db)
    const strip = (rows: Row[], keys: string[]) => rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !keys.includes(k))))
    for (const table of Object.keys(before)) {
      const added = table === 'members' ? ['game_sharing_allowed_by', 'game_sharing_allowed_at'] : table === 'tournaments' ? ['scan_allowance', 'key_game_id'] : []
      expect(strip(after[table], added), table).toEqual(before[table])
    }
    const schemaAfter = schemaRows(db)
    expect(Object.keys(schemaAfter).filter((k) => !(k in schemaBefore)).sort()).toEqual([
      'index idx_scan_jobs_event', 'index idx_scan_jobs_status', 'index idx_scanned_games_job', 'index idx_scanned_games_linked',
      'index idx_scanned_games_member', 'index idx_scanned_games_share_slug',
      'index sqlite_autoindex_scan_jobs_1', 'index sqlite_autoindex_scanned_games_1', 'table scan_jobs', 'table scanned_games',
    ])
    for (const [key, row] of Object.entries(schemaBefore)) {
      if (key === 'table members' || key === 'table tournaments') continue
      expect(schemaAfter[key], key).toEqual(row)
    }
  })

  it('holds the CHECKs: kind, pages 1 to 3, the job and game statuses and the results', () => {
    const job = db.prepare('INSERT INTO scan_jobs (id, started_by, pages, kind, status) VALUES (?, ?, ?, ?, ?)')
    job.run('job-one', 'player-one', 3, 'player', 'reading')
    expect(() => job.run('job-two', 'player-one', 4, 'player', 'reading')).toThrow(/CHECK/)
    expect(() => job.run('job-two', 'player-one', 0, 'player', 'reading')).toThrow(/CHECK/)
    expect(() => job.run('job-two', 'player-one', 1, 'coach', 'reading')).toThrow(/CHECK/)
    expect(() => job.run('job-two', 'player-one', 1, 'player', 'done')).toThrow(/CHECK/)
    expect(() => db.prepare("UPDATE scan_jobs SET sheet_result = '½-½' WHERE id = 'job-one'").run()).toThrow(/CHECK/)
    const game = db.prepare('INSERT INTO scanned_games (id, job_id, member_id, status, result) VALUES (?, ?, ?, ?, ?)')
    game.run('game-one', 'job-one', 'player-one', 'to_check', '1/2-1/2')
    expect(() => game.run('game-two', 'job-one', 'player-one', 'saved', null)).toThrow(/CHECK/)
    expect(() => game.run('game-two', 'job-one', 'player-one', 'reading', '1-0 F')).toThrow(/CHECK/)
    expect(() => game.run('game-two', 'no-such-job', 'player-one', 'reading', null)).toThrow(/FOREIGN KEY/)
  })

  it('allows many tied games but one linked game for a tournament game, and a share slug once', () => {
    db.exec(`INSERT INTO scanned_games (id, job_id, member_id, game_id, linked_at, share_slug) VALUES
      ('tied-one', 'job-one', 'player-one', 'board-one', '2026-10-24 18:00:00', 'abcdefghijkmnpqr'),
      ('tied-two', 'job-one', 'player-two', 'board-one', NULL, NULL),
      ('tied-three', 'job-one', 'player-two', 'board-one', NULL, NULL)`)
    expect(() => db.exec("UPDATE scanned_games SET linked_at = '2026-10-24 19:00:00' WHERE id = 'tied-two'")).toThrow(/UNIQUE/)
    expect(() => db.exec("UPDATE scanned_games SET share_slug = 'abcdefghijkmnpqr' WHERE id = 'tied-two'")).toThrow(/UNIQUE/)
    // A round paired again: the tournament game goes, and its games lose their tie and keep their rows.
    db.exec("UPDATE tournaments SET key_game_id = 'tied-one' WHERE id = 'event-one'")
    db.exec("DELETE FROM tournament_games WHERE id = 'board-one'")
    expect(all(db, "SELECT id, game_id FROM scanned_games WHERE id LIKE 'tied-%' ORDER BY id")).toEqual([
      { id: 'tied-one', game_id: null }, { id: 'tied-three', game_id: null }, { id: 'tied-two', game_id: null },
    ])
    // A key game that goes leaves the event with none.
    db.exec("DELETE FROM scanned_games WHERE id = 'tied-one'")
    expect(all(db, "SELECT key_game_id FROM tournaments WHERE id = 'event-one'")).toEqual([{ key_game_id: null }])
  })

  it('holds statements that create, index and add columns, and nothing that drops, changes rows or switches foreign keys', () => {
    const text = readFileSync(join(MIGRATIONS_DIR, FILE), 'utf8')
    const statements = splitSql(text)
    expect(statements).toHaveLength(12)
    expect(statements.filter((s) => s.startsWith('ALTER TABLE members ADD COLUMN'))).toHaveLength(2)
    expect(statements.filter((s) => s.startsWith('ALTER TABLE tournaments ADD COLUMN'))).toHaveLength(2)
    // DELETE appears only as the ON DELETE action of a reference.
    expect(text.replace(/--.*$/gm, '').replace(/\bON DELETE SET NULL\b/g, '')).not.toMatch(/\b(?:DROP|UPDATE|INSERT|DELETE|PRAGMA)\b|__new_/i)
  })

  it('says in its header that the photo rule changed, and leaves 0035 as it was', () => {
    const text = readFileSync(join(MIGRATIONS_DIR, FILE), 'utf8')
    expect(text.split('\n')[0]).toBe('-- 0098_scanned_games.sql')
    const header = text.split('\n').filter((l) => l.startsWith('--')).map((l) => l.replace(/^--\s?/, '')).join(' ')
    expect(header).toContain('The rule about the photo has changed: from this migration on, a scoresheet photo is kept')
    expect(header).toContain("Migration 0035's note that the images are never stored describes the scanner before WS15; 0035 has run on production and is not edited.")
    expect(readFileSync(join(MIGRATIONS_DIR, '0035_scan_usage.sql'), 'utf8')).toMatch(/never stored/i)
  })
})

describe('drizzle/meta', () => {
  it('records the change as the journal\'s thirty-seventh entry, with its snapshot, and the file names the staged file', () => {
    const journal = JSON.parse(readFileSync(join(ROOT, 'drizzle/meta/_journal.json'), 'utf8')) as { entries: Array<{ idx: number; tag: string; when: number }> }
    expect(journal.entries[36]).toMatchObject({ idx: 36, tag: '0036_scanned_games' })
    expect(journal.entries[36].when).toBeGreaterThan(journal.entries[35].when)
    expect(existsSync(join(ROOT, 'drizzle/meta/0036_snapshot.json'))).toBe(true)
    const text = readFileSync(join(MIGRATIONS_DIR, FILE), 'utf8')
    expect(text).toContain('-- Hand-written migration (npm run db:generate -- <name> --custom), staged as\n-- drizzle/0036_scanned_games.sql.')
    const snapshot = JSON.parse(readFileSync(join(ROOT, 'drizzle/meta/0036_snapshot.json'), 'utf8')) as {
      prevId: string; tables: Record<string, { columns: Record<string, unknown> }>
    }
    expect(snapshot.prevId).toBe((JSON.parse(readFileSync(join(ROOT, 'drizzle/meta/0035_snapshot.json'), 'utf8')) as { id: string }).id)
    expect(Object.keys(snapshot.tables.scanned_games.columns)).toContain('share_slug')
    expect(Object.keys(snapshot.tables.members.columns)).toContain('game_sharing_allowed_at')
    expect(Object.keys(snapshot.tables.tournaments.columns)).toContain('key_game_id')
  })
})
