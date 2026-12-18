// The new member workflow, from the registration form to the first sign-in:
//
//   PENDING ──Secretary approves──▶ RECOMMENDED ──President approves──▶ AWAITING_PAYMENT
//                                                                          │        ▲
//                                             member pays, uploads the slip│        │Treasurer rejects the payment
//                                                                          ▼        │
//   APPROVED (Bar member ID, can sign in) ◀──Treasurer confirms────────── PAYMENT_SUBMITTED
//
// A fee paid another way (cash, cheque, bank transfer): the President enters it, in place of the slip and the Treasurer's check.
// REJECTED: by the Secretary at the first step, or by the President until the payment is sent.
// Before 11 Dec 2026 the President's approval came last. Registrations asked to pay before then have no
// approvedAt: a confirmed payment makes them PAYMENT_VERIFIED, and the President's approval APPROVED.
// Every status change of a new registration is made here; each one only goes through if the
// registration is still at the step before it, so two clicks (or two people) can't repeat a step.
// After each step the member is emailed (registrationEmails.js). The change stands even if the
// email fails: the office sees that, and can send it again. The office bearers are told by push
// notification (push.js): a new registration → President, Secretary; the Secretary's approval →
// President, Treasurer; the President's → Treasurer; a confirmed payment → President, Secretary.
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import fs from 'node:fs/promises';
import { config } from '../config/env.js';
import { HttpError } from '../lib/http.js';
import { DEPOSIT_HEAD, MEMBERSHIP_HEAD } from '../lib/ledger.js';
import { dayLabel, istDateTime, toDate, today, ymd } from '../lib/dates.js';
import { FEE_CATEGORY_LABEL, MEMBER_DOCUMENTS, barMemberId, documentsOf, enrolmentWithYear, isRegistering, prettyPhone, referenceNo } from '../lib/members.js';
import { removePublicFile } from '../middleware/upload.js';
import { prisma } from '../lib/prisma.js';
import { logActivity } from './activity.js';
import { giveBarMemberNo } from './barMemberNo.js';
import { sendMail } from './mail.js';
import { emailMemberLogged, memberLabel as label, officeDetails } from './memberMail.js';
import { METHOD_LABEL, markPaid, nextPeriod, paymentOut, planOut, upiLink, upiSettings } from './payments.js';
import { pushLater } from './push.js';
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

/** The fees a new member can join with: the fixed new member fee, or After retirement by the year. Never by the month. */
export const joiningPlans = () => prisma.subscriptionPlan.findMany({
  where: { active: true, OR: [{ category: 'NEW_MEMBER' }, { category: 'RETIRED', period: 'YEARLY' }] },
});

/** Prisma include: what registrationOut() and the emails need. */
export const withRegistration = {
  registrationPlan: true,
  payments: { where: { forRegistration: true }, orderBy: { createdAt: 'desc' }, include: { recordedBy: { select: { name: true } } } },
};

/** The action of every email to a new member in the activity log. */
const EMAILED = 'Emailed new member';
/** The emails of each step, by how their subject starts (registrationEmails.js: change both together). */
const STEP_EMAILS = {
  FORM_PENDING: ['Welcome'],
  PENDING: ['Membership form received'],
  RECOMMENDED: ['Membership form received'],
  AWAITING_PAYMENT: ['Registration approved — please pay', 'Your membership payment could not be verified'],
  PAYMENT_SUBMITTED: ['Payment submitted'],
  PAYMENT_VERIFIED: ['Payment verified'],
};

/**
 * When each registration was last emailed about the step it is at now, from the activity log:
 * Map of user id → "YYYY-MM-DD HH:mm". Not in it: that email never went out.
 */
