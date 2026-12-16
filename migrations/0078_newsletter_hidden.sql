-- 0078_newsletter_hidden.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0023_newsletter_hidden.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.
--
-- The newsletter page's "Your last newsletters": a sent newsletter taken out
-- of that list for everyone is marked here. One column is added; no table is
-- rebuilt and no row is changed. A letter never sent is deleted instead, by
-- the page's remove (functions/utils/mail/issues.ts, removeLastIssue).

ALTER TABLE `email_campaigns` ADD `hidden_at` text;
