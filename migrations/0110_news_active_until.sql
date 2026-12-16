-- 0110_news_active_until.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0047_news_active_until.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.

ALTER TABLE `club_news` ADD `active_until` text;--> statement-breakpoint
ALTER TABLE `lca_posts` ADD `active_until` text;
