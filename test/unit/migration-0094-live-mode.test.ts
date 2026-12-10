// test/unit/migration-0094-live-mode.test.ts
//
// Migration 0094 (live mode's data model) on a real SQLite database built
// from migrations/*.sql: the new columns and tables, the defaults every
// existing event and game takes, the CHECK lists, the partial unique index
// and the fill of tournament_games.section_id on data that already exists.
// Every name and address here is made up.
import { describe, expect, it } from 'vitest'
import type { DatabaseSync } from 'node:sqlite'
import { splitSql } from '../shared/splitSql'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { applyMigrations, MIGRATIONS_DIR, migrationFiles, openMigratedDb, userTables } from './helpers/sqlite'

const before = migrationFiles().filter((f) => f < '0094')
const the0094 = migrationFiles().filter((f) => f.startsWith('0094'))

type Row = Record<string, unknown>
const all = (db: DatabaseSync, sql: string): Row[] => db.prepare(sql).all() as Row[]
const cols = (db: DatabaseSync, table: string) =>
  all(db, `PRAGMA table_info(${table})`).map((c) => c.name as string)

/** An event with two live sections, an archived one, and games under each name, as production data can be. */
function seed(db: DatabaseSync): void {
  db.exec(`INSERT INTO members (id, email, full_name) VALUES
    ('player-one', 'player.one@example.org', 'Player One'),
    ('player-two', 'player.two@example.org', 'Player Two')`)
  db.exec(`INSERT INTO tournaments (id, name, location, date, sections) VALUES
    ('event-a', 'Event A', 'Somewhere', '2026-01-10', '["Open","U1200"]'),
    ('event-b', 'Event B', 'Elsewhere', '2026-02-14', '["Open"]')`)
  // Open and U1200 are live; a second, archived "Open" row of event-a is older than the live one.
  db.exec("INSERT INTO tournament_sections (id, tournament_id, name, archived_at, created_at) VALUES ('old-open', 'event-a', 'Open', '2025-01-01 00:00:00', '2025-01-01 00:00:00')")
  db.exec("INSERT INTO tournament_sections (id, tournament_id, name, archived_at, created_at) VALUES ('arch-one', 'event-a', 'Gone', '2025-01-01 00:00:00', '2025-01-01 00:00:00')")
  db.exec("INSERT INTO tournament_sections (id, tournament_id, name, archived_at, created_at) VALUES ('arch-two', 'event-a', 'Gone', '2025-06-01 00:00:00', '2025-06-01 00:00:00')")
  const g = (id: string, t: string, board: number, section: string) =>
    db.exec(`INSERT INTO tournament_games (id, tournament_id, round, board, section, white_member_id, black_member_id)
      VALUES ('${id}', '${t}', 1, ${board}, '${section}', 'player-one', 'player-two')`)
  g('g-open', 'event-a', 1, 'Open')
  g('g-u1200', 'event-a', 2, 'U1200')
  g('g-gone', 'event-a', 3, 'Gone')
  g('g-nosection', 'event-a', 4, 'Written Later') // no section row of this name at all
  g('g-b', 'event-b', 1, 'Open')
}

