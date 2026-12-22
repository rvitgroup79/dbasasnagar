-- Enrolment numbers in 5 digits, as the site now saves them: P/1/2020 → P/00001/2020, PH/7890 → PH/07890.
-- (lib/members.js normaliseEnrolment). Skipped when the padded number is already someone else's.
UPDATE "User" AS u
SET "enrolmentNo" = x.padded
FROM (
  SELECT id, m[1] || '/' || lpad(m[2], 5, '0') || coalesce('/' || m[3], '') AS padded
  FROM (SELECT id, regexp_match("enrolmentNo", '^(P|PH)/([0-9]{1,4})(?:/([0-9]{4}))?$') AS m FROM "User" WHERE "enrolmentNo" IS NOT NULL) AS t
  WHERE m IS NOT NULL
) AS x
WHERE u.id = x.id
  AND NOT EXISTS (SELECT 1 FROM "User" o WHERE o."enrolmentNo" = x.padded);
