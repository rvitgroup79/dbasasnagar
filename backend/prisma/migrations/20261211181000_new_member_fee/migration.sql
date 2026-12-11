-- The new member fee: ₹1,200 membership for 1 year + ₹3,000 security deposit / fund (the same row as src/config/plans.js).
-- In its own migration: PostgreSQL can use a new enum value only after it has been saved.
INSERT INTO "SubscriptionPlan" ("id", "name", "category", "period", "amount", "fund", "note", "featured", "active")
VALUES ('new-member', '1 year', 'NEW_MEMBER', 'YEARLY', 4200, 3000, 'Valid for 1 year from the day you become a member', false, true)
ON CONFLICT ("id") DO NOTHING;

-- Registrations still waiting for the Secretary have not been asked to pay yet: they get the fixed fee too.
-- Those who joined after retirement keep the After retirement fee, by the year.
UPDATE "User" SET "registrationPlanId" = 'new-member'
WHERE "status" = 'PENDING' AND "registrationNo" IS NOT NULL AND NOT "afterRetirement";
UPDATE "User" SET "registrationPlanId" = 'retired-yearly'
WHERE "status" = 'PENDING' AND "registrationNo" IS NOT NULL AND "afterRetirement"
  AND EXISTS (SELECT 1 FROM "SubscriptionPlan" WHERE "id" = 'retired-yearly');

-- What each role can do (Admin Users): the steps in their new order. The same texts as src/config/permissions.js.
UPDATE "Permission" SET "label" = 'Approve new members (step 2: President)', "sortOrder" = 4 WHERE "key" = 'members.approve';
UPDATE "Permission" SET "label" = 'Verify new members’ payments (step 3: Treasurer) and renewals', "sortOrder" = 5 WHERE "key" = 'members.verifyPayment';
