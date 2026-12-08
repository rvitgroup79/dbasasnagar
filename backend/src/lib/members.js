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

export const prettyPhone = (m) => {
  if (!m) return null;
  const d = m.replace(/\D/g, '').slice(-10);
  return `+91 ${d.slice(0, 5)} ${d.slice(5)}`;
};

const chamberLabel = (c) => (!c ? null : /^\d+[A-Z-]*$/i.test(c) ? `Chamber ${c}` : c);

const STATUS_LABEL = {
  PENDING: 'Waiting for Secretary',
  RECOMMENDED: 'Waiting for President',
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
    username: u.username,
    mobile: u.mobile,
    chamberNo: u.chamber,
    role: u.role,
    roleLabel: ROLE_LABEL[u.role],
    status: u.status,
    statusLabel: STATUS_LABEL[u.status],
    // Where the registration is in the two-step approval.
    stage: u.status === 'PENDING' ? 'secretary' : u.status === 'RECOMMENDED' ? 'president' : null,
    showInDirectory: u.showInDirectory,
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
