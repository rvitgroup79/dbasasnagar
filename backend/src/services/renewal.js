// Renewing an EXPIRED membership from the public Online Payment page (/online-payment), without signing in:
//
//   search (enrolment no. / Bar member ID / mobile) → choose a plan → pay by UPI QR code or bank transfer
//   → send the reference no. and the receipt → SUBMITTED ──Treasurer confirms──▶ PAID: membership renewed
//                                                  └─────Treasurer rejects────▶ FAILED: can be sent again
//
// A member who missed some months can also pay for those, up to the current month, at the monthly fee (duesPlans).
//
// Only for existing members whose paid period is over: new members register, and a membership that is
// still valid is paid ahead from the member's own e-Diary.
// The page is public, so anyone who knows an enrolment number can open it: the mobile number and the email
// address are masked, and UTR and receipt numbers are never sent.
import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { HttpError } from '../lib/http.js';
import { addDays, addMonths, istDateTime, monthsFromTo, toDate, today, ymd } from '../lib/dates.js';
import { FEE_CATEGORY_LABEL, barMemberId, feeCategory, isRegistering, maskEmail, maskPhone, normaliseEnrolment, normaliseMobile, parseBarMemberId } from '../lib/members.js';
import { prisma } from '../lib/prisma.js';
import { logActivity } from './activity.js';
import { emailMemberLogged, memberLabel, officeDetails } from './memberMail.js';
import { METHOD_LABEL, bankDetails, markPaid, monthsPeriod, nextPeriod, paidUntil, planOut, upiLink, upiSettings } from './payments.js';
import * as emails from './renewalEmails.js';
import { rupees } from './registrationEmails.js';

const planName = (p) => `${FEE_CATEGORY_LABEL[p.category]} · ${p.name}`;
const planOfPayment = (p) => (p.plan ? planName(p.plan) : null); // older payments may have no plan
const niceDate = (s) => toDate(s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }); // 31 Mar 2027

// ── The link between a search and the payment that follows ───
// A found member comes with a signed token. The payment is sent with it, so a payment
// can't be sent for a member without searching for them first (with its captcha).

const TOKEN_MS = 3 * 60 * 60 * 1000;
const sign = (body) => crypto.createHmac('sha256', config.jwtSecret).update(`renewal:${body}`).digest('hex').slice(0, 40);
const renewalToken = (userId) => {
  const body = `${userId}-${Date.now() + TOKEN_MS}`;
  return `${body}-${sign(body)}`;
};

/** The user id in a renewal token; throws if it was not made by this server or is too old. */
export function readRenewalToken(token) {
  const m = /^(([a-z0-9]{10,40})-(\d{13}))-([0-9a-f]{40})$/.exec(String(token ?? ''));
  if (!m || !crypto.timingSafeEqual(Buffer.from(m[4]), Buffer.from(sign(m[1])))) throw new HttpError(404, 'Please search for the member again.');
  if (Number(m[3]) < Date.now()) throw new HttpError(410, 'This page was open for too long. Please search for the member again, then send the payment details.');
  return m[2];
}

// ── Finding the member ───────────────────────────────────────

/** "BAM/0157" → Bar member ID; 10 digits or more (with +91, 0 or spaces) → mobile; anything else → enrolment number. */
function whereFor(q) {
  const barMemberNo = parseBarMemberId(q);
  if (barMemberNo) return { barMemberNo };
  const digits = q.replace(/[\s()+-]/g, '');
  if (/^\d{10,13}$/.test(digits)) return { mobile: normaliseMobile(digits) };
  return { enrolmentNo: normaliseEnrolment(q) };
}

/** Only an exact match; throws with what to do instead when this member can't renew here. */
export async function findMemberToRenew(q) {
  const u = await prisma.user.findFirst({ where: { AND: [whereFor(q), { enrolmentNo: { not: null }, role: { not: 'OFFICE_STAFF' } }] } });
  return checkMember(u, 'No member was found with this number. Please check it, or contact the Bar office.');
}

function checkMember(u, notFoundMessage) {
  if (u && isRegistering(u)) throw new HttpError(409, 'This is a new registration that is still in progress, not an existing membership. Please use the link in the email we sent when you registered.');
  if (u?.status === 'SUSPENDED') throw new HttpError(409, 'This membership can’t be renewed online. Please contact the Bar office.');
  if (u?.status !== 'APPROVED') throw new HttpError(404, notFoundMessage);
  return u;
}

// ── What the page shows ──────────────────────────────────────

const DUES_MONTHS = 3; // "Last 3 months due"

/**
 * Months the member has not paid for, the current one included: after their last paid period. A member with no
 * payment on record may have paid at the Bar office before this website, so for them only the last 3 are counted.
 */
function monthsDue(u, validUntil) {
  if (validUntil) return monthsFromTo(addDays(validUntil, 1), today());
  return u.memberSince ? Math.max(1, Math.min(DUES_MONTHS, monthsFromTo(ymd(u.memberSince), today()))) : 1;
}

/** `months` months at the monthly plan's fee, ending with the current month. */
const duesPeriod = (months) => monthsPeriod(addMonths(today(), 1 - months), months);

