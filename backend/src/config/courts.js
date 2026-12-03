// The courts the database starts with. `npm run db:seed:courts` copies them into
// the Court table, and from then on the table decides (see services/courts.js).
// While the table is empty, these are used.
export const DEFAULT_COURTS = [
  'District & Sessions Judge',
  'Addl. Sessions Judge – I',
  'Addl. Sessions Judge – II',
  'Civil Judge (Sr. Div.)',
  'Chief Judicial Magistrate',
  'JMIC – Court No. 3',
  'Civil Judge (Jr. Div.) – Court No. 7',
  'Principal Judge, Family Court',
  'Motor Accident Claims Tribunal',
  'District Consumer Commission',
];
