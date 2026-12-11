-- E-Tickets stock: the President adds tickets and gives them to the Treasurer; sales are taken from those.
CREATE TYPE "TicketStockKind" AS ENUM ('ADDED', 'GIVEN');

CREATE TABLE "TicketStock" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "typeId" TEXT NOT NULL,
    "kind" "TicketStockKind" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "note" TEXT,
    "recordedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketStock_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TicketStock_typeId_kind_idx" ON "TicketStock"("typeId", "kind");

ALTER TABLE "TicketStock" ADD CONSTRAINT "TicketStock_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "TicketType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TicketStock" ADD CONSTRAINT "TicketStock_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Tickets sold until now were not taken from this stock.
ALTER TABLE "TicketSale" ADD COLUMN "fromStock" BOOLEAN NOT NULL DEFAULT true;
UPDATE "TicketSale" SET "fromStock" = false;

-- What each role can do (Admin Users): only the President creates tickets. The same texts as src/config/permissions.js.
-- An empty Permission table is left empty: the roles seeder fills it.
INSERT INTO "Permission" ("key", "group", "label", "sortOrder")
SELECT 'etickets.create', "group", 'Create tickets: types, prices, stock, and give them to the Treasurer', "sortOrder" FROM "Permission" WHERE "key" = 'etickets.manage'
ON CONFLICT ("key") DO NOTHING;
INSERT INTO "RolePermission" ("role", "permissionKey")
SELECT 'PRESIDENT', 'etickets.create' WHERE EXISTS (SELECT 1 FROM "Permission" WHERE "key" = 'etickets.create')
ON CONFLICT DO NOTHING;
UPDATE "Permission" SET "label" = 'Delete wrong e-ticket sales entries' WHERE "key" = 'etickets.manage';
