-- New member workflow: Secretary → payment → Treasurer → President (services/registration.js).

-- RECOMMENDED meant "Secretary approved, waiting for the President". The payment now comes between
-- the two, so those registrations continue at the payment step. Nobody is emailed by this migration:
-- use "Send payment email" in Admin → Members for them.
ALTER TYPE "MemberStatus" RENAME VALUE 'RECOMMENDED' TO 'AWAITING_PAYMENT';
ALTER TYPE "MemberStatus" ADD VALUE 'PAYMENT_SUBMITTED' AFTER 'AWAITING_PAYMENT';
ALTER TYPE "MemberStatus" ADD VALUE 'PAYMENT_VERIFIED' AFTER 'PAYMENT_SUBMITTED';

-- The plan chosen on the registration form, and the fee the member was asked to pay.
ALTER TABLE "User" ADD COLUMN "registrationPlanId" TEXT,
ADD COLUMN "registrationFee" INTEGER;
ALTER TABLE "User" ADD CONSTRAINT "User_registrationPlanId_fkey" FOREIGN KEY ("registrationPlanId") REFERENCES "SubscriptionPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- The registration payment and the slip uploaded for it.
ALTER TABLE "Payment" ADD COLUMN "forRegistration" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "slipPath" TEXT;
