-- 0086_newsletter_logo.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0026_newsletter_logo.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.
--
-- The newsletter's "Add the official LCA logo", one choice kept with each
-- letter. One column is added, empty for every letter that has one now; no
-- table is rebuilt and no row is changed. Empty or 1 shows the logo, so every
-- saved draft, template and scheduled newsletter shows it from now on; only
-- 0, a person's choice, hides it. A tournament announcement never shows it.

ALTER TABLE `newsletter_issues` ADD `show_logo` integer;
