-- 0079_entrant_sends.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0023_entrant_sends.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.
--
-- Two new tables for "Email all entrants" on an event's page: entrant_sends,
-- one row for each press (who started it, a fingerprint of the message, its
-- subject and words, and its counts), and entrant_send_rows, one row for each
-- entrant it goes to, so the five-minute run of workers/daily-emails finishes
-- what the request could not. No existing table or row is changed. An event's
-- delete takes its sends and their rows.

CREATE TABLE `entrant_send_rows` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`send_id` text NOT NULL,
	`email` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`claimed_at` text,
	FOREIGN KEY (`send_id`) REFERENCES `entrant_sends`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_entrant_send_rows_send` ON `entrant_send_rows` (`send_id`,`status`);--> statement-breakpoint
CREATE TABLE `entrant_sends` (
	`id` text PRIMARY KEY NOT NULL,
	`tournament_id` text NOT NULL,
	`started_by` text NOT NULL,
	`message_key` text NOT NULL,
	`subject` text NOT NULL,
	`body` text NOT NULL,
	`status` text DEFAULT 'sending' NOT NULL,
	`total` integer DEFAULT 0 NOT NULL,
	`sent_count` integer DEFAULT 0 NOT NULL,
	`failed_count` integer DEFAULT 0 NOT NULL,
	`left_count` integer DEFAULT 0 NOT NULL,
	`started_at` text DEFAULT (datetime('now')) NOT NULL,
	`finished_at` text,
	FOREIGN KEY (`tournament_id`) REFERENCES `tournaments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_entrant_sends_tournament` ON `entrant_sends` (`tournament_id`,`started_at`);--> statement-breakpoint
CREATE INDEX `idx_entrant_sends_status` ON `entrant_sends` (`status`);
