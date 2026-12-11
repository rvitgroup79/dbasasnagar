-- New members pay one fixed fee when they join, and the Existing members fee after their first year.
-- The Provisional period fee is no longer offered. Its plans are only switched off: older payments refer to them.
UPDATE "SubscriptionPlan" SET "active" = false WHERE "category" = 'PROVISIONAL';
