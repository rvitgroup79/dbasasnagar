// The courts the database starts with. `npm run db:seed:courts` copies them into
// the Court table, and from then on the table decides (see services/courts.js).
// While the table is empty, these are used.
export const DEFAULT_COURTS = [
  'Labour Court',
  'Consumer Court',
  'High Court',
  'Supreme Court',
  'DRT',
  'Mediation',
  'Lok Adalat',
];
