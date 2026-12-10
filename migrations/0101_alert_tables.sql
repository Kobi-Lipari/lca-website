-- 0101_alert_tables.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0038_alert_tables.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.
--
-- Hand-edited after that: IF NOT EXISTS on each statement, so a second run adds
-- and changes nothing, and the CHECKs on target_kind and status, which
-- drizzle-kit does not write (functions/db/schema.ts says why). Each member
-- reference cascades, so the member delete takes the person's follows, queued
-- emails and opt-outs with them.
--
-- Live mode's alerts (WS07), additive only: the outbox of queued emails, the
-- per-entry round email opt-outs and the follows. Nothing here changes a row
-- or table that exists.

CREATE TABLE IF NOT EXISTS `follows` (
	`member_id` text NOT NULL,
	`target_kind` text NOT NULL CHECK (`target_kind` IN ('player', 'club', 'event')),
	`target_key` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	PRIMARY KEY(`member_id`, `target_kind`, `target_key`),
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `notifications` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`channel` text DEFAULT 'email' NOT NULL,
	`member_id` text,
	`email` text,
	`dedupe_key` text,
	`payload_json` text NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL CHECK (`status` IN ('queued', 'sent', 'failed')),
	`attempts` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`sent_at` text,
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `notifications_dedupe_key_unique` ON `notifications` (`dedupe_key`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `round_alert_optouts` (
	`registration_id` text NOT NULL,
	`member_id` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	PRIMARY KEY(`registration_id`, `member_id`),
	FOREIGN KEY (`registration_id`) REFERENCES `registrations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE cascade
);
