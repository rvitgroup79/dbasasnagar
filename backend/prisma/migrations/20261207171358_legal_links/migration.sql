-- CreateEnum
CREATE TYPE "LegalLinkSection" AS ENUM ('search', 'courts', 'fees', 'quick');

-- CreateTable
CREATE TABLE "LegalLink" (
    "id" SERIAL NOT NULL,
    "section" "LegalLinkSection" NOT NULL,
    "group" TEXT,
    "label" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "note" TEXT,
    "icon" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LegalLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LegalLink_section_sortOrder_idx" ON "LegalLink"("section", "sortOrder");

