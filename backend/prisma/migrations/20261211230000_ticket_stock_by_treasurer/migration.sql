-- Tickets are given to one Treasurer's account, and each sale is taken from the tickets of one Treasurer.
-- RETURNED: the President takes unsold tickets back, e.g. when a Treasurer leaves.
ALTER TYPE "TicketStockKind" ADD VALUE 'RETURNED';

ALTER TABLE "TicketStock" ADD COLUMN "treasurerId" TEXT;
ALTER TABLE "TicketSale" ADD COLUMN "treasurerId" TEXT;

-- Until now "the Treasurer" was one person: what was given, and sold from it, is theirs.
UPDATE "TicketStock" SET "treasurerId" = (SELECT "id" FROM "User" WHERE "role" = 'TREASURER' ORDER BY ("status" = 'APPROVED') DESC, "createdAt" LIMIT 1)
WHERE "kind" = 'GIVEN';
UPDATE "TicketSale" SET "treasurerId" = (SELECT "id" FROM "User" WHERE "role" = 'TREASURER' ORDER BY ("status" = 'APPROVED') DESC, "createdAt" LIMIT 1)
WHERE "fromStock";

-- Said by treasurerId now: empty for the tickets sold before the stock was kept.
ALTER TABLE "TicketSale" DROP COLUMN "fromStock";

ALTER TABLE "TicketStock" ADD CONSTRAINT "TicketStock_treasurerId_fkey" FOREIGN KEY ("treasurerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TicketSale" ADD CONSTRAINT "TicketSale_treasurerId_fkey" FOREIGN KEY ("treasurerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- What each role can do (Admin Users). The same text as src/config/permissions.js.
UPDATE "Permission" SET "label" = 'Create tickets: types, prices, stock, and give them to the Treasurers' WHERE "key" = 'etickets.create';
