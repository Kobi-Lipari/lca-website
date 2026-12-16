-- 0075_member_delete.sql
--
-- Hand-written migration (npm run db:generate -- member delete --custom
-- --number 0075), staged as drizzle/0020_member_delete.sql and recorded,
-- once main's 0076 was taken in, as entry 21 of drizzle/meta/_journal.json
-- with drizzle/meta/0021_snapshot.json. The number 0075 is held for the
-- member delete (decision 95); main's 0076 came after it.
--
-- The admin's member delete keeps two kinds of record once the member is
-- gone, each with the member's name as it was:
--
-- 1. The activity log lines the member wrote. actor_id and actor_email were
--    NOT NULL, so a line could never outlive its actor. The table is rebuilt
--    with both nullable and a new actor_label: on delete, actor_label gets
--    the member's full name and actor_id and actor_email are emptied.
--    Every row and the three indexes are kept as they were. No table points
--    at admin_audit_log and no trigger reads it, so dropping the old table
--    takes nothing else with it.
-- 2. Completed and failed payments. member_id has been nullable since 0019;
--    the new payer_name holds the payer's name once member_id is emptied.
--
-- And one column the delete reads: payments.checkout_at, the time a
-- checkout last began for the row. "Pay now" and a place offered from the
-- waiting list reuse an older pending row, so its created_at says nothing
-- of a checkout begun today. Every checkout writes it; a row from before
-- has none, and the delete reads created_at for it.
--
-- Nothing switches foreign keys off: the new table's references to members
-- are checked as each row is copied, and every copied row already met them.

CREATE TABLE admin_audit_log_0075 (
  id               TEXT PRIMARY KEY,
  actor_id         TEXT REFERENCES members(id),
  actor_email      TEXT,
  actor_label      TEXT,
  action           TEXT NOT NULL,
  target_member_id TEXT REFERENCES members(id),
  target_label     TEXT,
  detail           TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO admin_audit_log_0075 (id, actor_id, actor_email, actor_label, action, target_member_id, target_label, detail, created_at)
  SELECT id, actor_id, actor_email, NULL, action, target_member_id, target_label, detail, created_at
    FROM admin_audit_log;

DROP TABLE admin_audit_log;

ALTER TABLE admin_audit_log_0075 RENAME TO admin_audit_log;

CREATE INDEX idx_admin_audit_created
  ON admin_audit_log(created_at DESC);
CREATE INDEX idx_admin_audit_actor
  ON admin_audit_log(actor_id, created_at DESC);
CREATE INDEX idx_admin_audit_action
  ON admin_audit_log(action, created_at DESC);

ALTER TABLE payments ADD COLUMN payer_name TEXT;

ALTER TABLE payments ADD COLUMN checkout_at TEXT;