/** The monthly plan (as planOut gives it) for the months that are due: the last 3, and all of them when there are more. */
function duesPlans(plan, due) {
  const counts = [...new Set([Math.min(DUES_MONTHS, due), due])].filter((n) => n > 1);
  return counts.map((months) => {
    const period = duesPeriod(months);
    return {
      ...plan, months, amount: plan.amount * months, each: plan.amount, featured: false,
      name: months < due ? `Last ${months} months due` : due > DUES_MONTHS ? `All ${months} months due` : `${months} months due`,
      renews: period.label, renewsUntil: period.end,
    };
  });
}

/** The member, their last subscription, and the plans they can renew with. */
export async function renewalPage(userId) {
  const u = checkMember(await prisma.user.findUnique({ where: { id: userId } }), 'Please search for the member again.');
  const [paid, waiting, lastRenewal] = await Promise.all([
    prisma.payment.findMany({ where: { userId, status: 'PAID' }, orderBy: { periodEnd: 'desc' }, take: 5, include: { plan: true } }),
    prisma.payment.findFirst({ where: { userId, status: 'SUBMITTED' }, orderBy: { createdAt: 'desc' }, include: { plan: true } }),
    prisma.payment.findFirst({ where: { userId, forRenewal: true }, orderBy: { createdAt: 'desc' } }),
  ]);
  const last = paid[0] ?? null;
  const validUntil = ymd(last?.periodEnd);
  const status = u.lifeMember ? 'LIFE' : !validUntil ? 'NEVER_PAID' : validUntil < today() ? 'EXPIRED' : 'ACTIVE';
  const canRenew = (status === 'EXPIRED' || status === 'NEVER_PAID') && !waiting;

  const out = {
    token: renewalToken(u.id),
    member: { name: u.name, enrolment: u.enrolmentNo, barMemberId: barMemberId(u.barMemberNo), mobile: maskPhone(u.mobile), email: maskEmail(u.email) },
    status,
    validUntil,
    category: FEE_CATEGORY_LABEL[feeCategory(u)],
    lastPlan: last ? { name: planOfPayment(last), period: last.periodLabel, amount: last.amount } : null,
    history: paid.map((p) => ({ plan: planOfPayment(p), period: p.periodLabel, amount: p.amount, method: p.method ? METHOD_LABEL[p.method] : null, paidOn: istDateTime(p.paidAt ?? p.createdAt).slice(0, 10) })),
    waiting: waiting ? { plan: planOfPayment(waiting), period: waiting.periodLabel, amount: waiting.amount, submittedAt: istDateTime(waiting.createdAt) } : null,
    // The last renewal payment was rejected, and nothing has been paid since.
    rejected: canRenew && lastRenewal?.status === 'FAILED' ? { amount: lastRenewal.amount, reason: lastRenewal.note } : null,
    canRenew,
    plans: [],
    methods: { upi: null, bank: null },
  };
  if (canRenew) {
    const [plans, upi, bank] = await Promise.all([
      prisma.subscriptionPlan.findMany({ where: { category: feeCategory(u), active: true }, orderBy: { amount: 'asc' } }),
      upiSettings(),
      bankDetails(),
    ]);
    const due = monthsDue(u, validUntil);
    const choices = await Promise.all(plans.map(async (p) => {
      const period = await nextPeriod(u.id, p);
      const one = { ...planOut(p), months: 1, renews: period.label, renewsUntil: period.end };
      return p.period === 'MONTHLY' ? [one, ...duesPlans(planOut(p), due)] : [one];
    }));
    out.monthsDue = due;
    out.plans = choices.flat().map((p) => ({ ...p, upiLink: upi.upiId ? upiLink(upi, p.amount, `DBA ${u.enrolmentNo} renewal`) : null }));
    out.methods = { upi: upi.upiId ? upi : null, bank };
  }
  return out;
}

// ── Sending and deciding the payment ─────────────────────────

const fieldError = (status, field, message) => new HttpError(status, message, [{ field, message }]);

/**
 * The member paid: their payment details and receipt go to the Treasurer. `slipPath`: the private file.
 * months: more than 1 for the months that are due, paid together (duesPlans).
 */
