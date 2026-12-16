-- 0108_alert_indexes.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0042_alert_indexes.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.
--
-- Hand-edited after that: IF NOT EXISTS on each statement, so a second run adds
-- and changes nothing. Two indexes on the alert tables of 0101 (WS07), additive
-- only: follows by target, for the read of who follows a player or an event,
-- and notifications by kind and status, for the sender's read of what is
-- queued and the cleanup's of what is old.

CREATE INDEX IF NOT EXISTS `idx_follows_target` ON `follows` (`target_kind`,`target_key`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_notifications_kind_status` ON `notifications` (`kind`,`status`);
