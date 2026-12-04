-- Court stations get their own table, and each judicial officer links to one
-- (JudicialOfficer.station text → JudicialOfficer.stationId). Existing officers keep their station.
-- Written by hand so the officers' stations are carried over; `npm run db:seed:court-stations`
-- then adds the default stations that are missing and their addresses.

-- CreateTable
CREATE TABLE "CourtStation" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourtStation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CourtStation_name_key" ON "CourtStation"("name");

-- The stations the officers already have (a blank one counts as SAS Nagar, the old default).
INSERT INTO "CourtStation" ("name", "sortOrder", "updatedAt")
SELECT x."name",
       CASE x."name" WHEN 'SAS Nagar' THEN 0 WHEN 'Dera Bassi' THEN 1 WHEN 'Kharar' THEN 2 ELSE 3 END,
       CURRENT_TIMESTAMP
FROM (SELECT DISTINCT COALESCE(NULLIF(TRIM("station"), ''), 'SAS Nagar') AS "name" FROM "JudicialOfficer") AS x;

-- Link each officer to its station, then drop the old text column.
ALTER TABLE "JudicialOfficer" ADD COLUMN "stationId" INTEGER;

UPDATE "JudicialOfficer" AS o
SET "stationId" = c."id"
FROM "CourtStation" AS c
WHERE c."name" = COALESCE(NULLIF(TRIM(o."station"), ''), 'SAS Nagar');

ALTER TABLE "JudicialOfficer" ALTER COLUMN "stationId" SET NOT NULL;

ALTER TABLE "JudicialOfficer" DROP COLUMN "station";

-- CreateIndex
CREATE INDEX "JudicialOfficer_stationId_idx" ON "JudicialOfficer"("stationId");

-- AddForeignKey
ALTER TABLE "JudicialOfficer" ADD CONSTRAINT "JudicialOfficer_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "CourtStation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
