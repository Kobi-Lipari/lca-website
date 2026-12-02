-- 0074_send_later.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0019_send_later.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.
--
-- Sending the newsletter later (ws16-sending-next.md, rules 13 and 21). Two
-- empty columns on newsletter_issues, so no row changes:
-- started_words_hash, the hash of the words a letter's own Start wrote, and
-- send_choice, who a scheduled letter goes to.
-- The number 0074 was agreed with the clubs stream on Tuesday, December 1, 2026.

ALTER TABLE `newsletter_issues` ADD `started_words_hash` text;--> statement-breakpoint
ALTER TABLE `newsletter_issues` ADD `send_choice` text;
