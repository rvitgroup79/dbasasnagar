-- New members: Secretary → President → membership fee → Treasurer (the President's approval now comes before the payment).
-- RECOMMENDED: approved by the Secretary, waiting for the President.
ALTER TYPE "MemberStatus" ADD VALUE 'RECOMMENDED' AFTER 'PENDING';

-- The fixed fee a new member pays when joining. fund: the part of it that is the security deposit / fund, kept
-- apart from the membership fee on the plan, on the registration (once the fee is fixed) and on the payment.
ALTER TYPE "FeeCategory" ADD VALUE 'NEW_MEMBER';
ALTER TABLE "SubscriptionPlan" ADD COLUMN "fund" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN "registrationFund" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Payment" ADD COLUMN "fund" INTEGER NOT NULL DEFAULT 0;

-- Accounts: the entries made for a new member's payment, one for the membership fee and one for the deposit.
ALTER TABLE "LedgerEntry" ADD COLUMN "paymentId" TEXT;
CREATE UNIQUE INDEX "LedgerEntry_paymentId_head_key" ON "LedgerEntry"("paymentId", "head");
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
