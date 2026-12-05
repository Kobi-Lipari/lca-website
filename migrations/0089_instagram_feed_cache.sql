-- 0089_instagram_feed_cache.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0029_instagram_feed_cache.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.
--
-- The last Instagram posts the site read, kept in one row (id 1), so the home
-- page's Instagram section can show them when Instagram does not answer, as
-- facebook_feed_cache (0023) does for the Facebook feed. A new table only; no
-- other table is changed. GET /api/instagram-posts writes the row the first
-- time it reads posts, so the table starts empty.

CREATE TABLE `instagram_feed_cache` (
	`id` integer PRIMARY KEY NOT NULL,
	`posts_json` text DEFAULT '[]' NOT NULL,
	`cached_at` text
);
