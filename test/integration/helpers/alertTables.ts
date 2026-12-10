// test/integration/helpers/alertTables.ts
//
// The three tables of migration 0101: `notifications` (the outbox), `round_alert_optouts` and `follows`. The test
// database already has them from the migration. The guard test drops them to see the code before the migration, and
// puts them back with createAlertTables. Nothing in the code reads this file.
import { env } from 'cloudflare:test'

const DDL = [
  `CREATE TABLE IF NOT EXISTS notifications (
     id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, channel TEXT NOT NULL DEFAULT 'email',
     member_id TEXT REFERENCES members(id), email TEXT, dedupe_key TEXT UNIQUE, payload_json TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','failed')),
     attempts INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')), sent_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS round_alert_optouts (
     registration_id TEXT NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
     member_id TEXT NOT NULL REFERENCES members(id),
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     PRIMARY KEY (registration_id, member_id))`,
  `CREATE TABLE IF NOT EXISTS follows (
     member_id TEXT NOT NULL REFERENCES members(id),
     target_kind TEXT NOT NULL CHECK (target_kind IN ('player','club','event')),
     target_key TEXT NOT NULL,
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     PRIMARY KEY (member_id, target_kind, target_key))`,
]

export async function createAlertTables(): Promise<void> {
  for (const sql of DDL) await env.DB.prepare(sql).run()
}

export async function clearAlertTables(): Promise<void> {
  for (const t of ['notifications', 'round_alert_optouts', 'follows']) await env.DB.prepare(`DELETE FROM ${t}`).run()
}

export async function dropAlertTables(): Promise<void> {
  for (const t of ['notifications', 'round_alert_optouts', 'follows']) await env.DB.prepare(`DROP TABLE IF EXISTS ${t}`).run()
}
