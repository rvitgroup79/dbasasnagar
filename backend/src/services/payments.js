// Subscription payments.
// Two ways to pay:
//  1. Razorpay (cards, UPI, netbanking) — when RAZORPAY_KEY_ID/SECRET are set.
//  2. UPI QR to the Association's UPI ID — the member then submits the UTR and
//     the Treasurer/office verifies it. Works without any gateway account.
import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { config } from '../config/env.js';
import { HttpError } from '../lib/http.js';
import { addDays, addMonths, addYears, dayLabel, financialYear, istDateTime, monthEnd, monthLabel, monthStart, monthsFromTo, toDate, today, ymd } from '../lib/dates.js';
import { FEE_CATEGORY_LABEL, enrolmentWithYear } from '../lib/members.js';
import { prisma } from '../lib/prisma.js';

export const razorpayConfigured = () => Boolean(config.razorpay.keyId && config.razorpay.keySecret);

export const METHOD_LABEL = {
  UPI: 'UPI', CARD: 'Card', NETBANKING: 'Netbanking', CASH: 'Cash (office)', CHEQUE: 'Cheque', BANK_TRANSFER: 'Bank transfer', OTHER: 'Other',
};
const STATUS_LABEL = { CREATED: 'Not paid', SUBMITTED: 'Awaiting verification', PAID: 'Paid', FAILED: 'Failed' };

export function paymentOut(p) {
  return {
    id: p.receiptNo || p.id,
    paymentId: p.id,
    receiptNo: p.receiptNo,
    date: istDateTime(p.paidAt ?? p.createdAt).slice(0, 10),
    period: p.periodLabel,
    periodStart: ymd(p.periodStart),
    periodEnd: ymd(p.periodEnd),
    amount: p.amount,
    fund: p.fund, // the part of the amount that is the security deposit / fund
    method: p.method ? METHOD_LABEL[p.method] : null,
    status: STATUS_LABEL[p.status],
    statusCode: p.status,
    reference: p.reference,
    plan: p.planId,
    planName: p.plan?.name ?? null, // when the plan is included: also for a plan that is no longer offered
    planLabel: p.plan ? `${FEE_CATEGORY_LABEL[p.plan.category]} · ${p.plan.name}` : null,
    member: p.user ? { id: p.user.id, name: p.user.name, enrolment: enrolmentWithYear(p.user.enrolmentNo, p.user.enrolmentYear) } : undefined,
    recordedBy: p.recordedBy?.name ?? null,
    forRegistration: p.forRegistration, // a new member's membership fee
    forRenewal: p.forRenewal, // an expired membership renewed from the Online Payment page
    hasSlip: Boolean(p.slipPath),
  };
}

export const planOut = (p) => ({
  id: p.id, name: p.name, amount: p.amount, fund: p.fund, period: p.period === 'MONTHLY' ? 'month' : 'year', note: p.note, featured: p.featured,
  category: p.category, categoryLabel: FEE_CATEGORY_LABEL[p.category],
});

/** Last day the member is paid up to, or null. */
export async function paidUntil(userId) {
  const last = await prisma.payment.findFirst({
    where: { userId, status: 'PAID' },
    orderBy: { periodEnd: 'desc' },
    select: { periodEnd: true },
  });
  return ymd(last?.periodEnd);
}

/**
 * The period a new payment on this plan will cover: starts after the last paid period (or today).
 * A new member's fee covers 12 months from that day; the other yearly plans, the financial year (April–March).
 */
export async function nextPeriod(userId, plan) {
  const until = await paidUntil(userId);
  const start = until && until >= today() ? addDays(until, 1) : today();
  if (plan.period === 'MONTHLY') {
    return { start: monthStart(start), end: monthEnd(start), label: monthLabel(start) };
  }
  if (plan.category === 'NEW_MEMBER') return { start, end: addDays(addYears(start, 1), -1), label: `1 year from ${dayLabel(start)}` };
  const fy = financialYear(start);
  return { start: fy.start, end: fy.end, label: `Year ${fy.label}` };
}

/** Several months paid together, from the month of `start`: "October – December 2026". */
export function monthsPeriod(start, months) {
  const first = monthStart(start);
  const last = addMonths(first, months - 1);
  if (months === 1) return { start: first, end: monthEnd(first), label: monthLabel(first) };
  const from = first.slice(0, 4) === last.slice(0, 4) ? monthLabel(first).replace(/ \d{4}$/, '') : monthLabel(first);
  return { start: first, end: monthEnd(last), label: `${from} – ${monthLabel(last)}` };
}

const DUES_MONTHS = 3; // counted as due for a member with no payment on record
const MONTHS_AHEAD = 12; // how many more months can be paid for now

/**
 * The months a member can pay for with the monthly plan, as "2026-10": from the first one not paid yet, to 12 months ahead.
 * A member with no payment on record may have paid at the Bar office before this website, so for them only the
 * last 3 months are counted as due. `current` is this month; `first` is after it when they are paid up.
 */
