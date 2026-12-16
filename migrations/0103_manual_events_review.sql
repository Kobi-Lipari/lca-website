-- 0103_manual_events_review.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0039_manual_events_review.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.

ALTER TABLE `manual_events` ADD `reviewed_at` text;--> statement-breakpoint
ALTER TABLE `manual_events` ADD `reviewed_by` text;
