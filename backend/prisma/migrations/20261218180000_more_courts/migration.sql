-- More courts in the e-Diary case form. Added after the courts already there; a court with the same name is left as it is.
INSERT INTO "Court" ("name", "sortOrder", "active", "updatedAt")
SELECT v.name, COALESCE((SELECT MAX("sortOrder") FROM "Court"), -1) + v.n, true, CURRENT_TIMESTAMP
FROM (VALUES ('Labour Court', 1), ('Consumer Court', 2), ('High Court', 3), ('Supreme Court', 4), ('DRT', 5), ('Mediation', 6), ('Lok Adalat', 7)) AS v(name, n)
ON CONFLICT ("name") DO NOTHING;
