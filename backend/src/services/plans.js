// Subscription plans in the database (SubscriptionPlan table).
//   syncPlans() — the seeder: adds the default plans that are missing.
import { DEFAULT_PLANS } from '../config/plans.js';
import { prisma } from '../lib/prisma.js';

/**
 * Add the default plans (by id) that the table doesn't have yet. Plans already in
 * the database — and changes made there (amount, note, active) — are kept.
 * → { added: [ids], plans: [all plans, in amount order] }
 */
export async function syncPlans(db = prisma) {
  const have = new Set((await db.subscriptionPlan.findMany({ select: { id: true } })).map((p) => p.id));
  const added = DEFAULT_PLANS.filter((p) => !have.has(p.id));
  if (added.length) await db.subscriptionPlan.createMany({ data: added, skipDuplicates: true });
  return { added: added.map((p) => p.id), plans: await db.subscriptionPlan.findMany({ orderBy: { amount: 'asc' } }) };
}