export async function lastEmailed(users) {
  const marks = new Map(users.filter((u) => STEP_EMAILS[u.status] && u.enrolmentNo)
    .map((u) => [u.id, STEP_EMAILS[u.status].map((subject) => `(${u.enrolmentNo}) — “${subject}`)]));
  if (!marks.size) return new Map();
  const sent = await prisma.activityLog.findMany({
    where: { module: 'Members', action: EMAILED, OR: [...marks.values()].flat().map((mark) => ({ detail: { contains: mark } })) },
    orderBy: { at: 'desc' },
    select: { at: true, detail: true },
  });
  const last = new Map();
  for (const [id, texts] of marks) {
    const email = sent.find((a) => texts.some((mark) => a.detail.includes(mark)));
    if (email) last.set(id, istDateTime(email.at));
  }
  return last;
}

/** Plan, fee and payments of a registration, for the admin panel. Null for members who never registered online. `emailedAt`: from lastEmailed(). */
export function registrationOut(u, emailedAt = null) {
  if (!isRegistering(u) && !u.registrationPlan && !u.payments?.length) return null;
  return {
    plan: u.registrationPlan ? planOut(u.registrationPlan) : null,
    fee: u.registrationFee, // null until the President approves
    fund: feeOf(u).fund, // the part of the fee that is the security deposit / fund
    emailedAt, // the last email about the step it is at now
    payments: (u.payments ?? []).map((p) => ({
      ...paymentOut(p),
      submittedAt: istDateTime(p.createdAt),
      verifiedAt: istDateTime(p.paidAt),
      note: p.note,
    })),
  };
}

const load = (id) => prisma.user.findUnique({ where: { id }, include: withRegistration });

/** The membership fee a registration is asked to pay. Once the fee is fixed, the plan it was fixed with. */
async function planFor(u) {
  if (u.registrationPlan && u.registrationFee !== null) return u.registrationPlan;
  const category = u.afterRetirement ? 'RETIRED' : 'NEW_MEMBER';
  const plan = (await joiningPlans()).find((p) => p.category === category);
  if (!plan) throw new HttpError(400, `The “${FEE_CATEGORY_LABEL[category]}” yearly fee is switched off. Switch it on in Subscription Fees first.`);
  return plan;
}

async function upiForPayment() {
  const upi = await upiSettings();
  if (!upi.upiId) throw new HttpError(400, 'The member pays by UPI QR code, but the Association’s UPI ID is not set. Add it in Site Settings first.');
  return upi;
}

/** What they pay, and the part of it that is the security deposit / fund: as fixed by the President's approval; before that, as it is today. */
const feeOf = (u) => (u.registrationFee !== null ? { fee: u.registrationFee, fund: u.registrationFund } : { fee: u.registrationPlan?.amount ?? null, fund: u.registrationPlan?.fund ?? 0 });

const paymentLink = (u, upi) => upiLink(upi, u.registrationFee, `DBA ${u.enrolmentNo ?? ''} membership`);

// ── Moving a registration on ─────────────────────────────────

/** Change the status, only if it is still `from`. */
async function move(db, userId, from, data) {
  const { count } = await db.user.updateMany({ where: { id: userId, status: from }, data });
  if (!count) throw new HttpError(409, 'This registration is no longer at this step. Please refresh the page.');
}

/** Tell office bearers, by role, that a registration has moved on. Called only once the new status is saved, so each step is told once. */
const tell = (req, u, roles, title, body) => pushLater(req, { roles, module: 'Members', user: req.user ?? u, title, body: `${label(u)} ${body}`, url: `/admin/members/${u.id}`, tag: `${title} ${u.id}` });

/** Step 1 — the Secretary approves: the registration goes to the President. */
export async function approveAsSecretary(req, user) {
  if (user.status !== 'PENDING') throw new HttpError(400, 'Only new registrations waiting for the Secretary can be approved here.');
  await move(prisma, user.id, 'PENDING', { status: 'RECOMMENDED', recommendedById: req.user.id, recommendedAt: new Date() });
  await logActivity(req, { module: 'Members', action: 'Secretary’s approval', detail: `${label(user)} — sent to the President` });
  tell(req, user, ['PRESIDENT', 'TREASURER'], 'Registration approved by the Secretary', 'is waiting for the President’s approval.');
  return { member: await load(user.id), email: null }; // the member is not emailed at this step: the next email is how to pay
}

