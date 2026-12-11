// The new member workflow, from the registration form to the first sign-in:
//
//   PENDING ──Secretary approves──▶ AWAITING_PAYMENT ──member pays, uploads the slip──▶ PAYMENT_SUBMITTED
//                                        ▲                                                     │
//                                        └──────────Treasurer rejects the payment──────────────┤
//                                                                                   Treasurer confirms
//   APPROVED (can sign in) ◀──President approves── PAYMENT_VERIFIED ◀──────────────────────────┘
//
// REJECTED: by the Secretary before the payment, or by the President at the end.
// Every status change of a new registration is made here; each one only goes through if the
// registration is still at the step before it, so two clicks (or two people) can't repeat a step.
// After each step the member is emailed (registrationEmails.js). The change stands even if the
// email fails: the office sees that, and can send it again.
import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { HttpError } from '../lib/http.js';
import { istDateTime, toDate, ymd } from '../lib/dates.js';
import { FEE_CATEGORY_LABEL, barMemberId, isRegistering, prettyPhone, referenceNo } from '../lib/members.js';
import { prisma } from '../lib/prisma.js';
import { logActivity } from './activity.js';
import { giveBarMemberNo } from './barMemberNo.js';
import { sendMail } from './mail.js';
import { emailMemberLogged, memberLabel as label, officeDetails } from './memberMail.js';
import { markPaid, nextPeriod, paymentOut, planOut, upiLink, upiSettings } from './payments.js';
import * as emails from './registrationEmails.js';

const planName = (p) => `${FEE_CATEGORY_LABEL[p.category]} · ${p.name}`;

// ── The member's own registration page ───────────────────────
// They can't sign in yet, so the emailed link carries a signature only this server can make.
// It opens that one registration page (status, payment, slip upload) and nothing else.

const signature = (userId) => crypto.createHmac('sha256', config.jwtSecret).update(`registration:${userId}`).digest('hex').slice(0, 40);
export const registrationPath = (userId) => `/registration/${userId}-${signature(userId)}`;
const registrationUrl = (userId) => `${config.siteUrl}${registrationPath(userId)}`;

/** The user id in a registration link, or null if the link was not made by this server. */
export function readRegistrationToken(token) {
  const m = /^([a-z0-9]{10,40})-([0-9a-f]{40})$/.exec(String(token ?? ''));
  if (!m) return null;
  return crypto.timingSafeEqual(Buffer.from(m[2]), Buffer.from(signature(m[1]))) ? m[1] : null;
}

// ── Reading ──────────────────────────────────────────────────

/** The fee categories a new member can choose on the registration form. */
export const NEW_MEMBER_CATEGORIES = ['PROVISIONAL', 'RETIRED'];

/** Prisma include: what registrationOut() and the emails need. */
export const withRegistration = {
  registrationPlan: true,
  payments: { where: { forRegistration: true }, orderBy: { createdAt: 'desc' }, include: { recordedBy: { select: { name: true } } } },
};

/** Plan, fee and payments of a registration, for the admin panel. Null for members who never registered online. */
export function registrationOut(u) {
  if (!isRegistering(u) && !u.registrationPlan && !u.payments?.length) return null;
  return {
    plan: u.registrationPlan ? planOut(u.registrationPlan) : null,
    fee: u.registrationFee, // null until the Secretary approves
    payments: (u.payments ?? []).map((p) => ({
      ...paymentOut(p),
      submittedAt: istDateTime(p.createdAt),
      verifiedAt: istDateTime(p.paidAt),
      note: p.note,
    })),
  };
}

const load = (id) => prisma.user.findUnique({ where: { id }, include: withRegistration });

/** The plan chosen when registering; for registrations from before it was saved, the yearly plan of their category. */
async function planFor(u) {
  if (u.registrationPlan) return u.registrationPlan;
  const plans = await prisma.subscriptionPlan.findMany({ where: { category: u.afterRetirement ? 'RETIRED' : 'PROVISIONAL', active: true } });
  const plan = plans.find((p) => p.period === 'YEARLY') ?? plans[0];
  if (!plan) throw new HttpError(400, 'No subscription plan is open for new members. Switch one on in Subscription Fees first.');
  return plan;
}

