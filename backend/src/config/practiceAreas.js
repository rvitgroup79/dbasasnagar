// The practice areas the database starts with. `npm run db:seed:practice-areas`
// copies them into the PracticeArea table, and from then on the table decides
// (see services/practiceAreas.js). While the table is empty, these are used.
export const DEFAULT_PRACTICE_AREAS = [
  'Cheque Bounce',
  'Civil',
  'Consumer',
  'Criminal',
  'Family',
  'Motor Accident',
  'Revenue',
  'Service',
  'Taxation',
];