/** Step 2 — the President approves: the fee is fixed and the member is emailed how to pay. */
export async function approveAsPresident(req, user) {
  if (user.status === 'PAYMENT_VERIFIED') return approvePaidRegistration(req, user);
  if (user.status !== 'RECOMMENDED') {
    const why = {
      PENDING: 'The Secretary must approve this registration first.',
      AWAITING_PAYMENT: 'The member has not paid the membership fee yet.',
      PAYMENT_SUBMITTED: 'The Treasurer must verify the payment first.',
    }[user.status] ?? 'This registration is not waiting for approval.';
    throw new HttpError(400, why);
  }
  const u = await load(user.id);
  await upiForPayment(); // no UPI ID: say so now, rather than send an email nobody can pay from
  const plan = await planFor(u);
  await move(prisma, u.id, 'RECOMMENDED', {
    status: 'AWAITING_PAYMENT', approvedById: req.user.id, approvedAt: new Date(), registrationPlanId: plan.id, registrationFee: plan.amount, registrationFund: plan.fund,
  });
  await logActivity(req, { module: 'Members', action: 'President’s approval', detail: `${label(u)} — asked to pay ${emails.rupees(plan.amount)} (${planName(plan)})` });
  tell(req, u, ['TREASURER'], 'Registration approved by the President', `has been asked to pay ${emails.rupees(plan.amount)}.`);
  return emailMember(req, u.id);
}

// ── The temporary password ───────────────────────────────────
// A new member signs in first with a temporary password, emailed with the confirmation, and must then choose their
// own (routes/auth.js). Each confirmation email that is sent makes a new one, so a resent email always has one that works.
const TEMP_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'; // no 0/O, 1/l/I
const tempPasswordText = () => Array.from(crypto.randomBytes(10), (b) => TEMP_CHARS[b % TEMP_CHARS.length]).join('');

/** A new temporary password for this member: saved (hashed) and returned, to be emailed. */
async function newTempPassword(userId) {
  const password = tempPasswordText();
  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await bcrypt.hash(password, 10), mustChangePassword: true } });
  return password;
}

/**
 * What changes when a registration becomes a member, besides the status. From the form used before 11 Dec 2026 they may already have a date.
 * The password chosen when registering (Applicant login) stops working: the confirmation email brings a temporary one.
 */
async function makeMember(tx, u, from, data = {}) {
  await move(tx, u.id, from, {
    ...data, status: 'APPROVED', memberSince: u.memberSince ?? toDate(today()), rejectionReason: null,
    passwordHash: await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10), mustChangePassword: true,
  });
  await giveBarMemberNo(tx, u.id);
  return barMemberId((await tx.user.findUnique({ where: { id: u.id }, select: { barMemberNo: true } })).barMemberNo);
}

/**
 * The confirmed payment in Income & Expenses: the membership fee and the security deposit / fund as separate entries.
 * Members see the accounts too, so an entry has the BAR ID and the receipt no., not the name.
 */
async function recordInAccounts(tx, payment, { receiptNo, who, date }) {
  const parts = [[MEMBERSHIP_HEAD, payment.amount - payment.fund], [DEPOSIT_HEAD, payment.fund]].filter(([, amount]) => amount > 0);
  await tx.ledgerEntry.createMany({
    data: parts.map(([head, amount]) => ({
      date: toDate(date), kind: 'income', head, amount, particulars: `New member ${who}`, mode: METHOD_LABEL[payment.method], voucher: receiptNo, paymentId: payment.id,
    })),
  });
}

/** Paid before the President's approval (the old order): the approval makes them a member at once. */
async function approvePaidRegistration(req, u) {
  const barId = await prisma.$transaction((tx) => makeMember(tx, u, 'PAYMENT_VERIFIED', { approvedById: req.user.id, approvedAt: new Date() }));
  await logActivity(req, { module: 'Members', action: 'President’s approval', detail: `${label(u)} — now a member, BAR ID ${barId}` });
  tell(req, u, ['TREASURER'], 'Registration approved by the President', `is now a member, BAR ID ${barId}.`);
  return emailMember(req, u.id);
}

