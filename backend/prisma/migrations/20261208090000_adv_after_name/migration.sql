-- The title "Adv" now goes after a name: "Adv. Ranjodh Singh Sarao" → "Ranjodh Singh Sarao Adv".
-- Only names that start with "Adv"/"Adv."/"Advocate" change ("Advani", "Advait" do not), so running it again changes nothing.
-- Website content (office bearers, President's message) is converted when it is read: see routes/site.js.

-- Members (they have an enrolment no.) are saved without the title; the site adds "Adv" after the name.
UPDATE "User"
SET "name" = btrim(regexp_replace(regexp_replace("name", '^\s*(adv(ocate)?\M\.?[\s,]*)+', '', 'i'), '([\s,]+adv(ocate)?\M\.?)+\s*$', '', 'i'))
WHERE "enrolmentNo" IS NOT NULL AND "name" ~* '^\s*adv(ocate)?\M\.?[\s,]*\S';

-- Bar office logins keep the title they were given, now after the name.
UPDATE "User"
SET "name" = btrim(regexp_replace(regexp_replace("name", '^\s*(adv(ocate)?\M\.?[\s,]*)+', '', 'i'), '([\s,]+adv(ocate)?\M\.?)+\s*$', '', 'i')) || ' Adv'
WHERE "enrolmentNo" IS NULL AND "name" ~* '^\s*adv(ocate)?\M\.?[\s,]*\S';

-- The name shown in the Activity log's "User" column (the log's text is left as it was written).
UPDATE "ActivityLog"
SET "userName" = btrim(regexp_replace(regexp_replace("userName", '^\s*(adv(ocate)?\M\.?[\s,]*)+', '', 'i'), '([\s,]+adv(ocate)?\M\.?)+\s*$', '', 'i')) || ' Adv'
WHERE "userName" ~* '^\s*adv(ocate)?\M\.?[\s,]*\S';
