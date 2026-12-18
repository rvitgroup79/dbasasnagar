// Donation & Tickets (website page /donation-tickets): anyone can send a donation or buy tickets, without signing in.
//   1. The visitor pays by UPI QR (or bank transfer) and sends the UTR and the payment receipt → SUBMITTED.
//   2. The Treasurer verifies the payment in Admin → Donations & Tickets → VERIFIED, or rejects it with a reason → REJECTED.
//      A verified donation is added to Income & Expenses (head "Donations").
//   3. Tickets: the buyer collects them at the Bar office; the Treasurer marks them handed over → HANDED_OVER,
//      which records the sale from that Treasurer's tickets (as in Admin → E-Tickets).
// The visitor gets an email at each step when they gave an email address.
import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { config } from '../config/env.js';
import { HttpError } from '../lib/http.js';
import { istDateTime, toDate, today } from '../lib/dates.js';
import { prisma } from '../lib/prisma.js';
import { logActivity } from './activity.js';
import { mailEnabled, sendMail } from './mail.js';
import { officeDetails } from './memberMail.js';
import { METHOD_LABEL, bankDetails, upiSettings } from './payments.js';
import { ORG } from './emailTemplates.js';
import { build, rupees } from './registrationEmails.js';

export const DONATION_HEAD = 'Donations'; // the income head in Admin → Income & Expenses
export const KIND_LABEL = { DONATION: 'Donation', TICKETS: 'Tickets' };
export const STATUS_LABEL = { SUBMITTED: 'Pending verification', VERIFIED: 'Verified', REJECTED: 'Rejected', HANDED_OVER: 'Handed over' };
const PREFIX = { DONATION: 'DON', TICKETS: 'TKT' };

const fieldError = (status, field, message) => new HttpError(status, message, [{ field, message }]);

// The link in the "verified" email that opens the payer's e-ticket / donation receipt: /donation-tickets/slip/<id>-<signature>.
// It opens that one slip and nothing else.
const signature = (id) => crypto.createHmac('sha256', config.jwtSecret).update(`order-slip:${id}`).digest('hex').slice(0, 40);
export const slipUrl = (id) => `${config.siteUrl}/donation-tickets/slip/${id}-${signature(id)}`;

/** The order id in a slip link, or null if the link was not made by this server. */
export function readSlipToken(token) {
  const m = /^([a-z0-9]{10,40})-([0-9a-f]{40})$/.exec(String(token ?? ''));
  if (!m) return null;
  return crypto.timingSafeEqual(Buffer.from(m[2]), Buffer.from(signature(m[1]))) ? m[1] : null;
}

/** What the page needs: the tickets on sale and the ways to pay. */
export async function shopPage() {
  const [types, upi, bank] = await Promise.all([
    prisma.ticketType.findMany({ where: { active: true, price: { gt: 0 } }, orderBy: { price: 'asc' } }),
    upiSettings(),
    bankDetails(),
  ]);
  return {
    tickets: types.map((t) => ({ id: t.id, name: t.name, short: t.short, price: t.price })),
    methods: { upi: upi.upiId ? { upiId: upi.upiId, payeeName: upi.payeeName } : null, bank },
  };
}

/** DON-26-0001: the next number of this kind this year. */
async function nextRefNo(tx, kind) {
  const prefix = `${PREFIX[kind]}-${today().slice(2, 4)}-`;
  const last = await tx.onlineOrder.findFirst({ where: { refNo: { startsWith: prefix } }, orderBy: { refNo: 'desc' }, select: { refNo: true } });
  const n = last ? Number.parseInt(last.refNo.slice(prefix.length), 10) + 1 : 1;
  return `${prefix}${String(n).padStart(4, '0')}`;
}

/** [{ type, quantity }] → the lines at today's prices. Unknown or stopped tickets are refused. */
async function ticketLines(items) {
  const types = await prisma.ticketType.findMany({ where: { id: { in: items.map((i) => i.type) }, active: true, price: { gt: 0 } } });
  const lines = [];
  for (const t of types) {
    const quantity = items.filter((i) => i.type === t.id).reduce((s, i) => s + i.quantity, 0);
    if (quantity > 0) lines.push({ type: t.id, name: t.short, price: t.price, quantity, amount: t.price * quantity });
  }
  if (lines.length !== new Set(items.filter((i) => i.quantity > 0).map((i) => i.type)).size) {
    throw fieldError(400, 'items', 'One of these tickets is no longer on sale. Please reload the page.');
  }
  if (!lines.length) throw fieldError(400, 'items', 'Choose at least one ticket.');
  return lines;
}

