-- 0102_manual_events.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0038_manual_events.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.

CREATE TABLE `event_merge_overrides` (
	`pair_key` text PRIMARY KEY NOT NULL,
	`created_by` text,
	`created_at` text DEFAULT (datetime('now'))
);
--> statement-breakpoint
CREATE TABLE `manual_events` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text,
	`organizer` text,
	`city` text,
	`state` text,
	`venue` text,
	`rating_system` text,
	`eligibility` text,
	`contact` text,
	`link` text,
	`created_by` text,
	`created_at` text DEFAULT (datetime('now')),
	`updated_at` text DEFAULT (datetime('now'))
);
--> statement-breakpoint
CREATE INDEX `idx_manual_events_start_date` ON `manual_events` (`start_date`);--> statement-breakpoint
CREATE INDEX `idx_manual_events_state` ON `manual_events` (`state`);
