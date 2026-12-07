// Legal links seeder — fills the LegalLink table (the links on the Legal Resources page, /resources)
// from the defaults in src/config/legalLinks.js. Touches only that table.
//   npm run db:seed:legal-links
// Adds the links only if the table is empty: links already in the database — and changes made in
// Admin → Legal Links (added, edited, hidden, reordered or removed links) — are kept. Safe to run
// again at any time (also run by `npm run db:seed:admin`).
//   npm run db:seed:legal-links -- --reset   replaces every link with the defaults.
import { pathToFileURL } from 'node:url';
import { prisma } from '../src/lib/prisma.js'; // also loads backend/.env
import { countBySection, fillLegalLinks } from '../src/services/legalLinks.js';

export async function seedLegalLinks({ reset = false } = {}) {
  const r = await fillLegalLinks(prisma, { reset });
  if (!r.added) console.log(`\n✓ Legal links: ${r.total} already in the database — kept. Edit them in Admin → Legal Links.`);
  else console.log(`\n✓ Legal links: ${r.removed ? `reset to the defaults (${r.removed} removed), ` : ''}added ${r.added}`);
  console.log(`  On the Legal Resources page: ${await countBySection(prisma)}`);
  return r;
}

// Run directly: `npm run db:seed:legal-links` (not when imported by seed-admin.js).
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedLegalLinks({ reset: process.argv.includes('--reset') })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