/** Step 3 — the member paid and uploaded the slip. `slipPath`: the private file; `utr`: optional reference number. */
export async function submitPayment(req, userId, { slipPath, utr }) {
  const u = await load(userId);
  if (u.status !== 'AWAITING_PAYMENT') throw new HttpError(409, 'No payment is due for this registration right now. Please refresh the page.');
  const reference = utr ? utr.toUpperCase() : null;
  if (reference && (await prisma.payment.findFirst({ where: { reference, status: { in: ['SUBMITTED', 'PAID'] } }, select: { id: true } }))) {
    throw new HttpError(409, 'This UTR has already been used for another payment.', [{ field: 'utr', message: 'This UTR has already been used for another payment.' }]);
  }
  const { amount } = await savePayment(u, { method: 'UPI', reference, slipPath });
  await logActivity(req, { user: u, module: 'Members', action: 'Submitted membership payment', detail: `${label(u)} — ${emails.rupees(amount)}${reference ? `, UTR ${reference}` : ''}` });
  emailLater(req, u.id);
}

/**
 * The applicant submits the membership form (FORM_PENDING → PENDING): its details, and the photo and documents
 * uploaded with it (files: User column → path or public URL). Each document must be uploaded now or be on file
 * already. Then the Secretary and the President are told, and the applicant is emailed.
 */
export async function submitMembershipForm(req, userId, { data, files }) {
  const u = await load(userId);
  if (u.status !== 'FORM_PENDING') throw new HttpError(409, 'Your membership form has already been submitted. Please refresh the page.');
  const missing = [
    ...(files.photoUrl || u.photoUrl ? [] : [{ field: 'photo', message: 'Upload your photo.' }]),
    ...MEMBER_DOCUMENTS.filter((d) => !d.optional && !files[d.column] && !u[d.column]).map((d) => ({ field: d.kind, message: `Upload your ${d.name}.` })),
  ];
  if (missing.length) throw new HttpError(400, missing.length === 1 ? missing[0].message : 'Please upload your photo and the required documents.', missing);
  // The membership type chosen on the form: its fee is the one the President's approval asks them to pay (planFor).
  const { feeCategory, enrolmentDate, ...fields } = data;
  if (u.enrolmentYear && Number(enrolmentDate.slice(0, 4)) !== u.enrolmentYear) {
    throw new HttpError(400, `The date must be in ${u.enrolmentYear}, your year of enrolment.`, [{ field: 'enrolmentDate', message: `The date must be in ${u.enrolmentYear}, your year of enrolment.` }]);
  }
  const plan = (await joiningPlans()).find((p) => p.category === feeCategory);
  if (!plan) throw new HttpError(400, 'This membership type is not open right now. Please choose the other, or contact the Bar office.', [{ field: 'feeCategory', message: 'Not open right now.' }]);
  await move(prisma, u.id, 'FORM_PENDING', {
    ...fields, ...files, enrolmentDate: toDate(enrolmentDate), registrationPlanId: plan.id, afterRetirement: feeCategory === 'RETIRED', status: 'PENDING', formSubmittedAt: new Date(),
  });
  // Files this form replaced.
  await Promise.all(MEMBER_DOCUMENTS.filter((d) => files[d.column] && u[d.column]).map((d) => fs.unlink(u[d.column]).catch(() => {})));
  if (files.photoUrl && u.photoUrl) removePublicFile(u.photoUrl);
  await logActivity(req, { user: u, module: 'Members', action: 'Submitted membership form', detail: `${label(u)} — waiting for the Secretary` });
  emailLater(req, u.id); // "Membership form received"
  tellOfficeLater(req, u); // the Secretary and the President (push), the Bar office (email)
}

