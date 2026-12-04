-- 0082_payments_lookups.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0026_payments_lookups.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.

CREATE INDEX `idx_payments_reference_id` ON `payments` (`reference_id`);--> statement-breakpoint
CREATE INDEX `idx_payments_stripe_session_id` ON `payments` (`stripe_session_id`);
