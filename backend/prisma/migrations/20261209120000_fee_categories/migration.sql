-- Subscription fees by member category: existing (Regular) members, the provisional period
-- (first two years) and after retirement. Each category has its own monthly and yearly plan.
-- The existing plans (monthly, yearly) become the existing members' plans; the new plans are
-- added by `npm run db:seed:plans` (src/config/plans.js).

-- CreateEnum
CREATE TYPE "FeeCategory" AS ENUM ('REGULAR', 'PROVISIONAL', 'RETIRED');

-- AlterTable
ALTER TABLE "SubscriptionPlan" ADD COLUMN "category" "FeeCategory" NOT NULL DEFAULT 'REGULAR';

-- AlterTable
ALTER TABLE "User" ADD COLUMN "afterRetirement" BOOLEAN NOT NULL DEFAULT false;
