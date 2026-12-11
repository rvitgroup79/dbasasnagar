-- One fee for each kind of member: existing members pay by the month (they choose the months), after retirement by the year.
-- The other two plans are only switched off: older payments refer to them.
UPDATE "SubscriptionPlan" SET "active" = false WHERE "id" IN ('yearly', 'retired-monthly');
