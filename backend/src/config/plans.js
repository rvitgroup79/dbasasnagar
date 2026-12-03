// Subscription plans members can pay for — the defaults, copied to the
// SubscriptionPlan table by `npm run db:seed:plans` (also run by db:seed:admin).
// After that the database is what counts: the President/Treasurer change amounts
// and notes in the admin panel (Subscriptions), and the seeder never overwrites them.
// AMOUNTS ARE ILLUSTRATIVE, to be finalised by the association.
//   id is fixed (payments refer to it); period: MONTHLY or YEARLY; amount in rupees.
export const DEFAULT_PLANS = [
  { id: 'monthly', name: 'Monthly', period: 'MONTHLY', amount: 200, note: 'Billed on the 1st of every month', featured: false },
  { id: 'yearly', name: 'Yearly', period: 'YEARLY', amount: 2000, note: 'Two months free · valid April to March', featured: true },
];
