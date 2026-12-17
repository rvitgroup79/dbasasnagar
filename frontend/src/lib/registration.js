// A new member's registration, step by step (backend services/registration.js decides and moves it on).

const FORM = { id: 'form', status: 'FORM_PENDING', title: 'Membership form', short: 'Form', publicTitle: 'Membership form' };
const SECRETARY = { id: 'secretary', status: 'PENDING', title: 'Secretary’s approval', short: 'Secretary', publicTitle: 'Under review' };
const PRESIDENT = { id: 'president', status: 'RECOMMENDED', title: 'President’s approval', short: 'President', publicTitle: 'Final approval' };
const PAYMENT = { id: 'payment', status: 'AWAITING_PAYMENT', title: 'Membership fee', short: 'Payment', publicTitle: 'Membership fee' };
const TREASURER = { id: 'treasurer', status: 'PAYMENT_SUBMITTED', title: 'Payment verified by the Treasurer', short: 'Treasurer', publicTitle: 'Payment verified' };

// publicTitle: on the member's own registration page, which names no office bearer.

/** The steps in order. `status`: the MemberStatus while a registration is AT this step. */
export const REGISTRATION_STEPS = [FORM, SECRETARY, PRESIDENT, PAYMENT, TREASURER];
/** Registrations that were asked to pay before 11 Dec 2026: the President's approval comes last. */
const PAID_FIRST_STEPS = [FORM, SECRETARY, PAYMENT, TREASURER, { ...PRESIDENT, status: 'PAYMENT_VERIFIED' }];

/** The steps of one registration, in its own order. */
export const stepsFor = ({ status, presidentApproved }) => (
  !presidentApproved && ['AWAITING_PAYMENT', 'PAYMENT_SUBMITTED', 'PAYMENT_VERIFIED'].includes(status) ? PAID_FIRST_STEPS : REGISTRATION_STEPS
);

/** Who acts at each step (backend routes/admin/members.js STEP_PERMISSION). 'payment' waits for the member. */
export const STAGE_PERMISSION = { secretary: 'members.recommend', president: 'members.approve', treasurer: 'members.verifyPayment' };

/** The President can enter a membership fee that was not paid online: it stands in for the Treasurer's check too (backend /payment-received). */
export const canReceivePayment = (can) => can('members.approve') && can('members.verifyPayment');

/** How far a registration is: the index of its current step in `steps`; all steps done once approved; -1 when rejected etc. */
export const stepIndex = (status, steps) => (status === 'APPROVED' ? steps.length : steps.findIndex((s) => s.status === status));

/** Still in progress: not yet an active member. */
export const isRegistering = (status) => [...REGISTRATION_STEPS, ...PAID_FIRST_STEPS].some((s) => s.status === status);

/** "New member · 1 year" */
export const planLabel = (plan) => (plan ? [plan.categoryLabel, plan.name].filter(Boolean).join(' · ') : '');
