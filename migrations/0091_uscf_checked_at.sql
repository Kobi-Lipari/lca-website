-- 0091_uscf_checked_at.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0031_uscf_checked_at.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.
--
-- When the US Chess lookup last answered for a member, found or not, kept apart
-- from when a rating was last confirmed. The nightly pass orders its queue by
-- this column from now on, and an answer that found nothing writes it alone, so
-- uscf_rating_updated_at, which the dashboard shows as "Updated", is only ever
-- the time a rating was confirmed. One column is added and filled from
-- uscf_rating_updated_at for every member, so the queue's order is the same as
-- before; no table is rebuilt. The UPDATE below is the one line written by hand.

ALTER TABLE `members` ADD `uscf_checked_at` text;--> statement-breakpoint
UPDATE `members` SET `uscf_checked_at` = `uscf_rating_updated_at` WHERE `uscf_rating_updated_at` IS NOT NULL;
