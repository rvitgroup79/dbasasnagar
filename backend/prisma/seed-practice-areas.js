// Practice areas seeder — fills the PracticeArea table from the defaults in
// src/config/practiceAreas.js. Touches only that table.
//   npm run db:seed:practice-areas
// Adds the areas that are missing; areas already in the database (and changes made
// there) are kept. Safe to run again at any time (also run by `npm run db:seed:admin`).
import { pathToFileURL } from 'node:url';
import { prisma } from '../src/lib/prisma.js'; // also loads backend/.env
import { listPracticeAreas, syncPracticeAreas } from '../src/services/practiceAreas.js';

export async function seedPracticeAreas() {
  const r = await syncPracticeAreas(prisma);
  console.log(`\n✓ Practice areas: ${r.total} in the database${r.added.length ? ` — added ${r.added.length === r.total ? 'all (first run)' : r.added.join(', ')}` : ' — nothing new to add'}`);
  console.log(`  Offered in the forms: ${(await listPracticeAreas(prisma)).join(', ')}`);
  return r;
}

// Run directly: `npm run db:seed:practice-areas` (not when imported by seed-admin.js).
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedPracticeAreas()
    .catch((err) => {
      console.error(err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
