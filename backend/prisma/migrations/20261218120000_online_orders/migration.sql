-- CreateEnum
CREATE TYPE "OnlineOrderKind" AS ENUM ('DONATION', 'TICKETS');

-- CreateEnum
CREATE TYPE "OnlineOrderStatus" AS ENUM ('SUBMITTED', 'VERIFIED', 'REJECTED', 'HANDED_OVER');

-- CreateTable
CREATE TABLE "OnlineOrder" (
    "id" TEXT NOT NULL,
    "refNo" TEXT NOT NULL,
    "kind" "OnlineOrderKind" NOT NULL,
    "name" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "email" TEXT,
    "purpose" TEXT,
    "items" JSONB,
    "amount" INTEGER NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "reference" TEXT NOT NULL,
    "slipPath" TEXT NOT NULL,
    "status" "OnlineOrderStatus" NOT NULL DEFAULT 'SUBMITTED',
    "note" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "handedOverById" TEXT,
    "handedOverAt" TIMESTAMP(3),
    "ledgerEntryId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OnlineOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OnlineOrder_refNo_key" ON "OnlineOrder"("refNo");

-- CreateIndex
CREATE INDEX "OnlineOrder_kind_status_idx" ON "OnlineOrder"("kind", "status");

-- CreateIndex
CREATE INDEX "OnlineOrder_reference_idx" ON "OnlineOrder"("reference");

-- AddForeignKey
ALTER TABLE "OnlineOrder" ADD CONSTRAINT "OnlineOrder_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OnlineOrder" ADD CONSTRAINT "OnlineOrder_handedOverById_fkey" FOREIGN KEY ("handedOverById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