/** The payment of the membership fee, waiting to be confirmed (decidePayment). `data`: how it was paid. */
async function savePayment(u, data) {
  const plan = await planFor(u);
  const period = await nextPeriod(u.id, plan);
  const amount = u.registrationFee ?? plan.amount;
  const fund = u.registrationFee === null ? plan.fund : u.registrationFund;
  return prisma.$transaction(async (tx) => {
    await move(tx, u.id, 'AWAITING_PAYMENT', { status: 'PAYMENT_SUBMITTED', registrationPlanId: plan.id, registrationFee: amount, registrationFund: fund });
    return tx.payment.create({
      data: {
        ...data, userId: u.id, planId: plan.id, amount, fund, periodLabel: period.label, periodStart: toDate(period.start), periodEnd: toDate(period.end),
        status: 'SUBMITTED', forRegistration: true,
      },
    });
  });
}

/**
 * The fee came another way: cash, cheque or bank transfer, received on `date`. The President enters it, and it is
 * confirmed at once, like a payment the Treasurer has checked: receipt, accounts, BAR ID.
 */
export async function receivePayment(req, user, { method, reference, date }) {
  const u = await load(user.id);
  if (u.status !== 'AWAITING_PAYMENT') throw new HttpError(409, 'This registration is not waiting for a payment. Please refresh the page.');
  if (u.registrationFee === null) throw new HttpError(400, 'The fee is not fixed yet. Send the payment email first.');
  if (date > today()) throw new HttpError(400, 'The date received can’t be in the future.', [{ field: 'date', message: 'Can’t be in the future.' }]);
  return decidePayment(req, await savePayment(u, { method, reference }), { approve: true, date });
}

/**
 * Step 4 — the Treasurer confirms the payment: they are a member, with a BAR ID (BAM/0001), their year starts today,
 * and the payment goes into the accounts.
 * Or rejects it with a reason: the member can then send it again. `date`: when the money came, if not today.
 */
export async function decidePayment(req, payment, { approve, reason, date = today() }) {
  if (payment.status !== 'SUBMITTED') throw new HttpError(400, 'This payment is not waiting for verification.');
  if (!approve && !reason) throw new HttpError(400, 'Give the reason: it is emailed to the member.', [{ field: 'note', message: 'Give the reason: it is emailed to the member.' }]);
  const u = await load(payment.userId);
  const amount = emails.rupees(payment.amount);
  if (approve) {
    const approved = Boolean(u.approvedAt); // false: asked to pay before the President's approval (the old order), which is still to come
    const period = await nextPeriod(u.id, await planFor(u));
    let barId = null;
    const paid = await markPaid(
      payment.id,
      {
        recordedById: req.user.id, periodLabel: period.label, periodStart: toDate(period.start), periodEnd: toDate(period.end),
        ...(date !== today() && { paidAt: new Date(`${date}T12:00:00+05:30`) }),
      },
      async (tx, receiptNo) => {
        if (approved) barId = await makeMember(tx, u, 'PAYMENT_SUBMITTED');
        else await move(tx, u.id, 'PAYMENT_SUBMITTED', { status: 'PAYMENT_VERIFIED' });
        await recordInAccounts(tx, payment, { receiptNo, date, who: barId ?? referenceNo(u.registrationNo) ?? u.enrolmentNo });
      },
    );
    await logActivity(req, {
      module: 'Members', action: payment.method === 'UPI' ? 'Verified membership payment' : 'Received membership payment',
      detail: `${label(u)} — ${amount}${payment.method === 'UPI' ? '' : `, ${METHOD_LABEL[payment.method]}`}, receipt ${paid.receiptNo}${barId ? `. Now a member, BAR ID ${barId}` : ''}`,
    });
    tell(req, u, ['PRESIDENT', 'SECRETARY'], 'Membership payment confirmed', `paid ${amount}${barId ? ` and is now a member, BAR ID ${barId}.` : ' and is waiting for the President’s approval.'}`);
  } else {
    await prisma.$transaction(async (tx) => {
      await move(tx, u.id, 'PAYMENT_SUBMITTED', { status: 'AWAITING_PAYMENT' });
      await tx.payment.update({ where: { id: payment.id }, data: { status: 'FAILED', recordedById: req.user.id, note: reason } });
    });
    await logActivity(req, { module: 'Members', action: 'Rejected membership payment', detail: `${label(u)} — ${amount}: ${reason}` });
  }
  return emailMember(req, u.id);
}

