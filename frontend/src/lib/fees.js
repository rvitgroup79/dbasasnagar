// Subscription fee categories: each has its own monthly and yearly plan (SubscriptionPlan.category).
// The backend decides a member's category (lib/members.js feeCategory).

export const FEE_GROUPS = [
  { id: 'REGULAR', label: 'Existing members', tab: 'Existing members', hint: 'Members after their first two years.' },
  { id: 'PROVISIONAL', label: 'Provisional period', tab: 'Provisional', hint: 'The first two years from “member since”.' },
  { id: 'RETIRED', label: 'After retirement', tab: 'After retirement', hint: 'Joined the Bar after retiring from service.' },
];

/** The plans of one category (monthly before yearly). */
export const plansFor = (plans, category) => (plans ?? []).filter((p) => (p.category ?? 'REGULAR') === category);
