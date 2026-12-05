-- 0087_name_parts.sql
--
-- Hand-written migration (npm run db:generate -- <name> --custom), staged as
-- drizzle/0029_name_parts.sql. drizzle/meta now records functions/db/schema.ts as it
-- is, so write the SQL that brings the database to match it. Triggers, data
-- changes and table rebuilds belong here; see migrations/README.md.
--
-- A member's first and last name, beside the one-line full_name, which stays
-- as it is and is still written. Additive only: three columns added with
-- ALTER TABLE, never a rebuild of members, which other tables cascade from.
-- No row is changed here. Each name is split later by the rules in
-- domain/members/nameParts.ts, which are tested; until then every new
-- column is null.
--
-- first_name, last_name: the parts. A part may be '' for a person with one
-- name.
-- name_check: how the parts came to be. 'auto' when the rules split a
-- one-line name and are sure, 'check' when they are not and the parts are a
-- best guess, 'confirmed' when a person typed or confirmed them, or null
-- while the name is not split. Two triggers hold it to those values, as
-- 0057 does for role and membership_status, so the list can change later
-- with DROP TRIGGER and CREATE TRIGGER and no rebuild.

ALTER TABLE `members` ADD `first_name` text;
ALTER TABLE `members` ADD `last_name` text;
ALTER TABLE `members` ADD `name_check` text;
CREATE INDEX `idx_members_name_check` ON `members` (`name_check`);

DROP TRIGGER IF EXISTS members_name_check_insert;
CREATE TRIGGER members_name_check_insert BEFORE INSERT ON members
WHEN NEW.name_check IS NOT NULL AND NEW.name_check NOT IN ('auto', 'check', 'confirmed')
BEGIN
  SELECT RAISE(ABORT, 'members: name_check not allowed');
END;

DROP TRIGGER IF EXISTS members_name_check_update;
CREATE TRIGGER members_name_check_update BEFORE UPDATE OF name_check ON members
WHEN NEW.name_check IS NOT NULL AND NEW.name_check NOT IN ('auto', 'check', 'confirmed')
BEGIN
  SELECT RAISE(ABORT, 'members: name_check not allowed');
END;
