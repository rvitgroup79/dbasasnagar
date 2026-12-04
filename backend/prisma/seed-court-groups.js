// Officer groups seeder — fills the CourtGroup table from the defaults in
// src/config/courtGroups.js. Touches only that table (judicial officers link to its rows).
//   npm run db:seed:court-groups
// Adds the groups that are missing; groups already in the database, and changes made there,
// are kept. Safe to run again at any time (also run by `npm run db:seed:admin`).
import { pathToFileURL } from 'node:url';
import { prisma } from '../src/lib/prisma.js'; // also loads backend/.env
import { listCourtGroups, syncCourtGroups } from '../src/services/courtGroups.js';

export async function seedCourtGroups() {
  const r = await syncCourtGroups(prisma);
  console.log(`\n✓ Officer groups: ${r.total} in the database${r.added.length ? ` — added ${r.added.length === r.total ? 'all (first run)' : r.added.join(', ')}` : ' — nothing new to add'}`);
  const offered = await listCourtGroups(prisma);
  console.log(`  Offered in Admin → Judicial Officers (${offered.length}): ${offered.join(' · ')}`);
  return r;
}

// Run directly: `npm run db:seed:court-groups` (not when imported by seed-admin.js).
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedCourtGroups()
    .catch((err) => {
      console.error(err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
