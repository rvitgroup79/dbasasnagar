-- Officer groups get their own table, and each judicial officer links to one
-- (JudicialOfficer.group text → JudicialOfficer.groupId). Existing officers keep their group,
-- and the groups keep the order they are listed in now (by their first officer).
-- Written by hand so the officers' groups are carried over; `npm run db:seed:court-groups`
-- then adds the default groups that are missing.

-- CreateTable
CREATE TABLE "CourtGroup" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourtGroup_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CourtGroup_name_key" ON "CourtGroup"("name");

-- The groups the officers already have, in their current order (a blank one becomes "Other").
INSERT INTO "CourtGroup" ("name", "sortOrder", "updatedAt")
SELECT x."name", (ROW_NUMBER() OVER (ORDER BY x."firstOrder", x."name") - 1)::INTEGER, CURRENT_TIMESTAMP
FROM (
    SELECT COALESCE(NULLIF(TRIM("group"), ''), 'Other') AS "name", MIN("sortOrder") AS "firstOrder"
    FROM "JudicialOfficer"
    GROUP BY 1
) AS x;

-- Link each officer to its group, then drop the old text column.
ALTER TABLE "JudicialOfficer" ADD COLUMN "groupId" INTEGER;

UPDATE "JudicialOfficer" AS o
SET "groupId" = g."id"
FROM "CourtGroup" AS g
WHERE g."name" = COALESCE(NULLIF(TRIM(o."group"), ''), 'Other');

ALTER TABLE "JudicialOfficer" ALTER COLUMN "groupId" SET NOT NULL;

ALTER TABLE "JudicialOfficer" DROP COLUMN "group";

-- CreateIndex
CREATE INDEX "JudicialOfficer_groupId_idx" ON "JudicialOfficer"("groupId");

-- AddForeignKey
ALTER TABLE "JudicialOfficer" ADD CONSTRAINT "JudicialOfficer_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "CourtGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
