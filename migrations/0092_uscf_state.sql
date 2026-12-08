-- 0092_uscf_state.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0033_uscf_state.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.
--
-- The state US Chess holds for each player, which the rating report writes
-- into the upload file (D_STATE). One column is added, empty for every member
-- now; no table is rebuilt and no row is changed. The nightly rating check and
-- the lookup made when an ID is added fill it in, two capital letters or null.

ALTER TABLE `members` ADD `uscf_state` text;