export async function submitRenewal(req, userId, { planId, months, method, reference, slipPath }) {
  const page = await renewalPage(userId);
  if (page.waiting) throw new HttpError(409, 'A payment for this member is already waiting for the Treasurer to verify it.');
  if (!page.canRenew) throw new HttpError(409, 'This membership has not expired, so there is nothing to renew.');
  const plan = page.plans.find((p) => p.id === planId && p.months === 1);
  // Any number of months up to what is due, not only the ones offered now: a page opened on the last day of a
  // month and sent after midnight still goes through.
  if (!plan || (months > 1 && (plan.period !== 'month' || months > page.monthsDue))) throw fieldError(400, 'planId', 'Choose one of the plans shown.');
  const amount = plan.amount * months;
  if (!(method === 'UPI' ? page.methods.upi : page.methods.bank)) throw fieldError(400, 'method', 'This way to pay is not available. Please choose another one.');
  if (await prisma.payment.findFirst({ where: { reference, status: { in: ['SUBMITTED', 'PAID'] } }, select: { id: true } })) {
    throw fieldError(409, 'reference', 'This reference number has already been used for another payment.');
  }
  const period = months > 1 ? duesPeriod(months) : await nextPeriod(userId, { period: plan.period === 'month' ? 'MONTHLY' : 'YEARLY' });

  const payment = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`; // one at a time: a double click sends one payment
    if (await tx.payment.findFirst({ where: { userId, status: 'SUBMITTED' }, select: { id: true } })) throw new HttpError(409, 'A payment for this member is already waiting for the Treasurer to verify it.');
    return tx.payment.create({
      data: {
        userId, planId: plan.id, amount, periodLabel: period.label, periodStart: toDate(period.start), periodEnd: toDate(period.end),
        method, status: 'SUBMITTED', reference, slipPath, forRenewal: true,
      },
    });
  });
  const u = await prisma.user.findUnique({ where: { id: userId } });
  // Sent from a public page, so not logged as the member's own action.
  await logActivity(req, { user: null, module: 'Subscriptions', action: 'Submitted renewal payment', detail: `${memberLabel(u)} — ${rupees(amount)} ${period.label}, ${METHOD_LABEL[method]}, ref. ${reference}` });
  emailRenewal(req, payment.id).catch((err) => console.error('[mail] Renewal email not sent:', err)); // the visitor doesn't wait for the mail server
}

/** Months in a payment on the monthly plan: more than 1 when the months that were due were paid together. */
const monthsOf = (p) => (p.plan?.period === 'MONTHLY' ? monthsFromTo(ymd(p.periodStart), ymd(p.periodEnd)) : 1);

/** The period a confirmed payment renews. */
async function periodToRenew(payment) {
  const plan = await prisma.subscriptionPlan.findUnique({ where: { id: payment.planId } });
  const months = monthsOf({ ...payment, plan });
  // One month or year runs from the day of the confirmation: confirmed only in the next month, it still renews a full period.
  if (months === 1) return nextPeriod(payment.userId, plan);
  // Months that were due are the ones the member chose, unless some were paid at the Bar office meanwhile: then the months after those.
  const start = ymd(payment.periodStart);
  const until = await paidUntil(payment.userId);
  return monthsPeriod(until && until >= start ? addDays(until, 1) : start, months);
}

/** The Treasurer confirms the payment (the membership is renewed) or rejects it with a reason. → email: was the member told? */
export async function decideRenewal(req, payment, { approve, reason }) {
  if (payment.status !== 'SUBMITTED') throw new HttpError(400, 'This payment is not waiting for verification.');
  if (!approve && !reason) throw fieldError(400, 'note', 'Give the reason: it is emailed to the member.');
  const take = async (db, data) => {
    const { count } = await db.payment.updateMany({ where: { id: payment.id, status: 'SUBMITTED' }, data: { recordedById: req.user.id, ...data } });
    if (!count) throw new HttpError(409, 'Someone else has already decided this payment. Please refresh the page.');
  };
  const who = `${memberLabel(payment.user)} — ${rupees(payment.amount)}`;
  if (approve) {
    const period = await periodToRenew(payment);
    const paid = await markPaid(payment.id, { periodLabel: period.label, periodStart: toDate(period.start), periodEnd: toDate(period.end) }, (tx) => take(tx, {}));
    await logActivity(req, { module: 'Subscriptions', action: 'Renewed membership', detail: `${who}, ${paid.periodLabel}, receipt ${paid.receiptNo}` });
  } else {
    await take(prisma, { status: 'FAILED', note: reason });
    await logActivity(req, { module: 'Subscriptions', action: 'Rejected renewal payment', detail: `${who}: ${reason}` });
  }
  return emailRenewal(req, payment.id);
}

/** The email for where the renewal payment is now. Never throws because of the mail server. */
async function emailRenewal(req, paymentId) {
  const p = await prisma.payment.findUnique({ where: { id: paymentId }, include: { user: true, plan: true } });
  const u = p.user;
  return emailMemberLogged(req, u, async () => {
    const months = monthsOf(p);
    const m = {
      name: u.name, memberId: barMemberId(u.barMemberNo), enrolmentNo: u.enrolmentNo, office: await officeDetails(), url: `${config.siteUrl}/online-payment`,
      plan: `${planName(p.plan)}${months > 1 ? `, ${months} months` : ''}`, amount: p.amount, period: p.periodLabel, method: METHOD_LABEL[p.method], reference: p.reference,
    };
    if (p.status === 'PAID') return emails.renewalConfirmedEmail({ ...m, validUntil: niceDate(ymd(p.periodEnd)), expired: ymd(p.periodEnd) < today(), receiptNo: p.receiptNo });
    if (p.status === 'FAILED') return emails.renewalRejectedEmail({ ...m, reason: p.note });
    return emails.renewalReceivedEmail(m);
  }, { module: 'Subscriptions', action: 'Emailed member about renewal' });
}
