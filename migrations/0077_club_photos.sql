-- 0077_club_photos.sql
--
-- Hand-written migration (npm run db:generate -- <name> --custom), staged as
-- drizzle/0022_club_photos.sql. drizzle/meta now records functions/db/schema.ts as it
-- is, so write the SQL that brings the database to match it. Triggers, data
-- changes and table rebuilds belong here; see migrations/README.md.
--
-- Edited by hand (migrations/README.md: a table that references another
-- table is written by hand with --custom). WS09 step 36, a club's photos, as
-- the brief's data model writes the table: club_photos, at most six a club
-- (held by the upload, functions/api/admin/clubs/[id]/photos.ts), each with
-- its key in the CLUB_LOGOS bucket and a caption, which is the photo's alt
-- text and so required; share_crop stays empty, since photo 1 is cropped at
-- its centre; and an index on (club_id, sort), the order the page and the
-- editor read them in. One table and one index are added; no table is
-- rebuilt and no row is changed.
--
-- No reference has a delete action, as the brief writes them (NO ACTION):
-- the club delete removes a club's rows (and their pictures in the bucket)
-- before the club, and the member delete sets added_by to NULL before the
-- member (functions/api/admin/clubs/[id].ts and
-- functions/api/admin/members/[id].ts). Both go on with one log line while
-- this table is not there yet.
--
-- The number 0077 was given by the mail stream's lead on Wednesday,
-- December 2, 2026; 0071 to 0076 are taken, and 0075 is held for the mail
-- stream.
--
-- drizzle-kit's own version, which must not run as it is (it rebuilds tables
-- or switches foreign keys off). Work from it:
--
-- CREATE TABLE `club_photos` (
-- 	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
-- 	`club_id` text NOT NULL,
-- 	`r2_key` text NOT NULL,
-- 	`caption` text NOT NULL,
-- 	`share_crop` text,
-- 	`sort` integer DEFAULT 0 NOT NULL,
-- 	`added_by` text,
-- 	`created_at` text DEFAULT (datetime('now')) NOT NULL,
-- 	FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON UPDATE no action ON DELETE no action,
-- 	FOREIGN KEY (`added_by`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action
-- );
-- --> statement-breakpoint
-- CREATE INDEX `idx_club_photos_club` ON `club_photos` (`club_id`,`sort`);

CREATE TABLE club_photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  club_id TEXT NOT NULL REFERENCES clubs(id),
  r2_key TEXT NOT NULL,
  caption TEXT NOT NULL,
  share_crop TEXT,
  sort INTEGER NOT NULL DEFAULT 0,
  added_by TEXT REFERENCES members(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_club_photos_club ON club_photos (club_id, sort);
