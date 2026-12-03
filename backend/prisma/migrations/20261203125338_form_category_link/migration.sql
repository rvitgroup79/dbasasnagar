-- Link every form to its category (Form.categoryId → FormCategory.id) instead of keeping
-- the category's name as text. Existing forms are converted, nothing is lost:
-- 1. a category a form uses that isn't in FormCategory yet is added (after the others);
--    a blank one becomes "Other";
-- 2. each form gets the id of its category, matched by name (spaces trimmed);
-- 3. only then the old text column is dropped.

INSERT INTO "FormCategory" ("name", "sortOrder", "active", "updatedAt")
SELECT DISTINCT COALESCE(NULLIF(TRIM(f."category"), ''), 'Other'),
       (SELECT COALESCE(MAX("sortOrder"), -1) + 1 FROM "FormCategory"),
       true,
       CURRENT_TIMESTAMP
FROM "Form" f
WHERE NOT EXISTS (
  SELECT 1 FROM "FormCategory" c WHERE c."name" = COALESCE(NULLIF(TRIM(f."category"), ''), 'Other')
);

-- AlterTable
ALTER TABLE "Form" ADD COLUMN "categoryId" INTEGER;

UPDATE "Form" f
SET "categoryId" = c."id"
FROM "FormCategory" c
WHERE c."name" = COALESCE(NULLIF(TRIM(f."category"), ''), 'Other');

ALTER TABLE "Form" ALTER COLUMN "categoryId" SET NOT NULL;
ALTER TABLE "Form" DROP COLUMN "category";

-- CreateIndex
CREATE INDEX "Form_categoryId_idx" ON "Form"("categoryId");

-- AddForeignKey
ALTER TABLE "Form" ADD CONSTRAINT "Form_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "FormCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
