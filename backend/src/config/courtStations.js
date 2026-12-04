// The court stations the database starts with (Admin → Judicial Officers, public List of Judicial Officers).
// `npm run db:seed:court-stations` copies them into the CourtStation table, and from then on the
// table decides (see services/courtStations.js). Every judicial officer links to one of its rows,
// so if the table is still empty it is filled with these the first time it is needed.
// `address` is the line shown under the station's heading on the public list.
export const DEFAULT_COURT_STATIONS = [
  { name: 'SAS Nagar', address: 'Judicial Courts Complex, Sector 76' },
  { name: 'Dera Bassi', address: 'Sub-Divisional Courts, Dera Bassi' },
  { name: 'Kharar', address: 'Sub-Divisional Courts, Kharar' },
];
