// A new member's registration, step by step (backend services/registration.js decides and moves it on).

/** The steps in order. `status`: the MemberStatus while a registration is AT this step. */
export const REGISTRATION_STEPS = [
  { id: 'secretary', status: 'PENDING', title: 'Secretary’s approval', short: 'Secretary' },
  { id: 'payment', status: 'AWAITING_PAYMENT', title: 'Membership fee', short: 'Payment' },
  { id: 'treasurer', status: 'PAYMENT_SUBMITTED', title: 'Payment verified by the Treasurer', short: 'Treasurer' },
  { id: 'president', status: 'PAYMENT_VERIFIED', title: 'President’s final approval', short: 'President' },
];

/** How far a registration is: the index of its current step; all steps done once approved; -1 when rejected etc. */
export const stepIndex = (status) => (status === 'APPROVED' ? REGISTRATION_STEPS.length : REGISTRATION_STEPS.findIndex((s) => s.status === status));

/** Still in progress: not yet an active member. */
export const isRegistering = (status) => REGISTRATION_STEPS.some((s) => s.status === status);

/** "Provisional period · Yearly" */
export const planLabel = (plan) => (plan ? [plan.categoryLabel, plan.name].filter(Boolean).join(' · ') : '');
