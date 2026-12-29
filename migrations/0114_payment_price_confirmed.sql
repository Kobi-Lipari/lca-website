-- 0114_payment_price_confirmed.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0051_payment_price_confirmed.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.

ALTER TABLE `payments` ADD `price_confirmed` text;
