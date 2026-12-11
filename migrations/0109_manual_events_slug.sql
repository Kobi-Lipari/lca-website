-- 0109_manual_events_slug.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0042_manual_events_slug.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file. Edited by hand after it was generated: the backfill
-- below runs between the column and its unique index, so the index is made over
-- filled rows. Each existing row's slug is its title in lower case with spaces
-- and common punctuation turned to hyphens (at most 48 characters), its start
-- date, and the first eight characters after "manual-" in its id, so two rows
-- never share one; a row made after this migration gets its slug from
-- functions/utils/events/manualSlug.ts. Only rows with no slug are touched, so
-- running it twice changes nothing.

ALTER TABLE `manual_events` ADD `slug` text;--> statement-breakpoint
UPDATE manual_events SET slug = substr(
    replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(lower(name),
      ' ', '-'), '.', ''), ',', ''), '''', ''), '&', 'and'), '/', '-'), '(', ''), ')', ''), ':', ''), '!', ''), '"', ''), '--', '-'),
    1, 48) || '-' || start_date || '-' || substr(id, 8, 8)
  WHERE slug IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `idx_manual_events_slug` ON `manual_events` (`slug`);
