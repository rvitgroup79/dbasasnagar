// Subscription plans members can pay for — the defaults, copied to the
// SubscriptionPlan table by `npm run db:seed:plans` (also run by db:seed:admin).
// After that the database is what counts: the President/Treasurer change amounts
// and notes in the admin panel (Subscriptions), and the seeder never overwrites them.
// Each fee category (lib/members.js feeCategory) has a monthly and a yearly plan: existing members
// ₹100 a month, the provisional period ₹4,200 a year and after retirement ₹11,000 a year; the other
// amount of each pair is twelve times / a twelfth of it, for the association to adjust. No plan is
// featured ("Best value"): the yearly amounts save nothing over twelve months.
//   id is fixed (payments refer to it); category: REGULAR, PROVISIONAL or RETIRED;
//   period: MONTHLY or YEARLY; amount in rupees.
const MONTHLY_NOTE = 'Billed on the 1st of every month';
const YEARLY_NOTE = 'Valid April to March';
export const DEFAULT_PLANS = [
  { id: 'monthly', name: 'Monthly', category: 'REGULAR', period: 'MONTHLY', amount: 100, note: MONTHLY_NOTE, featured: false },
  { id: 'yearly', name: 'Yearly', category: 'REGULAR', period: 'YEARLY', amount: 1200, note: YEARLY_NOTE, featured: false },
  { id: 'provisional-monthly', name: 'Monthly', category: 'PROVISIONAL', period: 'MONTHLY', amount: 350, note: MONTHLY_NOTE, featured: false },
  { id: 'provisional-yearly', name: 'Yearly', category: 'PROVISIONAL', period: 'YEARLY', amount: 4200, note: YEARLY_NOTE, featured: false },
  { id: 'retired-monthly', name: 'Monthly', category: 'RETIRED', period: 'MONTHLY', amount: 917, note: MONTHLY_NOTE, featured: false },
  { id: 'retired-yearly', name: 'Yearly', category: 'RETIRED', period: 'YEARLY', amount: 11000, note: YEARLY_NOTE, featured: false },
];
