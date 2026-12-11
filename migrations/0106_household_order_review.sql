-- 0106_household_order_review.sql
--
-- Written by drizzle-kit from functions/db/schema.ts (npm run db:generate),
-- staged as drizzle/0044_household_order_review.sql. The "--> statement-breakpoint" markers are
-- comments. Review it before committing; edit the schema and generate again
-- rather than editing this file.

ALTER TABLE `members` ADD `family_covered_by` text;--> statement-breakpoint
ALTER TABLE `registration_orders` ADD `review_reason` text;
--> statement-breakpoint
-- Hand-written, as Drizzle does not model triggers (migrations/README.md): deleting a member or an event takes the
-- names and member ids out of the household orders that name them, so none remain. The order rows stay as the record
-- of what was charged; the settle path (functions/utils/registration/householdOrders.ts) sends an order whose payer,
-- players or event are gone to review instead of paid.
CREATE TRIGGER registration_orders_member_delete AFTER DELETE ON members
BEGIN
  UPDATE registration_orders SET plan_json = '{}'
   WHERE payer_member_id = OLD.id
      OR id IN (SELECT order_id FROM registration_order_lines WHERE member_id = OLD.id);
  UPDATE registration_order_lines SET member_id = NULL, label = 'Removed'
   WHERE member_id = OLD.id
      OR order_id IN (SELECT id FROM registration_orders WHERE payer_member_id = OLD.id);
  UPDATE registration_orders SET payer_member_id = 'removed-' || id WHERE payer_member_id = OLD.id;
END;
--> statement-breakpoint
CREATE TRIGGER registration_orders_event_delete AFTER DELETE ON tournaments
BEGIN
  UPDATE registration_order_lines SET member_id = NULL, registration_id = NULL, label = 'Removed'
   WHERE order_id IN (SELECT id FROM registration_orders WHERE tournament_id = OLD.id);
  UPDATE registration_orders SET plan_json = '{}' WHERE tournament_id = OLD.id;
END;
