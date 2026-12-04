-- 0084_campaign_send_later.sql
--
-- Written by hand from drizzle-kit's proposal (npm run db:generate -- <name>
-- --custom --number 0084), staged as drizzle/0026_campaign_send_later.sql;
-- drizzle/meta records functions/db/schema.ts as it is. drizzle-kit's own
-- version was refused by the generator: it adds scheduled_by with REFERENCES
-- but leaves out its ON DELETE SET NULL, which is written here. Edit the
-- schema and generate again rather than editing this file.
--
-- A letter to chosen people (Group email, POST /api/admin/campaigns) may be
-- sent later, as the newsletter's letter is. Only additions, so no row
-- changes and no table is rebuilt:
-- - four empty columns on email_campaigns: send_at (the instant it is to go,
--   in UTC, in the form of the table's other times), scheduled_by (who gave
--   or last changed that time, set to none when that account is deleted),
--   scheduled_at (when) and held_reason (why it was not sent at its time, in
--   words);
-- - an index on send_at, which the five-minute worker reads.
-- The status keeps its CHECK of 0021 ('sending', 'completed', 'failed'): a
-- new value would mean rebuilding email_campaigns, which
-- email_campaign_recipients references. So a letter waiting for its time is
-- stored as 'failed' with send_at set and no completed_at, a mix no send
-- made before this has, and the answers read it as 'scheduled' (waitingSql
-- in functions/utils/admin/campaignLater.ts).
-- The number 0084 was given by the mail work's lead on Friday, December 4,
-- 2026: 0080 and 0083 are held for the clubs work and 0082 for another
-- pull request, so the gap is expected.
--
-- drizzle-kit's own version, which must not run as it is (it rebuilds tables
-- or switches foreign keys off). Work from it:
--
-- ALTER TABLE `email_campaigns` ADD `send_at` text;--> statement-breakpoint
-- ALTER TABLE `email_campaigns` ADD `scheduled_by` text REFERENCES members(id);--> statement-breakpoint
-- ALTER TABLE `email_campaigns` ADD `scheduled_at` text;--> statement-breakpoint
-- ALTER TABLE `email_campaigns` ADD `held_reason` text;--> statement-breakpoint
-- CREATE INDEX `idx_campaigns_send_at` ON `email_campaigns` (`send_at`);

ALTER TABLE `email_campaigns` ADD `send_at` text;--> statement-breakpoint
ALTER TABLE `email_campaigns` ADD `scheduled_by` text REFERENCES members(id) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `email_campaigns` ADD `scheduled_at` text;--> statement-breakpoint
ALTER TABLE `email_campaigns` ADD `held_reason` text;--> statement-breakpoint
CREATE INDEX `idx_campaigns_send_at` ON `email_campaigns` (`send_at`);
