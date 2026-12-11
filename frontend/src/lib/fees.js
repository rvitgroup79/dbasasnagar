// Subscription fee categories: each has one fee (SubscriptionPlan.category): `period` says how it is paid.
// The backend decides a member's category (lib/members.js feeCategory). New members pay one fixed fee
// when they join (NEW_MEMBER), then the fee of their category. Older plans that are no longer offered stay in the database, switched off.

export const FEE_GROUPS = [
  { id: 'NEW_MEMBER', label: 'New member', tab: 'New members', period: 'year', hint: 'A fixed fee, paid once when joining. It covers 1 year from the day the Treasurer confirms the payment.' },
  { id: 'REGULAR', label: 'Existing members', tab: 'Existing members', period: 'month', hint: 'All members after their first year, also while they are Provisional. They choose the months to pay for.' },
  { id: 'RETIRED', label: 'After retirement', tab: 'After retirement', period: 'year', hint: 'Joined the Bar after retiring from service.' },
];

/** The plans of one category (monthly before yearly). */
export const plansFor = (plans, category) => (plans ?? []).filter((p) => (p.category ?? 'REGULAR') === category);

/** The one fee of a group of FEE_GROUPS, switched on or off. */
export const planOf = (plans, group) => plansFor(plans, group.id).find((p) => p.period === group.period);

/** What a new member's payment is made of: [[label, rupees], …]. Empty when all of it is the fee (fund: the security deposit / fund in it). */
export const feeParts = (amount, fund) => (fund ? [['Membership fee (1 year)', amount - fund], ['Security deposit / Fund', fund]] : []);
