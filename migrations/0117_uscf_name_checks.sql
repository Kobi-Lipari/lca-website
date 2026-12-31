-- 0117_uscf_name_checks.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0054_uscf_name_checks.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.

CREATE TABLE `uscf_name_checks` (
	`member_id` text PRIMARY KEY NOT NULL,
	`uscf_id` text NOT NULL,
	`uscf_name` text,
	`state` text NOT NULL,
	`saved_at` text DEFAULT (datetime('now')) NOT NULL,
	`marked_by` text,
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE cascade
);
