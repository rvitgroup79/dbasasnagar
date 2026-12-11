// Subscription plans members can pay for — the defaults, copied to the
// SubscriptionPlan table by `npm run db:seed:plans` (also run by db:seed:admin).
// After that the database is what counts: the President/Treasurer change amounts
// and notes in the admin panel (Subscriptions), and the seeder never overwrites them.
// A new member pays one fixed fee when joining ("new-member"): ₹1,200 membership for 1 year + ₹3,000 security deposit / fund.
// After that, each fee category (lib/members.js feeCategory) has one fee: existing members (everyone after their
// first year) ₹100 for each month they choose, and after retirement ₹11,000 a year.
// "yearly" and "retired-monthly" are no longer offered (active: false); older payments refer to them.
//   id is fixed (payments refer to it); category: NEW_MEMBER, REGULAR or RETIRED;
//   period: MONTHLY or YEARLY; amount in rupees; fund: the part of the amount that is the security deposit / fund.
const MONTHLY_NOTE = 'Billed on the 1st of every month';
const YEARLY_NOTE = 'Valid April to March';
export const DEFAULT_PLANS = [
  { id: 'new-member', name: '1 year', category: 'NEW_MEMBER', period: 'YEARLY', amount: 4200, fund: 3000, note: 'Valid for 1 year from the day you become a member', featured: false },
  { id: 'monthly', name: 'Monthly', category: 'REGULAR', period: 'MONTHLY', amount: 100, note: MONTHLY_NOTE, featured: false },
  { id: 'yearly', name: 'Yearly', category: 'REGULAR', period: 'YEARLY', amount: 1200, note: YEARLY_NOTE, featured: false, active: false },
  { id: 'retired-monthly', name: 'Monthly', category: 'RETIRED', period: 'MONTHLY', amount: 917, note: MONTHLY_NOTE, featured: false, active: false },
  { id: 'retired-yearly', name: 'Yearly', category: 'RETIRED', period: 'YEARLY', amount: 11000, note: YEARLY_NOTE, featured: false },
];
