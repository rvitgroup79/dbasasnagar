// Subscription plans seeder — fills the SubscriptionPlan table from the defaults in
// src/config/plans.js. Touches only that table.
//   npm run db:seed:plans
// Adds the plans that are missing; plans already in the database (and amounts or
// notes changed in the admin panel) are kept. Safe to run again at any time, and in
// production (also run by `npm run db:seed:admin`). The admin panel can edit plans
// but not add them, so a new database needs this once.
import { pathToFileURL } from 'node:url';
import { FEE_CATEGORY_LABEL } from '../src/lib/members.js';
import { prisma } from '../src/lib/prisma.js'; // also loads backend/.env
import { syncPlans } from '../src/services/plans.js';

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

export async function seedPlans() {
  const r = await syncPlans(prisma);
  const total = r.plans.length;
  console.log(`\n✓ Subscription plans: ${total} in the database${r.added.length ? ` — added ${r.added.length === total ? 'all (first run)' : r.added.join(', ')}` : ' — nothing new to add'}`);
  for (const p of r.plans) {
    const tags = [p.featured && 'featured', !p.active && 'NOT offered (active = false)'].filter(Boolean);
    console.log(`  ${`${FEE_CATEGORY_LABEL[p.category]} — ${p.name}`.padEnd(30)} ${rupees.format(p.amount)} / ${p.period === 'MONTHLY' ? 'month' : 'year'}${tags.length ? `  (${tags.join(', ')})` : ''}`);
  }
  return r;
}

// Run directly: `npm run db:seed:plans` (not when imported by seed-admin.js or seed.js).
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedPlans()
    .catch((err) => {
      console.error(err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
