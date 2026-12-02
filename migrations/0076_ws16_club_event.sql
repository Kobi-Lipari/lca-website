-- 0076_ws16_club_event.sql
--
-- Written by hand from drizzle-kit's proposal (npm run db:generate -- <name>
-- --custom --number 0076), staged as drizzle/0020_ws16_club_event.sql;
-- drizzle/meta records functions/db/schema.ts as it is. drizzle-kit's own
-- version was refused by the generator: it adds club_id and request_id with
-- REFERENCES but leaves out their ON DELETE SET NULL, which is written here.
-- Edit the schema and generate again rather than editing this file.
--
-- A club tournament announcement carries its club and its event (WS16 part
-- 3, change B, decision 96). Only additions, so no row changes and no table
-- is rebuilt:
-- - five empty columns on newsletter_issues: club_id (set to none when the
--   club is deleted), event_kind ('tournament' or 'listing'), event_id (no
--   foreign key, since it names one of two tables), event_json (the event's
--   facts copied at Start) and request_id (set to none when the request
--   goes); and an index on (event_kind, event_id);
-- - the table announce_requests, a representative's request with its whole
--   draft, for change F, created now so the number is used once. Its status
--   has no CHECK (the values are one constant in domain/mail/announceRequests.ts,
--   checked in code), and at most one request per event is open (asked or
--   being written) at a time.
-- The number 0076 was agreed with the clubs stream on Tuesday, December 1,
-- 2026: 0075 is held for Delete member (decision 95), and 0062 to 0064 are
-- already unused. Whichever of the two merges second renumbers its own
-- drizzle snapshot.

CREATE TABLE `announce_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`event_kind` text NOT NULL,
	`event_id` text NOT NULL,
	`club_id` text,
	`requested_by` text,
	`started_by` text,
	`closed_by` text,
	`subject` text DEFAULT '' NOT NULL,
	`body_html` text DEFAULT '' NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`status` text DEFAULT 'asked' NOT NULL,
	`closed_reason` text,
	`campaign_id` text,
	`sent_count` integer,
	`sent_at` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`requested_by`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`started_by`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`closed_by`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `announce_requests_one_open` ON `announce_requests` (`event_kind`,`event_id`) WHERE status IN ('asked', 'being_written');--> statement-breakpoint
ALTER TABLE `newsletter_issues` ADD `club_id` text REFERENCES clubs(id) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `newsletter_issues` ADD `event_kind` text;--> statement-breakpoint
ALTER TABLE `newsletter_issues` ADD `event_id` text;--> statement-breakpoint
ALTER TABLE `newsletter_issues` ADD `event_json` text;--> statement-breakpoint
ALTER TABLE `newsletter_issues` ADD `request_id` text REFERENCES announce_requests(id) ON DELETE SET NULL;--> statement-breakpoint
CREATE INDEX `newsletter_issues_event` ON `newsletter_issues` (`event_kind`,`event_id`);
