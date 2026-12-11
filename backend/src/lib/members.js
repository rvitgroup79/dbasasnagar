// Membership rules and the shapes members are returned in.
import { ROLE_LABEL } from '../config/permissions.js';
import { addYears, istDateTime, today, ymd } from './dates.js';

/** Members are Provisional for the first two years from "member since", then Regular. */
export const PROVISIONAL_YEARS = 2;

export function membershipType(memberSince, on = today()) {
  if (!memberSince) return { type: 'Provisional', regularFrom: null };
  const regularFrom = addYears(ymd(memberSince), PROVISIONAL_YEARS);
  return { type: on >= regularFrom ? 'Regular' : 'Provisional', regularFrom };
}

const numbered = (prefix) => (n) => (n ? `${prefix}/${String(n).padStart(4, '0')}` : null);
const readNumber = (re) => (s) => Number(String(s ?? '').trim().match(re)?.[1]) || null;

/** Bar member ID as shown: 1 → BAM/0001 (User.barMemberNo). */
export const barMemberId = numbered('BAM');
/** Reference no. of an online registration as shown: 1 → REF/0001 (User.registrationNo). */
export const referenceNo = numbered('REF');

/** "BAM/0157", "bam/157" or "BAM 0157" → 157; anything else → null. */
export const parseBarMemberId = readNumber(/^BAM\s*\/?\s*0*(\d{1,7})$/i);
/** The same for a reference no.: "REF/0012" → 12. */
export const parseReferenceNo = readNumber(/^REF\s*\/?\s*0*(\d{1,7})$/i);

// Enrolment numbers (Bar Council of Punjab & Haryana): P/7890/2015 for those enrolled before 2021,
// PH/7890/2022 from 2021. The frontend has the same rule (frontend/src/lib/enrolment.js).
export const PH_FROM_YEAR = 2021;
const ENROLMENT_RE = /^(P|PH)\/\d{1,6}\/(\d{4})$/;

/** As typed → as stored: capitals, no spaces ("ph / 7890 / 2022" → "PH/7890/2022"). */
export const normaliseEnrolment = (s) => String(s ?? '').toUpperCase().replace(/\s+/g, '');

/** What is wrong with an enrolment number (already normalised), or null when it is right. */
export function enrolmentProblem(no) {
  const m = String(no ?? '').match(ENROLMENT_RE);
  if (!m) return `Enter it as P/7890/2015 (enrolled before ${PH_FROM_YEAR}) or PH/7890/2022 (from ${PH_FROM_YEAR}).`;
  const year = Number(m[2]);
  const prefix = year >= PH_FROM_YEAR ? 'PH' : 'P';
  if (m[1] !== prefix) return `Enrolled in ${year}: the number starts with ${prefix}/, e.g. ${prefix}/7890/${year}.`;
  return null;
}

/** The subscription fees a member pays (SubscriptionPlan.category). PROVISIONAL is no longer offered: older payments still have it. */
export const FEE_CATEGORY_LABEL = { NEW_MEMBER: 'New member', REGULAR: 'Existing members', PROVISIONAL: 'Provisional period', RETIRED: 'After retirement' };

/** Joined after retirement → RETIRED; everyone else → REGULAR, Provisional members too. (NEW_MEMBER is only paid when joining.) */
export const feeCategory = (u) => (u.afterRetirement ? 'RETIRED' : 'REGULAR');

/** Prisma filter for Regular / Provisional members. */
export function membershipFilter(type) {
  const cutoff = new Date(`${addYears(today(), -PROVISIONAL_YEARS)}T00:00:00.000Z`);
  if (type === 'Regular') return { memberSince: { lte: cutoff } };
  if (type === 'Provisional') return { OR: [{ memberSince: { gt: cutoff } }, { memberSince: null }] };
  return {};
}

/** Prisma filter: no subscription due — a life member, or a paid subscription covering today. */
export const paidUpFilter = () => ({
  OR: [
    { lifeMember: true },
    { payments: { some: { status: 'PAID', periodEnd: { gte: new Date(`${today()}T00:00:00.000Z`) } } } },
  ],
});

// The title "Adv" goes after an advocate's name: "Harleen Kaur Gill Adv". The same rules are in
// frontend/src/lib/format.js. "Adv."/"Advocate" typed before or after a name is recognised, so
// "Advani" or "Advait" are left alone.
const TITLE_BEFORE = /^(?:adv(?:ocate)?\b\.?[\s,]*)+/i;
const TITLE_AFTER = /(?:[\s,]+adv(?:ocate)?\b\.?)+$/i;

/** The name without the title: "Adv. Harleen Kaur Gill" or "Harleen Kaur Gill Adv" → "Harleen Kaur Gill". Members are saved this way. */
export const plainName = (name = '') => String(name ?? '').trim().replace(TITLE_BEFORE, '').replace(TITLE_AFTER, '').trim();

/** An advocate's name as shown: "Harleen Kaur Gill Adv". */
export const advName = (name = '') => {
  const plain = plainName(name);
  return plain ? `${plain} Adv` : '';
};

