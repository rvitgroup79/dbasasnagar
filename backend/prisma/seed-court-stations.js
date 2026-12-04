// Court stations seeder — fills the CourtStation table from the defaults in
// src/config/courtStations.js. Touches only that table (judicial officers link to its rows).
//   npm run db:seed:court-stations
// Adds the stations that are missing (and the address of a default station that has none);
// stations already in the database, and changes made there, are kept. Safe to run again at
// any time (also run by `npm run db:seed:admin`).
import { pathToFileURL } from 'node:url';
import { prisma } from '../src/lib/prisma.js'; // also loads backend/.env
import { listCourtStations, syncCourtStations } from '../src/services/courtStations.js';

export async function seedCourtStations() {
  const r = await syncCourtStations(prisma);
  const what = [
    r.added.length && `added ${r.added.length === r.total ? 'all (first run)' : r.added.join(', ')}`,
    r.filled.length && `address filled in for ${r.filled.join(', ')}`,
  ].filter(Boolean);
  console.log(`\n✓ Court stations: ${r.total} in the database — ${what.length ? what.join('; ') : 'nothing new to add'}`);
  console.log(`  Offered in Admin → Judicial Officers: ${(await listCourtStations(prisma)).map((s) => s.name).join(', ')}`);
  return r;
}

// Run directly: `npm run db:seed:court-stations` (not when imported by seed-admin.js).
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedCourtStations()
    .catch((err) => {
      console.error(err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