async function upiForPayment() {
  const upi = await upiSettings();
  if (!upi.upiId) throw new HttpError(400, 'The member pays by UPI QR code, but the Association’s UPI ID is not set. Add it in Site Settings first.');
  return upi;
}

const paymentLink = (u, upi) => upiLink(upi, u.registrationFee, `DBA ${u.enrolmentNo ?? ''} membership`);

// ── Moving a registration on ─────────────────────────────────

/** Change the status, only if it is still `from`. */
async function move(db, userId, from, data) {
  const { count } = await db.user.updateMany({ where: { id: userId, status: from }, data });
  if (!count) throw new HttpError(409, 'This registration is no longer at this step. Please refresh the page.');
}

/** Step 1 — the Secretary approves: the fee is fixed and the member is emailed how to pay. */
export async function approveRegistration(req, user) {
  if (user.status !== 'PENDING') throw new HttpError(400, 'Only new registrations waiting for the Secretary can be approved here.');
  const u = await load(user.id);
  await upiForPayment(); // no UPI ID: say so now, rather than send an email nobody can pay from
  const plan = await planFor(u);
  await move(prisma, u.id, 'PENDING', {
    status: 'AWAITING_PAYMENT', recommendedById: req.user.id, recommendedAt: new Date(), registrationPlanId: plan.id, registrationFee: plan.amount,
  });
  await logActivity(req, { module: 'Members', action: 'Secretary’s approval', detail: `${label(u)} — asked to pay ${emails.rupees(plan.amount)} (${planName(plan)})` });
  return emailMember(req, u.id);
}

/** Step 2 — the member paid and uploaded the slip. `slipPath`: the private file; `utr`: optional reference number. */
export async function submitPayment(req, userId, { slipPath, utr }) {
  const u = await load(userId);
  if (u.status !== 'AWAITING_PAYMENT') throw new HttpError(409, 'No payment is due for this registration right now. Please refresh the page.');
  const reference = utr ? utr.toUpperCase() : null;
  if (reference && (await prisma.payment.findFirst({ where: { reference, status: { in: ['SUBMITTED', 'PAID'] } }, select: { id: true } }))) {
    throw new HttpError(409, 'This UTR has already been used for another payment.', [{ field: 'utr', message: 'This UTR has already been used for another payment.' }]);
  }
  const plan = await planFor(u);
  const period = await nextPeriod(u.id, plan);
  const amount = u.registrationFee ?? plan.amount;
  await prisma.$transaction(async (tx) => {
    await move(tx, u.id, 'AWAITING_PAYMENT', { status: 'PAYMENT_SUBMITTED', registrationPlanId: plan.id, registrationFee: amount });
    await tx.payment.create({
      data: {
        userId: u.id, planId: plan.id, amount, periodLabel: period.label, periodStart: toDate(period.start), periodEnd: toDate(period.end),
        method: 'UPI', status: 'SUBMITTED', reference, slipPath, forRegistration: true,
      },
    });
  });
  await logActivity(req, { user: u, module: 'Members', action: 'Submitted membership payment', detail: `${label(u)} — ${emails.rupees(amount)}${reference ? `, UTR ${reference}` : ''}` });
  emailLater(req, u.id);
}