/** A UTR may be used once, here and for the members' payments. */
async function referenceUsed(reference) {
  const [order, payment] = await Promise.all([
    prisma.onlineOrder.findFirst({ where: { reference, status: { not: 'REJECTED' } }, select: { id: true } }),
    prisma.payment.findFirst({ where: { reference, status: { in: ['SUBMITTED', 'PAID'] } }, select: { id: true } }),
  ]);
  return Boolean(order || payment);
}

/**
 * The visitor paid and sends the details. b: { kind, name, mobile, email, purpose, amount (donation), items (tickets), method, reference }.
 * → the order.
 */
export async function submitOrder(req, b, slipPath) {
  const page = await shopPage();
  if (!(b.method === 'UPI' ? page.methods.upi : page.methods.bank)) throw fieldError(400, 'method', 'This way to pay is not available. Please choose another one.');
  const lines = b.kind === 'TICKETS' ? await ticketLines(b.items ?? []) : null;
  const amount = lines ? lines.reduce((s, l) => s + l.amount, 0) : b.amount;
  if (!amount || amount < 1) throw fieldError(400, 'amount', 'Enter the amount you are donating.');
  if (await referenceUsed(b.reference)) throw fieldError(409, 'reference', 'This reference number has already been used for another payment.');

  let order;
  for (let attempt = 0; attempt < 3 && !order; attempt += 1) {
    try {
      order = await prisma.$transaction(async (tx) => tx.onlineOrder.create({
        data: {
          refNo: await nextRefNo(tx, b.kind), kind: b.kind, name: b.name, mobile: b.mobile, email: b.email, purpose: b.kind === 'DONATION' ? b.purpose : null,
          items: lines ?? Prisma.DbNull, amount, method: b.method, reference: b.reference, slipPath,
        },
      }));
    } catch (err) {
      // Two orders at the same moment can pick the same number — try again. The UTR has no unique index, so check it here.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002' && attempt < 2) continue;
      throw err;
    }
  }
  await logActivity(req, { user: null, module: 'Donations & Tickets', action: `Received online ${b.kind === 'DONATION' ? 'donation' : 'ticket order'}`, detail: `${order.refNo} — ${order.name}, ${rupees(amount)}, ${METHOD_LABEL[b.method]} ref. ${b.reference}` });
  emailOrder(req, order.id).catch((err) => console.error('[mail] Donation/ticket email not sent:', err)); // the visitor doesn't wait for the mail server
  return order;
}

/** For the visitor's status check and the admin list. */
export function orderOut(o, { admin = false } = {}) {
  return {
    refNo: o.refNo, kind: o.kind, kindLabel: KIND_LABEL[o.kind], name: o.name, amount: o.amount, items: o.items ?? [], purpose: o.purpose,
    status: o.status, statusLabel: STATUS_LABEL[o.status], reason: o.status === 'REJECTED' ? o.note : null, createdAt: istDateTime(o.createdAt),
    // Verified: what the e-ticket / donation receipt shows (the visitor asked with the reference no. and their mobile).
    ...(['VERIFIED', 'HANDED_OVER'].includes(o.status) && { verifiedOn: istDateTime(o.decidedAt).slice(0, 10), method: METHOD_LABEL[o.method], reference: o.reference }),
    ...(admin && {
      id: o.id, mobile: o.mobile, email: o.email, method: METHOD_LABEL[o.method], reference: o.reference,
      decidedBy: o.decidedBy?.name ?? null, decidedAt: o.decidedAt ? istDateTime(o.decidedAt) : null,
      handedOverBy: o.handedOverBy?.name ?? null, handedOverAt: o.handedOverAt ? istDateTime(o.handedOverAt) : null,
    }),
  };
}

// ── Emails to the visitor ────────────────────────────────────