/** The permission needed to reject a registration at its step; null: it can't be rejected now. After the President's approval, only the President can. */
export const rejectPermission = (u) => ({
  FORM_PENDING: 'members.recommend',
  PENDING: 'members.recommend',
  RECOMMENDED: 'members.approve',
  AWAITING_PAYMENT: u.approvedAt ? 'members.approve' : 'members.recommend',
  PAYMENT_VERIFIED: 'members.approve',
})[u.status] ?? null;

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
    name: u.name, memberId: barMemberId(u.barMemberNo), referenceNo: referenceNo(u.registrationNo), enrolmentNo: enrolmentWithYear(u.enrolmentNo, u.enrolmentYear), office, url: registrationUrl(u.id),
    plan: u.registrationPlan ? planName(u.registrationPlan) : null, ...feeOf(u), receiptNo: paid?.receiptNo, presidentApproved: Boolean(u.approvedAt),
    validity: paid ? `${dayLabel(ymd(paid.periodStart))} to ${dayLabel(ymd(paid.periodEnd))}` : null,
  };
  switch (u.status) {
    case 'FORM_PENDING': return emails.welcomeEmail({ ...m, loginUrl: `${config.siteUrl}/applicant-login` });
    case 'PENDING':
    case 'RECOMMENDED': return emails.formReceivedEmail(m); // under review, for the member
    case 'AWAITING_PAYMENT':
      if (last?.status === 'FAILED') return emails.paymentRejectedEmail({ ...m, reason: last.note });
      return emails.paymentEmail({ ...m, upi: await upiForPayment().then((upi) => ({ ...upi, link: paymentLink(u, upi) })) });
    case 'PAYMENT_SUBMITTED': return emails.slipReceivedEmail({ ...m, reference: last?.reference });
    case 'PAYMENT_VERIFIED': return emails.paymentVerifiedEmail(m);
    // Still on a temporary password: a new one, in this email. Already changed it: no password in the email.
    case 'APPROVED': return emails.confirmationEmail({ ...m, tempPassword: u.mustChangePassword ? await newTempPassword(u.id) : null });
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
  return { member: u, email: await emailMemberLogged(req, u, () => emailFor(u), { action: EMAILED }) };
}

/** For the member's own actions on the website: they don't wait for the mail server. */
export function emailLater(req, userId) {
  emailMember(req, userId).catch((err) => console.error('[mail] Registration email not sent:', err));
}

/**
 * A new registration: tell the President and the Secretary, by email and push notification, and the Bar office
 * (the address in Site Settings) by email. The person registering doesn't wait for it.
 */
