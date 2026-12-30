-- 0115_stripe_refunds.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0052_stripe_refunds.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.

CREATE TABLE `stripe_refunds` (
	`id` text PRIMARY KEY NOT NULL,
	`payment_intent` text,
	`charge_id` text,
	`amount_cents` integer NOT NULL,
	`status` text NOT NULL,
	`refunded_at` text,
	`recorded_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_stripe_refunds_payment_intent` ON `stripe_refunds` (`payment_intent`);
