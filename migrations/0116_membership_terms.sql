-- 0116_membership_terms.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0053_membership_terms.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.

CREATE TABLE `membership_terms` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`member_id` text NOT NULL,
	`payment_id` text,
	`kind` text NOT NULL,
	`tier` text,
	`day` text NOT NULL,
	`before_status` text NOT NULL,
	`before_expiry` text,
	`before_type` text,
	`given_expiry` text,
	`after_expiry` text,
	`after_type` text,
	`taken_back_at` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_membership_terms_member` ON `membership_terms` (`member_id`);--> statement-breakpoint
CREATE INDEX `idx_membership_terms_payment` ON `membership_terms` (`payment_id`);
