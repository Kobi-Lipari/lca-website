-- 0112_mail_archive_search.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0049_mail_archive_search.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.

ALTER TABLE `mail_archive` ADD `search_text` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `mail_archive` ADD `likely_junk` integer DEFAULT 0 NOT NULL;
