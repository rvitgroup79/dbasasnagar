// Form categories seeder — fills the FormCategory table from the defaults in
// src/config/formCategories.js. Touches only that table (forms link to its rows).
//   npm run db:seed:form-categories
// Adds the categories that are missing; categories already in the database (and changes made
// there) are kept. Safe to run again at any time (also run by `npm run db:seed:admin`).
import { pathToFileURL } from 'node:url';
import { prisma } from '../src/lib/prisma.js'; // also loads backend/.env
import { listFormCategories, syncFormCategories } from '../src/services/formCategories.js';

export async function seedFormCategories() {
  const r = await syncFormCategories(prisma);
  console.log(`\n✓ Form categories: ${r.total} in the database${r.added.length ? ` — added ${r.added.length === r.total ? 'all (first run)' : r.added.join(', ')}` : ' — nothing new to add'}`);
  console.log(`  Offered in Admin → Forms: ${(await listFormCategories(prisma)).join(', ')}`);
  return r;
}

// Run directly: `npm run db:seed:form-categories` (not when imported by seed-admin.js).
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedFormCategories()
    .catch((err) => {
      console.error(err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