/** A name typed as text (office bearers, admin users): an "Adv." in front is moved after it; any other name is kept as typed. */
export const titleAfter = (name) => (typeof name === 'string' && TITLE_BEFORE.test(name.trim()) ? advName(name) : name);

export function normaliseMobile(m) {
  if (!m) return null;
  const digits = String(m).replace(/\D/g, '');
  if (digits.length < 10) return null;
  return `+91${digits.slice(-10)}`;
}

export function maskPhone(m) {
  if (!m) return null;
  const d = m.replace(/\D/g, '').slice(-10);
  return `+91 ${d.slice(0, 2)}••• ••${d.slice(-3)}`;
}

/** "harleen@gmail.com" → "h•••@gmail.com" */
export function maskEmail(e) {
  const at = String(e ?? '').lastIndexOf('@');
  return at > 0 ? `${e[0]}•••${e.slice(at)}` : null;
}

export const prettyPhone = (m) => {
  if (!m) return null;
  const d = m.replace(/\D/g, '').slice(-10);
  return `+91 ${d.slice(0, 5)} ${d.slice(5)}`;
};

const chamberLabel = (c) => (!c ? null : /^\d+[A-Z-]*$/i.test(c) ? `Chamber ${c}` : c);

/** A new registration in progress: where it is → who acts next. In order (services/registration.js). */
export const REGISTRATION_STAGE = {
  PENDING: 'secretary',
  RECOMMENDED: 'president',
  AWAITING_PAYMENT: 'payment', // the member
  PAYMENT_SUBMITTED: 'treasurer',
  PAYMENT_VERIFIED: 'president', // only those who paid before the President's approval (the old order)
};
export const REGISTRATION_STATUSES = Object.keys(REGISTRATION_STAGE);
export const isRegistering = (u) => Boolean(REGISTRATION_STAGE[u.status]);

const STATUS_LABEL = {
  PENDING: 'Secretary Approval Pending',
  RECOMMENDED: 'President Approval Pending',
  AWAITING_PAYMENT: 'Payment Pending',
  PAYMENT_SUBMITTED: 'Treasurer Approval Pending',
  PAYMENT_VERIFIED: 'President Approval Pending',
  APPROVED: 'Active',
  REJECTED: 'Rejected',
  SUSPENDED: 'Suspended',
  ARCHIVED: 'Deleted', // archived: kept for the records, can be restored
};

/**
 * e-Directory card. Public visitors get a masked phone and no membership type;
 * signed-in members also see phone, email and Provisional/Regular.
 */
export function directoryMember(u, { signedIn = false } = {}) {
  const out = {
    id: u.id,
    name: u.name,
    enrolment: u.enrolmentNo,
    enrolledYear: u.enrolmentYear,
    experience: u.enrolmentYear ? new Date().getFullYear() - u.enrolmentYear : null,
    area: u.practiceArea,
    focus: u.focus,
    chamber: chamberLabel(u.chamber),
    address: u.address,
    residence: u.residence,
    bloodGroup: u.bloodGroup,
    languages: u.languages,
    photo: u.photoUrl,
    lifeMember: u.lifeMember,
    phoneMasked: maskPhone(u.mobile),
  };
  if (signedIn) {
    Object.assign(out, {
      phone: prettyPhone(u.mobile),
      email: u.email,
      memberSince: u.memberSince ? u.memberSince.getUTCFullYear() : null,
      memberSinceDate: ymd(u.memberSince),
      membership: membershipType(u.memberSince),
    });
  }
  return out;
}

/** Full record for the admin panel and the member's own profile. Never includes the password hash. */
export function adminMember(u) {
  return {
    ...directoryMember(u, { signedIn: true }),
    barMemberId: barMemberId(u.barMemberNo), // null until the Treasurer confirms the membership fee
    referenceNo: referenceNo(u.registrationNo), // null for members the office added
    username: u.username,
    mobile: u.mobile,
    chamberNo: u.chamber,
    role: u.role,
    roleLabel: ROLE_LABEL[u.role],
    status: u.status,
    statusLabel: STATUS_LABEL[u.status],
    stage: REGISTRATION_STAGE[u.status] ?? null, // where a new registration is; null once it is decided
    showInDirectory: u.showInDirectory,
    afterRetirement: u.afterRetirement,
    feeCategory: feeCategory(u),
    feeCategoryLabel: FEE_CATEGORY_LABEL[feeCategory(u)],
    hasDocument: Boolean(u.enrolmentDoc),
    recommendedBy: u.recommendedBy?.name ?? null,
    recommendedAt: istDateTime(u.recommendedAt),
    approvedBy: u.approvedBy?.name ?? null,
    approvedAt: istDateTime(u.approvedAt),
    rejectionReason: u.rejectionReason,
    // A deleted (archived) member: when, by whom, why, and what restoring brings back.
    archived: u.status === 'ARCHIVED'
      ? { at: istDateTime(u.archivedAt), by: u.archivedBy?.name ?? null, reason: u.archiveReason, restoresAs: STATUS_LABEL[u.statusBeforeArchive ?? 'SUSPENDED'] }
      : null,
    submitted: istDateTime(u.createdAt),
    lastLogin: istDateTime(u.lastLoginAt),
  };
}
