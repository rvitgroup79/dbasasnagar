// Courts seeder — fills the Court table from the defaults in src/config/courts.js.
// Touches only that table.
//   npm run db:seed:courts
// Only if the table is empty: from then on the list is edited in Admin → Website Content →
// Courts and is left as it is. Safe to run again at any time (also run by `npm run db:seed:admin`).
import { pathToFileURL } from 'node:url';
import { prisma } from '../src/lib/prisma.js'; // also loads backend/.env
import { listCourts, syncCourts } from '../src/services/courts.js';

export async function seedCourts() {
  const r = await syncCourts(prisma);
  console.log(`\n✓ Courts: ${r.total} in the database${r.added.length ? ' — added all (first run)' : ' — kept as they are'}`);
  console.log(`  Offered in the case form: ${(await listCourts(prisma)).join(', ')}`);
  return r;
}

// Run directly: `npm run db:seed:courts` (not when imported by seed-admin.js).
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedCourts()
    .catch((err) => {
      console.error(err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