/** Step 3 — the Treasurer confirms the payment, or rejects it with a reason (the member can then send it again). */
export async function decidePayment(req, payment, { approve, reason }) {
  if (payment.status !== 'SUBMITTED') throw new HttpError(400, 'This payment is not waiting for verification.');
  if (!approve && !reason) throw new HttpError(400, 'Give the reason: it is emailed to the member.', [{ field: 'note', message: 'Give the reason: it is emailed to the member.' }]);
  const u = await load(payment.userId);
  const amount = emails.rupees(payment.amount);
  if (approve) {
    const paid = await markPaid(payment.id, { recordedById: req.user.id }, (tx) => move(tx, u.id, 'PAYMENT_SUBMITTED', { status: 'PAYMENT_VERIFIED' }));
    await logActivity(req, { module: 'Members', action: 'Verified membership payment', detail: `${label(u)} — ${amount}, receipt ${paid.receiptNo}` });
  } else {
    await prisma.$transaction(async (tx) => {
      await move(tx, u.id, 'PAYMENT_SUBMITTED', { status: 'AWAITING_PAYMENT' });
      await tx.payment.update({ where: { id: payment.id }, data: { status: 'FAILED', recordedById: req.user.id, note: reason } });
    });
    await logActivity(req, { module: 'Members', action: 'Rejected membership payment', detail: `${label(u)} — ${amount}: ${reason}` });
  }
  return emailMember(req, u.id);
}

/** Step 4 — the President's final approval: the account becomes active, and gets its Bar member ID. */
export async function confirmMembership(req, user) {
  if (user.status !== 'PAYMENT_VERIFIED') {
    const why = {
      PENDING: 'The Secretary must approve this registration first.',
      AWAITING_PAYMENT: 'The member has not paid the membership fee yet.',
      PAYMENT_SUBMITTED: 'The Treasurer must verify the payment first.',
    }[user.status] ?? 'This registration is not waiting for approval.';
    throw new HttpError(400, why);
  }
  const { barMemberNo } = await prisma.$transaction(async (tx) => {
    await move(tx, user.id, 'PAYMENT_VERIFIED', { status: 'APPROVED', approvedById: req.user.id, approvedAt: new Date(), rejectionReason: null });
    await giveBarMemberNo(tx, user.id);
    return tx.user.findUnique({ where: { id: user.id }, select: { barMemberNo: true } });
  });
  await logActivity(req, { module: 'Members', action: 'Final approval', detail: `Approved ${label(user)} — Member ID ${barMemberId(barMemberNo)}` });
  return emailMember(req, user.id);
}

/** The permission needed to reject a registration at its step; null: it can't be rejected now. */
export const rejectPermission = (status) => ({ PENDING: 'members.recommend', AWAITING_PAYMENT: 'members.recommend', PAYMENT_VERIFIED: 'members.approve' })[status] ?? null;

/** Reject the registration itself (not just a payment). The caller has checked rejectPermission(). */
export async function rejectRegistration(req, user, reason) {
  await move(prisma, user.id, user.status, { status: 'REJECTED', rejectionReason: reason });
  await logActivity(req, { module: 'Members', action: 'Rejected', detail: `${label(user)} — ${reason}` });
  return emailMember(req, user.id);
}

// ── Emailing the member ──────────────────────────────────────

/** The email for where the registration is now. */
async function emailFor(u) {
  const office = await officeDetails();
  const last = u.payments[0]; // newest payment for this registration
  const paid = u.payments.find((p) => p.status === 'PAID');
  const m = {
    name: u.name, memberId: barMemberId(u.barMemberNo), referenceNo: referenceNo(u.registrationNo), enrolmentNo: u.enrolmentNo, office, url: registrationUrl(u.id),
    plan: u.registrationPlan ? planName(u.registrationPlan) : null, fee: u.registrationFee, receiptNo: paid?.receiptNo,
  };
  switch (u.status) {
    case 'PENDING': return emails.welcomeEmail(m);
    case 'AWAITING_PAYMENT':
      if (last?.status === 'FAILED') return emails.paymentRejectedEmail({ ...m, reason: last.note });
      return emails.paymentEmail({ ...m, upi: await upiForPayment().then((upi) => ({ ...upi, link: paymentLink(u, upi) })) });
    case 'PAYMENT_SUBMITTED': return emails.slipReceivedEmail({ ...m, reference: last?.reference });
    case 'PAYMENT_VERIFIED': return emails.paymentVerifiedEmail(m);
    case 'APPROVED': return emails.confirmationEmail(m);
    case 'REJECTED': return emails.rejectedEmail({ ...m, reason: u.rejectionReason, paid: Boolean(paid) });
    default: throw new HttpError(400, 'There is no registration email to send for this member.');
  }
}

