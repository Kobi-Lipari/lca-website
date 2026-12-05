-- 0085_board_bios.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0028_board_bios.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.

ALTER TABLE `board_members` ADD `bio` text;--> statement-breakpoint
ALTER TABLE `members` ADD `board_bio` text;
