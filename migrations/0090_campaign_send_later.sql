-- 0090_campaign_send_later.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0031_campaign_send_later.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.
--
-- Edited by hand in one place: the CHECK on status, which functions/db/schema.ts
-- does not model (its header says why). Running drizzle-kit generate again
-- still reports no schema changes.
--
-- A letter to chosen people (Group email, POST /api/admin/campaigns) may be
-- sent later, as the newsletter's letter is. One new table, so no row of any
-- other table changes and no table is rebuilt: email_campaign_schedules, a
-- letter waiting for its time, with what it says, the members picked by id
-- and the addresses typed in (JSON text), the time in UTC, who gave it and
-- who wrote it (each set to none when that account is deleted), where it
-- stands ('waiting', then 'sent' with campaign_id, 'held' with held_reason,
-- or 'stopped'), and how many runs in a row failed to start it
-- (start_tries; at three it is held). No email_campaigns row exists for it
-- until the five-minute worker makes its send, so nothing that reads
-- email_campaigns changes. An index on (status, send_at) serves the
-- worker's read of the letters that are due, and one on campaign_id the
-- Sent list's join from a send to the letter it came from.
-- First made as 0084, the number the mail work's lead gave on Friday,
-- December 4, 2026; renumbered 0090 on Monday, December 7, 2026, after the
-- files main had taken by then, up to 0089.

CREATE TABLE `email_campaign_schedules` (
	`id` text PRIMARY KEY NOT NULL,
	`subject` text NOT NULL,
	`body_html` text NOT NULL,
	`member_ids` text DEFAULT '[]' NOT NULL,
	`extra_emails` text DEFAULT '[]' NOT NULL,
	`total_recipients` integer DEFAULT 0 NOT NULL,
	`send_at` text NOT NULL,
	`scheduled_by` text,
	`scheduled_at` text DEFAULT (datetime('now')) NOT NULL,
	`created_by` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`status` text DEFAULT 'waiting' NOT NULL CHECK (`status` IN ('waiting', 'sent', 'held', 'stopped')),
	`held_reason` text,
	`ended_at` text,
	`campaign_id` text,
	`start_tries` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`scheduled_by`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`created_by`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `idx_campaign_schedules_due` ON `email_campaign_schedules` (`status`,`send_at`);--> statement-breakpoint
CREATE INDEX `idx_campaign_schedules_campaign` ON `email_campaign_schedules` (`campaign_id`);
