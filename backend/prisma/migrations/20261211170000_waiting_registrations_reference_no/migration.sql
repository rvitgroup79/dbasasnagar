-- Registrations without the President's final approval that still have a Bar member ID (BAM/0001), from before
-- reference numbers: they get a reference number (REF/0001) instead, in the same order. Their Bar member ID comes
-- with the final approval, like for everyone else. Approved members are not touched.
WITH waiting AS (
  SELECT "id", ROW_NUMBER() OVER (ORDER BY "barMemberNo") AS rn
  FROM "User"
  WHERE "barMemberNo" IS NOT NULL
    AND "approvedAt" IS NULL
    AND (CASE WHEN "status" = 'ARCHIVED' THEN "statusBeforeArchive" ELSE "status" END)
        IN ('PENDING', 'AWAITING_PAYMENT', 'PAYMENT_SUBMITTED', 'PAYMENT_VERIFIED', 'REJECTED')
)
UPDATE "User" u
SET "registrationNo" = COALESCE(u."registrationNo", (SELECT COALESCE(MAX("registrationNo"), 0) FROM "User") + w.rn),
    "barMemberNo" = NULL
FROM waiting w
WHERE u."id" = w."id";