export function tellOfficeLater(req, user) {
  tell(req, user, ['PRESIDENT', 'SECRETARY'], 'New member registration', 'is waiting for the Secretary’s approval.');
  emailOffice(req, user.id).catch((err) => console.error('[mail] New registration email to the Bar office not sent:', err.message));
}
async function emailOffice(req, userId) {
  const [u, saved, office, officers] = await Promise.all([
    load(userId), prisma.setting.findUnique({ where: { key: 'alerts' } }), officeDetails(),
    prisma.user.findMany({ where: { role: { in: ['PRESIDENT', 'SECRETARY'] }, status: 'APPROVED', email: { not: null } }, select: { email: true } }),
  ]);
  // Each address once, also when the one in Site Settings is the President's own.
  const to = [...new Set([...officers.map((o) => o.email), saved?.value?.registrationEmail || config.mail.fromAddress].filter(Boolean).map((s) => s.toLowerCase()))];
  const message = emails.newRegistrationEmail({
    name: u.name, referenceNo: referenceNo(u.registrationNo), enrolmentNo: u.enrolmentNo, enrolmentYear: u.enrolmentYear,
    mobile: prettyPhone(u.mobile), email: u.email, chamber: u.chamber,
    plan: u.registrationPlan ? planName(u.registrationPlan) : null, ...feeOf(u),
    photo: Boolean(u.photoUrl), office, url: `${config.siteUrl}/admin/members/${u.id}`,
  });
  const results = await Promise.allSettled(to.map((address) => sendMail({ to: address, ...message })));
  const sent = to.filter((_, i) => results[i].status === 'fulfilled');
  const failed = to.filter((_, i) => results[i].status === 'rejected');
  if (failed.length) console.error('[mail] New registration email to the Bar office not sent:', results.find((r) => r.status === 'rejected').reason?.message);
  const log = (action, detail) => logActivity(req, { user: u, module: 'Members', action, detail: `New registration of ${label(u)} — ${detail}` });
  if (sent.length) await log('Emailed the Bar office', `to ${sent.join(', ')}`);
  if (failed.length || !to.length) await log('Email not sent', to.length ? `${failed.join(', ')} could not be emailed` : 'the Bar office has no email address');
}

/** Send the email for the current step again. Registrations from before this workflow get their plan and fee here. */
export async function resendEmail(req, user) {
  if (!isRegistering(user) && !(user.status === 'APPROVED' && user.registrationFee !== null)) throw new HttpError(400, 'This member has no registration in progress.');
  if (user.status === 'AWAITING_PAYMENT' && user.registrationFee === null) {
    const plan = await planFor(await load(user.id));
    await move(prisma, user.id, 'AWAITING_PAYMENT', { registrationPlanId: plan.id, registrationFee: plan.amount, registrationFund: plan.fund });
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
  // The membership types open now, with their fees: for the choice on the membership form.
  const joiningFees = u.status === 'FORM_PENDING' ? (await joiningPlans()).map(planOut) : [];
  return {
    name: u.name,
    joiningFees,
    barMemberId: barMemberId(u.barMemberNo), // once the Treasurer has confirmed the payment
    referenceNo: referenceNo(u.registrationNo),
    enrolment: enrolmentWithYear(u.enrolmentNo, u.enrolmentYear),
    email: u.email,
    status: u.status,
    presidentApproved: Boolean(u.approvedAt),
    plan: u.registrationPlan ? planOut(u.registrationPlan) : null,
    fee: u.registrationFee,
    fund: feeOf(u).fund,
    payment: last ? {
      amount: last.amount, status: last.status, reference: last.reference, receiptNo: last.receiptNo, submittedAt: istDateTime(last.createdAt), reason: last.status === 'FAILED' ? last.note : null,
      ...(last.status === 'PAID' && { paidOn: istDateTime(last.paidAt ?? last.createdAt).slice(0, 10), periodStart: ymd(last.periodStart) }), // for the printed form
    } : null,
    upi: upi?.upiId ? { ...upi, link: paymentLink(u, upi) } : null,
    rejectionReason: u.status === 'REJECTED' ? u.rejectionReason : null,
    // The membership form: what the applicant gave, for the form, its preview, and what is already uploaded.
    form: {
      fatherName: u.fatherName, dateOfBirth: ymd(u.dateOfBirth), mobile: prettyPhone(u.mobile), enrolmentYear: u.enrolmentYear,
      residence: u.residence, address: u.address, chamber: u.chamber, bloodGroup: u.bloodGroup, practiceArea: u.practiceArea,
      enrolmentDate: ymd(u.enrolmentDate), placeOfPractice: u.placeOfPractice, otherBarMembership: u.otherBarMembership, votePlace: u.votePlace,
      mentorName: u.mentorName, mentorChamber: u.mentorChamber, pastService: u.pastService,
      feeCategory: u.afterRetirement ? 'RETIRED' : 'NEW_MEMBER',
      photo: u.photoUrl, documents: documentsOf(u), submittedAt: istDateTime(u.formSubmittedAt),
    },
  };
}
