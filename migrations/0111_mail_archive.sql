-- 0111_mail_archive.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0048_mail_archive.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.

CREATE TABLE `mail_archive` (
	`id` text PRIMARY KEY NOT NULL,
	`received_at` text DEFAULT (datetime('now')) NOT NULL,
	`direction` text DEFAULT 'in' NOT NULL,
	`envelope_from` text DEFAULT '' NOT NULL,
	`envelope_to` text DEFAULT '' NOT NULL,
	`header_from` text,
	`header_to` text,
	`header_cc` text,
	`subject` text,
	`size` integer DEFAULT 0 NOT NULL,
	`has_attachments` integer DEFAULT 0 NOT NULL,
	`snippet` text DEFAULT '' NOT NULL,
	`r2_key` text,
	`forward_status` text DEFAULT 'pending' NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_mail_archive_received` ON `mail_archive` (`received_at`);--> statement-breakpoint
CREATE INDEX `idx_mail_archive_to` ON `mail_archive` (`envelope_to`,`received_at`);--> statement-breakpoint
CREATE INDEX `idx_mail_archive_from` ON `mail_archive` (`envelope_from`,`received_at`);--> statement-breakpoint
CREATE TABLE `mail_archive_routes` (
	`address` text PRIMARY KEY NOT NULL,
	`destinations` text DEFAULT '[]' NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
