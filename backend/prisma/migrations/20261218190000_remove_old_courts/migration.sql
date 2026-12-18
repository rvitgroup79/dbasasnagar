-- The case form's court list is now only the new courts (previous migration). The old ones are deleted;
-- a case stores its court's name, so cases already in an old court keep it.
DELETE FROM "Court" WHERE "name" IN (
  'District & Sessions Judge',
  'Addl. Sessions Judge – I',
  'Addl. Sessions Judge – II',
  'Civil Judge (Sr. Div.)',
  'Chief Judicial Magistrate',
  'JMIC – Court No. 3',
  'Civil Judge (Jr. Div.) – Court No. 7',
  'Principal Judge, Family Court',
  'Motor Accident Claims Tribunal',
  'District Consumer Commission'
);
UPDATE "Court" SET "sortOrder" = CASE "name"
  WHEN 'Labour Court' THEN 0 WHEN 'Consumer Court' THEN 1 WHEN 'High Court' THEN 2 WHEN 'Supreme Court' THEN 3
  WHEN 'DRT' THEN 4 WHEN 'Mediation' THEN 5 WHEN 'Lok Adalat' THEN 6 ELSE "sortOrder" END;
