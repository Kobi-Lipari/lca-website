-- 0097_news_rebuild.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0034_news_rebuild.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.

ALTER TABLE `lca_posts` ADD `category` text;--> statement-breakpoint
ALTER TABLE `lca_posts` ADD `source` text DEFAULT 'lca' NOT NULL;--> statement-breakpoint
ALTER TABLE `lca_posts` ADD `facebook_post_id` text;--> statement-breakpoint
ALTER TABLE `lca_posts` ADD `facebook_url` text;--> statement-breakpoint
ALTER TABLE `lca_posts` ADD `facebook_created_at` text;--> statement-breakpoint
ALTER TABLE `lca_posts` ADD `promoted_at` text;--> statement-breakpoint
ALTER TABLE `lca_posts` ADD `promoted_by` text REFERENCES members(id);--> statement-breakpoint
ALTER TABLE `lca_posts` ADD `hidden_at` text;--> statement-breakpoint
ALTER TABLE `lca_posts` ADD `hidden_by` text REFERENCES members(id);--> statement-breakpoint
ALTER TABLE `lca_posts` ADD `pinned_until` text;--> statement-breakpoint
CREATE UNIQUE INDEX `idx_lca_posts_facebook` ON `lca_posts` (`facebook_post_id`) WHERE "lca_posts"."facebook_post_id" IS NOT NULL;