export function monthsToPay(u, until, on = today()) {
  const unpaid = u.memberSince ? Math.max(1, Math.min(DUES_MONTHS, monthsFromTo(ymd(u.memberSince), on))) : 1;
  const first = until ? monthStart(addDays(until, 1)) : addMonths(on, 1 - unpaid);
  const current = monthStart(on);
  return { first: first.slice(0, 7), current: current.slice(0, 7), last: addMonths(first > current ? first : current, MONTHS_AHEAD).slice(0, 7) };
}

/** The months chosen, "2026-10" to "2027-02", checked → the period they cover, and how many they are (`months`). */
export function chosenMonths(u, until, { from, to }) {
  const { first, current, last } = monthsToPay(u, until);
  const before = monthsToPay(u, until, addDays(today(), -1)); // a page opened on the last day of a month and sent after midnight still goes through
  const latestStart = first > current ? first : current; // this month can't be left out
  const earliestEnd = before.first > before.current ? before.first : before.current;
  if (!from || !to || from < before.first || from > latestStart || to < earliestEnd || to > last || from > to) {
    throw new HttpError(409, 'These months can’t be paid for. Please choose the months again.', [{ field: 'months', message: 'Please choose the months again.' }]);
  }
  const months = monthsFromTo(from, to);
  return { ...monthsPeriod(`${from}-01`, months), months };
}

/** The months chosen on a form (zod): optional, for the yearly plan has none. */
export const zMonth = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/, 'Choose the months again.').optional();

async function nextReceiptNo(tx) {
  const yy = today().slice(2, 4);
  const prefix = `TXN-${yy}-`;
  // Highest number so far this year + 1 (numbers are zero-padded, so text order = number order).
  const last = await tx.payment.findFirst({ where: { receiptNo: { startsWith: prefix } }, orderBy: { receiptNo: 'desc' }, select: { receiptNo: true } });
  const n = last ? Number.parseInt(last.receiptNo.slice(prefix.length), 10) + 1 : 1;
  return `${prefix}${String(n).padStart(5, '0')}`;
}

/**
 * Mark a payment PAID and give it a receipt number. Safe to call twice (webhook + browser).
 * also(tx, receiptNo): other changes to save together with it — all or nothing.
 */
export async function markPaid(paymentId, data = {}, also = null) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction(async (tx) => {
        const p = await tx.payment.findUnique({ where: { id: paymentId } });
        if (!p) throw new HttpError(404, 'Payment not found');
        if (p.status === 'PAID') return p;
        const receiptNo = await nextReceiptNo(tx);
        await also?.(tx, receiptNo);
        return tx.payment.update({
          where: { id: paymentId },
          data: { ...data, status: 'PAID', paidAt: data.paidAt ?? new Date(), receiptNo },
        });
      });
    } catch (err) {
      // Two payments finishing at the same moment can pick the same receipt number — retry.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002' && attempt < 2) continue;
      throw err;
    }
  }
  return null;
}

// ── Razorpay ─────────────────────────────────────────────────

export async function createRazorpayOrder({ amount, receipt, notes }) {
  const { keyId, keySecret } = config.razorpay;
  const r = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ amount: amount * 100, currency: 'INR', receipt, notes }),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new HttpError(502, `Payment gateway error: ${body?.error?.description || r.status}`);
  return body;
}

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

export function verifyCheckoutSignature({ orderId, paymentId, signature }) {
  const expected = crypto.createHmac('sha256', config.razorpay.keySecret).update(`${orderId}|${paymentId}`).digest('hex');
  return safeEqual(expected, signature);
}

export function verifyWebhookSignature(rawBody, signature) {
  if (!config.razorpay.webhookSecret || !signature) return false;
  const expected = crypto.createHmac('sha256', config.razorpay.webhookSecret).update(rawBody).digest('hex');
  return safeEqual(expected, signature);
}

// ── UPI QR ───────────────────────────────────────────────────

export async function upiSettings() {
  const s = await prisma.setting.findUnique({ where: { key: 'payment' } });
  return { upiId: s?.value?.upiId || '', payeeName: s?.value?.payeeName || 'District Bar Association SAS Nagar' };
}

/** The Association's bank account for bank transfers (Site Settings), or null until all of it is filled in. */
export async function bankDetails() {
  const v = (await prisma.setting.findUnique({ where: { key: 'payment' } }))?.value;
  if (!v?.accountNo || !v.ifsc || !v.bankName) return null;
  return { accountName: v.accountName || v.payeeName, accountNo: v.accountNo, ifsc: v.ifsc, bankName: v.bankName };
}

export function upiLink({ upiId, payeeName }, amount, note) {
  const q = new URLSearchParams({ pa: upiId, pn: payeeName, am: String(amount), cu: 'INR', tn: note.slice(0, 50) });
  return `upi://pay?${q.toString()}`;
}

export const dateOrNull = (s) => (s ? toDate(s) : null);
