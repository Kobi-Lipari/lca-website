// test/unit/migration-0090-uscf-checked-at.test.ts
//
// Migration 0090 on a real SQLite database, as on D1: migrations 0001 to
// 0086 run first (0002's seeded members among them), then three members with
// and without a rating's time, then 0090.
// - it adds members.uscf_checked_at, the time a lookup last answered, which
//   orders the rating queue;
// - it fills it from uscf_rating_updated_at, so the queue's order is the same
//   the night after it runs as the night before;
// - a member never looked up keeps no checked time, and no other column of
//   members changes.
// Every name and address here is made up.
import { describe, expect, it } from 'vitest'
import { applyMigrations, migrationFiles, openMigratedDb } from './helpers/sqlite'

const FILE = '0090_uscf_checked_at.sql'

function migrated() {
  const db = openMigratedDb({ files: migrationFiles().filter((f) => f < FILE) })
  const add = db.prepare("INSERT INTO members (id, email, full_name, uscf_id, uscf_rating, uscf_rating_updated_at) VALUES (?, ?, 'Player One', ?, ?, ?)")
  add.run('m-old', 'player-one@example.org', '10000001', 1500, '2026-10-01T12:00:00.000Z')
  add.run('m-new', 'player-two@example.org', '10000002', 1300, '2026-11-01T12:00:00.000Z')
  add.run('m-never', 'player-three@example.org', '10000003', null, null)
  const before = db.prepare('SELECT * FROM members ORDER BY id').all()
  applyMigrations(db, [FILE])
  return { db, before }
}

describe('migration 0090, the rating\'s checked time', () => {
  it('adds uscf_checked_at to members and fills it from the rating\'s time, leaving a member never looked up empty', () => {
    const { db } = migrated()
    const rows = db.prepare("SELECT id, uscf_rating_updated_at, uscf_checked_at FROM members WHERE id LIKE 'm-%' ORDER BY id").all()
    expect(rows).toEqual([
      { id: 'm-never', uscf_rating_updated_at: null, uscf_checked_at: null },
      { id: 'm-new', uscf_rating_updated_at: '2026-11-01T12:00:00.000Z', uscf_checked_at: '2026-11-01T12:00:00.000Z' },
      { id: 'm-old', uscf_rating_updated_at: '2026-10-01T12:00:00.000Z', uscf_checked_at: '2026-10-01T12:00:00.000Z' },
    ])
  })

  it('keeps the queue\'s order: the order by the checked time is the order by the rating\'s time before it ran', () => {
    const { db } = migrated()
    const order = (column: string) =>
      db.prepare(`SELECT id FROM members WHERE id LIKE 'm-%' ORDER BY ${column} IS NOT NULL, ${column}`).all().map((r) => (r as { id: string }).id)
    expect(order('uscf_checked_at')).toEqual(['m-never', 'm-old', 'm-new'])
    expect(order('uscf_checked_at')).toEqual(order('uscf_rating_updated_at'))
  })

  it('changes no other column of members', () => {
    const { db, before } = migrated()
    const after = db.prepare('SELECT * FROM members ORDER BY id').all().map((row) => {
      const rest = { ...(row as Record<string, unknown>) }
      delete rest.uscf_checked_at
      return rest
    })
    expect(after).toEqual(before)
  })
})
