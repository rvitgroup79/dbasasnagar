// Website policies seeder — puts the default Disclaimer, Privacy policy, Terms of use and photo
// credits line (src/config/policies.js) into the ContentBlock table as "policies".
//   npm run db:seed:policies
// Adds them only if they are not in the database yet: text already saved there (edited in
// Admin → Website Content → Website policies) is kept. Safe to run again at any time
// (also run by `npm run db:seed:admin`).
//   npm run db:seed:policies -- --reset   puts the defaults back, replacing the saved text.
import { pathToFileURL } from 'node:url';
import { prisma } from '../src/lib/prisma.js'; // also loads backend/.env
import { DEFAULT_POLICIES } from '../src/config/policies.js';

export async function seedPolicies({ reset = false } = {}) {
  const existing = await prisma.contentBlock.findUnique({ where: { key: 'policies' } });
  if (existing && !reset) {
    console.log(`\n✓ Website policies: already in the database (${existing.data?.sections?.length ?? 0} sections) — kept. Edit them in Admin → Website Content → Website policies.`);
    return { added: false };
  }
  await prisma.contentBlock.upsert({
    where: { key: 'policies' },
    update: { data: DEFAULT_POLICIES },
    create: { key: 'policies', data: DEFAULT_POLICIES },
  });
  const titles = DEFAULT_POLICIES.sections.map((s) => s.title).join(', ');
  console.log(`\n✓ Website policies: ${existing ? 'reset to the defaults' : 'added'} — ${titles} and the photo credits line.`);
  return { added: !existing, reset: Boolean(existing) };
}

// Run directly: `npm run db:seed:policies` (not when imported by seed-admin.js).
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedPolicies({ reset: process.argv.includes('--reset') })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