const WHY = `You are receiving this email because a payment was sent with this email address on the Donation & Tickets page of the ${ORG} website.`;
const ticketList = (o) => (o.items ?? []).map((l) => `${l.quantity} × ${l.name}`).join(', ');
const orderRows = (o) => [
  ['Reference no.', o.refNo, 'mono'],
  ...(o.kind === 'TICKETS' ? [['Tickets', ticketList(o)]] : o.purpose ? [['Purpose', o.purpose]] : []),
  ['Amount', rupees(o.amount)], ['Paid by', METHOD_LABEL[o.method]], ['UTR / reference no.', o.reference, 'mono'],
];

/** Donation verified: a short, simple thank-you with the receipt link. */
function donationThanksEmail(o, m) {
  const on = (o.decidedAt ?? new Date()).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
  return build({
    ...m,
    subject: `Thank you for your donation, ${o.name}`,
    preheader: `We have received your donation of ${rupees(o.amount)}. Thank you for your support.`,
    heading: 'Thank you for your donation',
    intro: [
      `We have received your donation of ${rupees(o.amount)} to the ${ORG}${o.purpose ? ` for ${o.purpose}` : ''}.`,
      'Your support helps the Bar Association serve its members and the legal community of SAS Nagar, Mohali. We are truly grateful.',
    ],
    rows: [['Reference no.', o.refNo, 'mono'], ['Amount', rupees(o.amount)], ['Date', on]],
    cta: { href: slipUrl(o.id), label: 'Download your donation receipt' },
    outro: ['Thank you once again for your kindness.'],
  });
}

/** Tickets verified: what was paid, which tickets, and how to collect them at the Bar office. */
function ticketsReadyEmail(o, m) {
  const items = o.items ?? [];
  const count = items.reduce((n, l) => n + l.quantity, 0);
  const address = m.office?.address?.trim().split(/\s*\n\s*/).join(', ');
  const phone = m.office?.phone?.trim();
  // Office hours from Admin → Site Settings, one "Days: time" per line.
  const hours = (m.office?.hours ?? '').split('\n').map((h) => h.trim()).filter(Boolean);
  return build({
    ...m,
    subject: `Payment verified — collect your tickets (${o.refNo})`,
    preheader: `Your payment of ${rupees(o.amount)} is verified. Collect your ${count} ticket${count === 1 ? '' : 's'} at the Bar office.`,
    heading: 'Payment verified — your tickets are ready',
    intro: [`We have verified your payment of ${rupees(o.amount)}. Your ${count} ticket${count === 1 ? ' is' : 's are'} ready to collect at the Bar office.`],
    rowsTitle: 'Payment and ticket details',
    rows: [
      ['Reference no.', o.refNo, 'mono'],
      ['Name', o.name],
      ['Mobile', o.mobile],
      ...items.map((l) => [l.name, `${l.quantity} × ${rupees(l.price)} = ${rupees(l.amount)}`]),
      ['Total tickets', String(count)],
      ['Amount paid', rupees(o.amount)],
      ['Paid by', METHOD_LABEL[o.method]],
      ['UTR / reference no.', o.reference, 'mono'],
      ...(o.decidedAt ? [['Verified on', o.decidedAt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })]] : []),
      ['Status', 'Ready to collect'],
    ],
    stepsTitle: 'How to collect your tickets',
    steps: [
      `Come to the Bar office${address ? `: ${address}` : ''}.`,
      hours.length ? `Office hours: ${hours.join('; ')}.` : 'Please come on a working day during office hours.',
      `Show this email or the e-ticket (on your phone or printed), or tell the office your reference no. ${o.refNo}.`,
      `The office will check it and hand over your ${count} ticket${count === 1 ? '' : 's'}. Please count them before you leave.`,
      'If someone else collects them for you, give them this email or the e-ticket.',
    ],
    cta: { href: slipUrl(o.id), label: 'Download your e-ticket' },
    callout: { title: 'Keep this email.', text: 'The e-ticket is your proof of payment until you collect the tickets.' },
    outro: [`Questions? Please contact the Bar office${phone ? ` on ${phone}` : ''}.`],
  });
}

