-- 0101_follows.sql
--
-- Hand-written migration (npm run db:generate -- <name> --custom), staged as
-- drizzle/0037_follows.sql. drizzle/meta now records functions/db/schema.ts as it
-- is, so write the SQL that brings the database to match it. Triggers, data
-- changes and table rebuilds belong here; see migrations/README.md.
--
-- Follows (WS07), additive only: one new table and its index, nothing rebuilt, nothing dropped. A follow is one
-- signed-in person's mark on a player (by US Chess ID), a club or an event (by id). It is private to the follower:
-- no public answer reads this table, and a follower's rows go with the follower (ON DELETE CASCADE), so deleting a
-- member leaves nothing behind. target_kind is held by a CHECK on the new table, which SQLite accepts in CREATE
-- TABLE. idx_follows_target finds the followers of one target, for the round emails to followers (followerAlerts).
-- Nothing reads the table until the follows endpoint lands; a database that lacks it answers an empty list.

CREATE TABLE `follows` (
	`member_id` text NOT NULL,
	`target_kind` text NOT NULL CHECK (`target_kind` IN ('player', 'club', 'event')),
	`target_key` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	PRIMARY KEY(`member_id`, `target_kind`, `target_key`),
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_follows_target` ON `follows` (`target_kind`,`target_key`);
