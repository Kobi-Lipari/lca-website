-- 0107_household_order_indexes.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0045_household_order_indexes.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.

CREATE INDEX `idx_registration_order_lines_registration` ON `registration_order_lines` (`registration_id`);--> statement-breakpoint
CREATE INDEX `idx_registration_order_lines_member` ON `registration_order_lines` (`member_id`);--> statement-breakpoint
CREATE INDEX `idx_registration_orders_status` ON `registration_orders` (`status`);--> statement-breakpoint
CREATE INDEX `idx_registration_orders_tournament` ON `registration_orders` (`tournament_id`);
