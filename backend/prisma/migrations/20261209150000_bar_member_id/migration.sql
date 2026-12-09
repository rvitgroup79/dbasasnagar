-- Bar member ID (shown as BAM/0001): one number per member, never reused.
ALTER TABLE "User" ADD COLUMN "barMemberNo" INTEGER;
CREATE UNIQUE INDEX "User_barMemberNo_key" ON "User"("barMemberNo");

-- Number the members already registered (everyone with an enrolment no.), in the order they
-- joined the DBA; new members get the next number when they register or are added.
UPDATE "User" AS u
SET "barMemberNo" = n.rn
FROM (
  SELECT "id", row_number() OVER (ORDER BY "memberSince" ASC NULLS LAST, "createdAt" ASC, "enrolmentNo" ASC) AS rn
  FROM "User"
  WHERE "enrolmentNo" IS NOT NULL
) AS n
WHERE u."id" = n."id";
