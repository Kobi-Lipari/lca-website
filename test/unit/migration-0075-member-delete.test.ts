// test/unit/migration-0075-member-delete.test.ts
//
// Migration 0075 (the member delete, decision 95) on a real SQLite database
// built from migrations/*.sql:
// - admin_audit_log is rebuilt with actor_id and actor_email nullable and a
//   new actor_label; every row written before it comes through as it was;
// - the three indexes are there again, on the same columns;
// - the new table still checks its references to members;
// - payments gains payer_name and checkout_at, and its rows keep every other
//   value;
// - it runs after 0076, as production runs it: main's 0076 is applied
//   there before this change merges.
// Every name and address here is made up.
import { describe, expect, it } from 'vitest'
import type { DatabaseSync } from 'node:sqlite'
import { applyMigrations, migrationFiles, openMigratedDb } from './helpers/sqlite'

// Every other file, 0076 among them, before 0075: the order production runs them in. The club photos' 0077 merged
// after this change, so production runs it after 0075, and it is left out here with any later file.
const before = migrationFiles().filter((f) => !f.startsWith('0075') && f < '0077')
const the0075 = migrationFiles().filter((f) => f.startsWith('0075'))

function columns(db: DatabaseSync, table: string): Array<{ name: string; notnull: number }> {
  return db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string; notnull: number }>
}

describe('migration 0075', () => {
  it('is one file, the member delete, and runs here after 0076', () => {
    expect(the0075).toEqual(['0075_member_delete.sql'])
    expect(before.at(-1)).toBe('0076_ws16_club_event.sql')
  })

  it('keeps every activity log line and payment written before it, and makes the actor columns nullable', () => {
    const db = openMigratedDb({ files: before })
    db.exec("INSERT INTO members (id, email, full_name, role) VALUES ('admin-sample', 'admin.sample@example.org', 'Admin Sample', 'lca_admin')")
    db.exec("INSERT INTO members (id, email, full_name) VALUES ('player-one', 'player.one@example.org', 'Player One')")
    db.exec(`INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_member_id, target_label, detail, created_at)
      VALUES ('aud-1', 'admin-sample', 'admin.sample@example.org', 'role_change', 'player-one', 'Player One', '{"from":"member"}', '2026-11-20 18:00:00')`)
    db.exec(`INSERT INTO payments (id, member_id, amount, type, reference_id, status, created_at)
      VALUES ('pay-1', 'player-one', 25, 'membership', 'example-reference', 'completed', '2026-11-21 18:00:00')`)
    const auditBefore = db.prepare('SELECT * FROM admin_audit_log ORDER BY id').all()
    const paymentsBefore = db.prepare('SELECT * FROM payments ORDER BY id').all()

    applyMigrations(db, the0075)

    expect(db.prepare('SELECT id, actor_id, actor_email, action, target_member_id, target_label, detail, created_at FROM admin_audit_log ORDER BY id').all()).toEqual(auditBefore)
    expect(db.prepare('SELECT actor_label FROM admin_audit_log').all()).toEqual([{ actor_label: null }])
    const audit = Object.fromEntries(columns(db, 'admin_audit_log').map((c) => [c.name, c.notnull]))
    expect(audit).toMatchObject({ actor_id: 0, actor_email: 0, actor_label: 0, action: 1, created_at: 1 })

    const { payer_name: payerName, checkout_at: checkoutAt, ...rest } = db.prepare("SELECT * FROM payments WHERE id = 'pay-1'").get() as Record<string, unknown>
    expect(payerName).toBeNull()
    expect(checkoutAt).toBeNull()
    expect([rest]).toEqual(paymentsBefore)

    // A line whose actor is gone: no id, no address, the name kept.
    db.exec("INSERT INTO admin_audit_log (id, actor_id, actor_email, actor_label, action) VALUES ('aud-2', NULL, NULL, 'Player One', 'club_edit')")
    expect(db.prepare("SELECT actor_label FROM admin_audit_log WHERE id = 'aud-2'").get()).toEqual({ actor_label: 'Player One' })
  })

  it('puts the three indexes back on the same columns', () => {
    const db = openMigratedDb()
    const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'admin_audit_log' AND name NOT LIKE 'sqlite_autoindex%' ORDER BY name").all() as Array<{ name: string }>
    expect(indexes.map((i) => i.name)).toEqual(['idx_admin_audit_action', 'idx_admin_audit_actor', 'idx_admin_audit_created'])
    const on = (name: string) => (db.prepare(`PRAGMA index_info(${name})`).all() as Array<{ name: string }>).map((c) => c.name)
    expect(on('idx_admin_audit_created')).toEqual(['created_at'])
    expect(on('idx_admin_audit_actor')).toEqual(['actor_id', 'created_at'])
    expect(on('idx_admin_audit_action')).toEqual(['action', 'created_at'])
  })

  it('still checks the activity log\'s references to members', () => {
    const db = openMigratedDb()
    expect(() => db.exec("INSERT INTO admin_audit_log (id, actor_id, actor_email, action) VALUES ('aud-x', 'no-such-member', 'person@example.org', 'club_edit')")).toThrow(/FOREIGN KEY/)
    expect(() => db.exec("INSERT INTO admin_audit_log (id, action, target_member_id) VALUES ('aud-y', 'club_edit', 'no-such-member')")).toThrow(/FOREIGN KEY/)
  })
})
