// test/unit/migration-0093-events-slug.test.ts
//
// Migration 0093 (the events' address parts) on a real SQLite database built
// from migrations/*.sql: clearinghouse and tournaments each gain a nullable
// slug column with a unique index, and the backfill gives every row it finds
// its own id as its slug. Running the backfill again changes nothing, and
// nothing else in a row moves. Every name here is made up.
import { describe, expect, it } from 'vitest'
import { applyMigrations, migrationFiles, openMigratedDb } from './helpers/sqlite'

const before = migrationFiles().filter((f) => f < '0093')
const the0093 = migrationFiles().filter((f) => f.startsWith('0093'))

describe('migration 0093', () => {
  it('is one file, the events slug', () => {
    expect(the0093).toEqual(['0093_events_slug.sql'])
  })

  it('adds a nullable slug to both tables and gives each existing row its id', () => {
    const db = openMigratedDb({ files: before })
    db.exec(`INSERT INTO clearinghouse (id, name, start_date, state) VALUES
      ('bayou-open-2027-01-16', 'Bayou Open', '2027-01-16', 'LA'),
      ('river-quick-2027-02-06', 'River Quick', '2027-02-06', 'MS')`)
    db.exec("INSERT INTO tournaments (id, name, location, date) VALUES ('spring-open-2027', 'Spring Open', 'Houma, LA', '2027-03-06')")
    const partnersBefore = db.prepare('SELECT * FROM clearinghouse ORDER BY id').all()

    applyMigrations(db, the0093)

    const slugColumn = (table: string) => (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string; type: string; notnull: number }>).find((c) => c.name === 'slug')
    expect(slugColumn('clearinghouse')).toMatchObject({ type: 'TEXT', notnull: 0 })
    expect(slugColumn('tournaments')).toMatchObject({ type: 'TEXT', notnull: 0 })
    const partners = db.prepare('SELECT id, slug FROM clearinghouse ORDER BY id').all()
    expect(partners).toEqual([
      { id: 'bayou-open-2027-01-16', slug: 'bayou-open-2027-01-16' },
      { id: 'river-quick-2027-02-06', slug: 'river-quick-2027-02-06' },
    ])
    expect(db.prepare("SELECT slug FROM tournaments WHERE id = 'spring-open-2027'").get()).toEqual({ slug: 'spring-open-2027' })
    // No other value of a listing moved.
    const withoutSlug = (r: Record<string, unknown>) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'slug'))
    expect((db.prepare('SELECT * FROM clearinghouse ORDER BY id').all() as Array<Record<string, unknown>>).map(withoutSlug)).toEqual(partnersBefore)
  })

  it('holds a slug to one row, lets many rows have none, and the backfill touches only rows with none', () => {
    const db = openMigratedDb({ files: before })
    applyMigrations(db, the0093)
    db.exec("INSERT INTO clearinghouse (id, slug, name, start_date) VALUES ('a-2027-01-01', 'kept-address', 'A', '2027-01-01')")
    expect(() => db.exec("INSERT INTO clearinghouse (id, slug, name, start_date) VALUES ('b-2027-01-01', 'kept-address', 'B', '2027-01-01')")).toThrow(/UNIQUE/)
    db.exec("INSERT INTO clearinghouse (id, name, start_date) VALUES ('c-2027-01-01', 'C', '2027-01-01'), ('d-2027-01-01', 'D', '2027-01-01')")
    expect(db.prepare('SELECT COUNT(*) AS n FROM clearinghouse WHERE slug IS NULL').get()).toEqual({ n: 2 })
    // The backfill again: a slug already set stays, the two with none take their ids.
    db.exec('UPDATE clearinghouse SET slug = id WHERE slug IS NULL')
    expect(db.prepare('SELECT id, slug FROM clearinghouse ORDER BY id').all()).toEqual([
      { id: 'a-2027-01-01', slug: 'kept-address' },
      { id: 'c-2027-01-01', slug: 'c-2027-01-01' },
      { id: 'd-2027-01-01', slug: 'd-2027-01-01' },
    ])
  })
})
