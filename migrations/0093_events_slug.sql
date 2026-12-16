-- 0093_events_slug.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0034_events_slug.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file. Edited by hand after it was written: the two
-- UPDATE statements at the end are the backfill.
--
-- The events list's address parts. A partner listing's page is
-- /tournaments/p/:slug and an LCA event's slug sits beside its id for the
-- list's feeds. Both columns are added empty; the backfill gives every row
-- its own id as its slug. A listing's id is already the sync's
-- lower-case name and start date joined by hyphens (workers/clearinghouse-sync),
-- so it is unique and safe in an address, and an event's id was made the same
-- way. A listing the sync writes after this carries its slug itself. Both
-- statements touch only rows with no slug, so running them twice changes nothing.

ALTER TABLE `clearinghouse` ADD `slug` text;--> statement-breakpoint
CREATE UNIQUE INDEX `idx_clearinghouse_slug` ON `clearinghouse` (`slug`);--> statement-breakpoint
ALTER TABLE `tournaments` ADD `slug` text;--> statement-breakpoint
CREATE UNIQUE INDEX `idx_tournaments_slug` ON `tournaments` (`slug`);--> statement-breakpoint
UPDATE clearinghouse SET slug = id WHERE slug IS NULL;--> statement-breakpoint
UPDATE tournaments SET slug = id WHERE slug IS NULL;