describe('migration 0094', () => {
  it('is one file, live mode\'s data model', () => {
    expect(the0094).toEqual(['0094_live_mode.sql'])
  })

  it('adds the columns and tables and keeps every existing row as it was', () => {
    const db = openMigratedDb({ files: before })
    seed(db)
    const tournamentsBefore = all(db, 'SELECT * FROM tournaments ORDER BY id')
    const gamesBefore = all(db, 'SELECT * FROM tournament_games ORDER BY id')
    const sectionsBefore = all(db, 'SELECT * FROM tournament_sections ORDER BY id')
    const tablesBefore = userTables(db)
    const gameCols = cols(db, 'tournament_games')

    applyMigrations(db, the0094)

    expect(cols(db, 'tournaments').slice(-4)).toEqual(['live_state', 'current_round', 'tv_layout', 'tv_show_standings'])
    expect(cols(db, 'tournament_sections').slice(-1)).toEqual(['room_note'])
    expect(cols(db, 'tournament_games')).toEqual([...gameCols, 'section_id', 'result_confirmed_by', 'result_confirmed_at'])
    expect(userTables(db).filter((t) => !tablesBefore.includes(t)).sort()).toEqual(['result_reports', 'round_publications'])
    expect(all(db, 'SELECT COUNT(*) AS n FROM round_publications')).toEqual([{ n: 0 }])
    expect(all(db, 'SELECT COUNT(*) AS n FROM result_reports')).toEqual([{ n: 0 }])

    // Every event: idle, no current round, the cycling TV with standings on.
    const events = all(db, 'SELECT * FROM tournaments ORDER BY id')
    expect(events.length).toBe(tournamentsBefore.length)
    for (const e of events) {
      expect(e).toMatchObject({ live_state: 'idle', current_round: null, tv_layout: 'cycle', tv_show_standings: 1 })
    }
    const strip = (r: Row, drop: string[]) => Object.fromEntries(Object.entries(r).filter(([k]) => !drop.includes(k)))
    const liveCols = ['live_state', 'current_round', 'tv_layout', 'tv_show_standings']
    expect(events.map((r) => strip(r, liveCols))).toEqual(tournamentsBefore)

    // Sections keep every value; games keep every value but gain the three columns.
    const sections = all(db, 'SELECT * FROM tournament_sections WHERE id IN (' + sectionsBefore.map((s) => `'${s.id}'`).join(',') + ') ORDER BY id')
    expect(sections.map((r) => strip(r, ['room_note']))).toEqual(sectionsBefore)
    expect(sections.every((r) => r.room_note === null)).toBe(true)
    const games = all(db, 'SELECT * FROM tournament_games ORDER BY id')
    expect(games.map((r) => strip(r, ['section_id', 'result_confirmed_by', 'result_confirmed_at']))).toEqual(gamesBefore)
    expect(games.every((r) => r.result_confirmed_by === null && r.result_confirmed_at === null)).toBe(true)
  })

  it('fills section_id from the name: live row first, else the latest archived, else a new archived row', () => {
    const db = openMigratedDb({ files: before })
    seed(db)
    const liveOpen = all(db, "SELECT id FROM tournament_sections WHERE tournament_id = 'event-a' AND name = 'Open' AND archived_at IS NULL")
    const liveU = all(db, "SELECT id FROM tournament_sections WHERE tournament_id = 'event-a' AND name = 'U1200' AND archived_at IS NULL")
    const liveB = all(db, "SELECT id FROM tournament_sections WHERE tournament_id = 'event-b' AND name = 'Open' AND archived_at IS NULL")
    expect(liveOpen.length + liveU.length + liveB.length).toBe(3)

    applyMigrations(db, the0094)

    const byGame = Object.fromEntries(all(db, 'SELECT id, section, section_id FROM tournament_games').map((r) => [r.id, r]))
    expect(byGame['g-open']!.section_id).toBe(liveOpen[0]!.id) // not the older archived 'old-open'
    expect(byGame['g-u1200']!.section_id).toBe(liveU[0]!.id)
    expect(byGame['g-b']!.section_id).toBe(liveB[0]!.id)
    expect(byGame['g-gone']!.section_id).toBe('arch-two') // the later of two archived rows
    const made = all(db, "SELECT id, archived_at FROM tournament_sections WHERE tournament_id = 'event-a' AND name = 'Written Later'")
    expect(made.length).toBe(1)
    expect(made[0]!.archived_at).not.toBeNull()
    expect(byGame['g-nosection']!.section_id).toBe(made[0]!.id)
    // `section` is untouched, and no game is left without a link.
    expect(byGame['g-open']!.section).toBe('Open')
    expect(all(db, 'SELECT COUNT(*) AS n FROM tournament_games WHERE section_id IS NULL')).toEqual([{ n: 0 }])
    // Every link points at a row of the same event and name.
    expect(all(db, `SELECT COUNT(*) AS n FROM tournament_games g JOIN tournament_sections s ON s.id = g.section_id
      WHERE s.tournament_id <> g.tournament_id OR s.name <> g.section`)).toEqual([{ n: 0 }])
  })

  it('running the fill again changes nothing', () => {
    const db = openMigratedDb({ files: before })
    seed(db)
    applyMigrations(db, the0094)
    const games = all(db, 'SELECT * FROM tournament_games ORDER BY id')
    const sections = all(db, 'SELECT * FROM tournament_sections ORDER BY id')
    const stmts = splitSql(readFileSync(join(MIGRATIONS_DIR, the0094[0]!), 'utf8')).slice(-2)
    expect(stmts[0]).toMatch(/^INSERT INTO tournament_sections/)
    expect(stmts[1]).toMatch(/^UPDATE tournament_games/)
    for (const s of stmts) db.exec(s)
    expect(all(db, 'SELECT * FROM tournament_games ORDER BY id')).toEqual(games)
    expect(all(db, 'SELECT * FROM tournament_sections ORDER BY id')).toEqual(sections)
  })

  it('works on a database with no games at all', () => {
    const db = openMigratedDb({ files: before })
    expect(() => applyMigrations(db, the0094)).not.toThrow()
  })

  it('holds the two lists and the result reports\' rules', () => {
    const db = openMigratedDb({ files: before })
    seed(db)
    applyMigrations(db, the0094)

    expect(() => db.exec("UPDATE tournaments SET live_state = 'paused' WHERE id = 'event-a'")).toThrow()
    expect(() => db.exec("UPDATE tournaments SET tv_layout = 'grid' WHERE id = 'event-a'")).toThrow()
    db.exec("UPDATE tournaments SET live_state = 'live', current_round = 2, tv_layout = 'all', tv_show_standings = 0 WHERE id = 'event-a'")
    expect(all(db, "SELECT live_state, current_round, tv_layout, tv_show_standings FROM tournaments WHERE id = 'event-a'"))
      .toEqual([{ live_state: 'live', current_round: 2, tv_layout: 'all', tv_show_standings: 0 }])

    const report = (side: string, result: string, status = 'open') =>
      `INSERT INTO result_reports (game_id, tournament_id, round, reporter_member_id, reporter_side, result, status)
       VALUES ('g-open', 'event-a', 1, 'player-one', '${side}', '${result}', '${status}')`
    expect(() => db.exec(report('red', '1-0'))).toThrow()
    expect(() => db.exec(report('white', '1-0 F'))).toThrow()
    expect(() => db.exec(report('white', '1-0', 'maybe'))).toThrow()
    db.exec(report('white', '1-0'))
    // One open report for each game and player; a replaced one stays beside a new open one.
    expect(() => db.exec(report('white', '0-1'))).toThrow()
    db.exec("UPDATE result_reports SET status = 'replaced'")
    db.exec(report('white', '0-1'))
    expect(all(db, 'SELECT status FROM result_reports ORDER BY id')).toEqual([{ status: 'replaced' }, { status: 'open' }])
    expect(all(db, 'SELECT reported_at FROM result_reports')[0]!.reported_at).toBeTruthy()

    // Deleting a game removes its reports, and only those.
    db.exec("DELETE FROM tournament_games WHERE id = 'g-open'")
    expect(all(db, 'SELECT COUNT(*) AS n FROM result_reports')).toEqual([{ n: 0 }])
  })

  it('keys a publication by event, round and section, and checks its links', () => {
    const db = openMigratedDb({ files: before })
    seed(db)
    applyMigrations(db, the0094)
    const sid = (all(db, "SELECT id FROM tournament_sections WHERE tournament_id = 'event-a' AND name = 'Open' AND archived_at IS NULL")[0]!.id) as string
    const pub = (round: number, section = sid, by = 'player-one') =>
      `INSERT INTO round_publications (tournament_id, round, section_id, published_at, published_by) VALUES ('event-a', ${round}, '${section}', '2026-01-10 09:00:00', '${by}')`
    db.exec(pub(1))
    db.exec(pub(2))
    expect(() => db.exec(pub(1))).toThrow()
    expect(() => db.exec(pub(3, 'no-such-section'))).toThrow()
    expect(() => db.exec(pub(3, sid, 'nobody'))).toThrow()
    expect(all(db, 'SELECT round, version FROM round_publications ORDER BY round')).toEqual([{ round: 1, version: 1 }, { round: 2, version: 1 }])
  })
})