/**
 * Email the member about the step their registration is at. Never throws: → { member, email },
 * email: { sent, to, subject } or { sent: false, to, error }. Both are in the activity log.
 */
export async function emailMember(req, userId) {
  const u = await load(userId);
  return { member: u, email: await emailMemberLogged(req, u, () => emailFor(u), { action: 'Emailed new member' }) };
}

/** For the member's own actions on the website: they don't wait for the mail server. */
export function emailLater(req, userId) {
  emailMember(req, userId).catch((err) => console.error('[mail] Registration email not sent:', err));
}

/** A new registration: tell the Bar office (the address in Site Settings). The person registering doesn't wait for it. */
export function emailOfficeLater(req, userId) {
  emailOffice(req, userId).catch((err) => console.error('[mail] New registration email to the Bar office not sent:', err.message));
}
async function emailOffice(req, userId) {
  const [u, saved, office] = await Promise.all([load(userId), prisma.setting.findUnique({ where: { key: 'alerts' } }), officeDetails()]);
  const to = saved?.value?.registrationEmail || config.mail.fromAddress;
  const message = emails.newRegistrationEmail({
    name: u.name, referenceNo: referenceNo(u.registrationNo), enrolmentNo: u.enrolmentNo, enrolmentYear: u.enrolmentYear, memberSince: ymd(u.memberSince),
    mobile: prettyPhone(u.mobile), email: u.email, chamber: u.chamber, plan: u.registrationPlan ? planName(u.registrationPlan) : null,
    photo: Boolean(u.photoUrl), office, url: `${config.siteUrl}/admin/members/${u.id}`,
  });
  let sent = true;
  try { await sendMail({ to, ...message }); } catch (err) { sent = false; console.error('[mail] New registration email to the Bar office not sent:', err.message); }
  await logActivity(req, { user: u, module: 'Members', action: sent ? 'Emailed the Bar office' : 'Email not sent', detail: `New registration of ${label(u)}${sent ? ` — to ${to}` : ' — the Bar office could not be emailed'}` });
}

/** Send the email for the current step again. Registrations from before this workflow get their plan and fee here. */
export async function resendEmail(req, user) {
  if (!isRegistering(user) && !(user.status === 'APPROVED' && user.registrationFee !== null)) throw new HttpError(400, 'This member has no registration in progress.');
  if (user.status === 'AWAITING_PAYMENT' && user.registrationFee === null) {
    const plan = await planFor(await load(user.id));
    await move(prisma, user.id, 'AWAITING_PAYMENT', { registrationPlanId: plan.id, registrationFee: plan.amount });
  }
  return emailMember(req, user.id);
}

// ── What the member sees on their registration page ──────────

export async function registrationPage(userId) {
  const u = await load(userId);
  if (!u || !(isRegistering(u) || ['APPROVED', 'REJECTED'].includes(u.status))) return null;
  const last = u.payments[0];
  const due = u.status === 'AWAITING_PAYMENT' && u.registrationFee !== null;
  const upi = due ? await upiSettings() : null;
  return {
    name: u.name,
    barMemberId: barMemberId(u.barMemberNo), // after the final approval
    referenceNo: referenceNo(u.registrationNo),
    enrolment: u.enrolmentNo,
    email: u.email,
    status: u.status,
    plan: u.registrationPlan ? planOut(u.registrationPlan) : null,
    fee: u.registrationFee,
    payment: last ? { amount: last.amount, status: last.status, reference: last.reference, receiptNo: last.receiptNo, submittedAt: istDateTime(last.createdAt), reason: last.status === 'FAILED' ? last.note : null } : null,
    upi: upi?.upiId ? { ...upi, link: paymentLink(u, upi) } : null,
    rejectionReason: u.status === 'REJECTED' ? u.rejectionReason : null,
  };
}
