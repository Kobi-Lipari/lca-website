-- 0105_household_orders.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0044_household_orders.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.

CREATE TABLE `registration_order_lines` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`order_id` text NOT NULL,
	`kind` text NOT NULL,
	`member_id` text,
	`registration_id` text,
	`payment_id` text,
	`label` text NOT NULL,
	`amount_cents` integer NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `registration_orders`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_registration_order_lines_order` ON `registration_order_lines` (`order_id`);--> statement-breakpoint
CREATE TABLE `registration_orders` (
	`id` text PRIMARY KEY NOT NULL,
	`payer_member_id` text NOT NULL,
	`tournament_id` text NOT NULL,
	`idempotency_key` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`total_cents` integer NOT NULL,
	`plan_json` text NOT NULL,
	`stripe_session_id` text,
	`checkout_url` text,
	`stripe_payment_intent` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`completed_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_registration_orders_key` ON `registration_orders` (`payer_member_id`,`idempotency_key`);--> statement-breakpoint
CREATE INDEX `idx_registration_orders_session` ON `registration_orders` (`stripe_session_id`);--> statement-breakpoint
CREATE TABLE `stripe_events` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`received_at` text DEFAULT (datetime('now')) NOT NULL
);
