-- 0094_live_mode.sql
--
-- Hand-written migration (npm run db:generate -- <name> --custom), staged as
-- drizzle/0034_live_mode.sql. drizzle/meta now records functions/db/schema.ts as it
-- is, so write the SQL that brings the database to match it. Triggers, data
-- changes and table rebuilds belong here; see migrations/README.md.
--
-- Live mode's data model (WS07), additive only: no table is rebuilt, no
-- column or row is dropped, and nothing here is read by the code until the
-- live mode work lands. Nothing runs against production by hand; the merge
-- workflow applies it like every file here.
--
-- tournaments: live_state ('idle', 'live' or 'finished'; every event starts
-- 'idle'), current_round, tv_layout ('cycle' or 'all') and tv_show_standings
-- (1). The two lists are CHECKs on the new columns, which SQLite accepts in
-- ADD COLUMN; every existing row takes the default, which passes them.
-- tournament_sections.room_note: where a section plays, empty until set.
-- tournament_games: section_id, result_confirmed_by and result_confirmed_at,
-- all empty until written, apart from section_id, filled below.
-- round_publications and result_reports: new, empty tables.
--
-- The fill of tournament_games.section_id gives every game the section row
-- of its name: the live row of that name, else the latest archived one (the
-- order 0053 uses for entries). 0053 made an archived row for each name a
-- game used then; a game written since under a name with no row gets an
-- archived row first, so no game is left without one. Names are matched as
-- stored. `section` is not touched and stays written beside the new column.
-- Both statements change only rows still without a section_id, so a second
-- run adds and changes nothing.

ALTER TABLE `tournaments` ADD `live_state` text DEFAULT 'idle' NOT NULL CHECK (`live_state` IN ('idle', 'live', 'finished'));
--> statement-breakpoint
ALTER TABLE `tournaments` ADD `current_round` integer;
--> statement-breakpoint
ALTER TABLE `tournaments` ADD `tv_layout` text DEFAULT 'cycle' NOT NULL CHECK (`tv_layout` IN ('cycle', 'all'));
--> statement-breakpoint
ALTER TABLE `tournaments` ADD `tv_show_standings` integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE `tournament_sections` ADD `room_note` text;
--> statement-breakpoint
ALTER TABLE `tournament_games` ADD `section_id` text REFERENCES tournament_sections(id);
--> statement-breakpoint
ALTER TABLE `tournament_games` ADD `result_confirmed_by` text REFERENCES members(id);
--> statement-breakpoint
ALTER TABLE `tournament_games` ADD `result_confirmed_at` text;
--> statement-breakpoint
CREATE TABLE `round_publications` (
	`tournament_id` text NOT NULL,
	`round` integer NOT NULL,
	`section_id` text NOT NULL,
	`published_at` text NOT NULL,
	`published_by` text,
	`version` integer DEFAULT 1 NOT NULL,
	PRIMARY KEY(`tournament_id`, `round`, `section_id`),
	FOREIGN KEY (`tournament_id`) REFERENCES `tournaments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`section_id`) REFERENCES `tournament_sections`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`published_by`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `result_reports` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`game_id` text NOT NULL,
	`tournament_id` text NOT NULL,
	`round` integer NOT NULL,
	`reporter_member_id` text NOT NULL,
	`reporter_side` text NOT NULL CHECK (`reporter_side` IN ('white', 'black')),
	`result` text NOT NULL CHECK (`result` IN ('1-0', '0-1', '1/2-1/2')),
	`status` text DEFAULT 'open' NOT NULL CHECK (`status` IN ('open', 'accepted', 'overridden', 'replaced')),
	`reported_at` text DEFAULT (datetime('now')) NOT NULL,
	`resolved_by` text,
	`resolved_at` text,
	FOREIGN KEY (`game_id`) REFERENCES `tournament_games`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tournament_id`) REFERENCES `tournaments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reporter_member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`resolved_by`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_result_reports_open` ON `result_reports` (`game_id`,`reporter_member_id`) WHERE status = 'open';
--> statement-breakpoint
CREATE INDEX `idx_result_reports_queue` ON `result_reports` (`tournament_id`,`round`,`status`);
--> statement-breakpoint
INSERT INTO tournament_sections (tournament_id, name, archived_at)
SELECT DISTINCT g.tournament_id, g.section, datetime('now')
FROM tournament_games g
WHERE g.section_id IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM tournament_sections s
    WHERE s.tournament_id = g.tournament_id AND s.name = g.section
  );
--> statement-breakpoint
UPDATE tournament_games
SET section_id = (
  SELECT s.id FROM tournament_sections s
  WHERE s.tournament_id = tournament_games.tournament_id AND s.name = tournament_games.section
  ORDER BY s.archived_at IS NOT NULL, s.archived_at DESC, s.created_at DESC, s.rowid DESC
  LIMIT 1
)
WHERE section_id IS NULL;