export function orderEmail(o, office) {
  const m = { name: o.name, office, why: WHY, plainName: true };
  const url = `${config.siteUrl}/donation-tickets`;
  const what = o.kind === 'DONATION' ? 'donation' : 'ticket order';
  if (o.status === 'REJECTED') {
    return build({
      ...m,
      subject: `Your ${what} payment could not be verified`,
      preheader: `Reason: ${o.note}`,
      heading: 'Your payment could not be verified',
      intro: ['We checked your payment and could not confirm it.'],
      rows: [['Reason', o.note], ...orderRows(o)],
      steps: ['If you have already paid, send it again on the Donation & Tickets page with a clear receipt that shows the UTR number, amount and date.', 'If you think this is a mistake, please contact the Bar office.'],
      cta: { href: url, label: 'Open Donation & Tickets' },
    });
  }
  if (o.status === 'VERIFIED' || o.status === 'HANDED_OVER') {
    return o.kind === 'DONATION'
      ? donationThanksEmail(o, m)
      : ticketsReadyEmail(o, m);
  }
  return build({
    ...m,
    subject: `We have received your ${what} — ${o.refNo}`,
    preheader: `We have your payment details for ${rupees(o.amount)}. We will verify the payment.`,
    heading: `We have received your ${what}`,
    intro: ['Thank you. We will now check your payment and email you the result.'],
    rows: [...orderRows(o), ['Status', 'Payment submitted, pending verification']],
    outro: [`Once the payment is verified, we will email you ${o.kind === 'DONATION' ? 'your donation receipt' : 'your e-ticket'}.`],
  });
}

/** Never throws: → { sent, to, … }. Logged in the activity log. */
async function emailOrder(req, id) {
  const o = await prisma.onlineOrder.findUnique({ where: { id } });
  if (!o.email) return { sent: false, to: null, error: 'No email address was given.' };
  let email;
  try {
    const message = orderEmail(o, await officeDetails());
    await sendMail({ to: o.email, ...message });
    email = { sent: true, to: o.email, subject: message.subject };
  } catch (err) {
    console.error(`[mail] Email for ${o.refNo} not sent:`, err.message);
    email = { sent: false, to: o.email, error: mailEnabled() ? 'The email could not be sent.' : 'Email is not set up on the server.' };
  }
  await logActivity(req, { user: req.user ?? null, module: 'Donations & Tickets', action: email.sent ? 'Emailed payer' : 'Email not sent', detail: `${o.refNo} — ${email.sent ? `“${email.subject}” to ${email.to}` : email.error}` });
  return email;
}

// ── The Treasurer's side ─────────────────────────────────────

/** Verify (approve) or reject a payment. → { order, email } */
export async function decideOrder(req, id, { approve, reason }) {
  const o = await prisma.onlineOrder.findUnique({ where: { id } });
  if (!o) throw new HttpError(404, 'Not found');
  if (o.status !== 'SUBMITTED') throw new HttpError(409, 'This payment has already been decided. Please refresh the page.');
  if (!approve && !reason) throw fieldError(400, 'reason', 'Give the reason: it is emailed to the payer.');
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.onlineOrder.updateMany({
      where: { id, status: 'SUBMITTED' },
      data: { status: approve ? 'VERIFIED' : 'REJECTED', note: approve ? null : reason, decidedById: req.user.id, decidedAt: new Date() },
    });
    if (!count) throw new HttpError(409, 'Someone else has already decided this payment. Please refresh the page.');
    if (approve && o.kind === 'DONATION') {
      // Members see the accounts too, so the entry has the reference no., not the donor's name.
      const e = await tx.ledgerEntry.create({
        data: { date: toDate(today()), kind: 'income', head: DONATION_HEAD, amount: o.amount, particulars: `Online donation ${o.refNo}`, mode: METHOD_LABEL[o.method], voucher: o.refNo },
      });
      await tx.onlineOrder.update({ where: { id }, data: { ledgerEntryId: e.id } });
    }
  });
  const what = o.kind === 'DONATION' ? 'donation' : 'ticket order';
  await logActivity(req, { module: 'Donations & Tickets', action: approve ? `Verified ${what}` : `Rejected ${what}`, detail: `${o.refNo} — ${o.name}, ${rupees(o.amount)}${approve ? '' : `: ${reason}`}` });
  return { email: await emailOrder(req, id) };
}
