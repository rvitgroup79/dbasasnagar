// Member side of subscription payments (e-Diary → Subscription).
import fs from 'node:fs/promises';
import { Router } from 'express';
import { z } from 'zod';
import { HttpError, notFound, parse, zText } from '../lib/http.js';
import { toDate, today } from '../lib/dates.js';
import { prisma } from '../lib/prisma.js';
import { FEE_CATEGORY_LABEL, feeCategory } from '../lib/members.js';
import { requireAuth } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import { logActivity } from '../services/activity.js';
import {
  chosenMonths, createRazorpayOrder, markPaid, monthsToPay, nextPeriod, paidUntil, paymentOut, planOut, razorpayConfigured,
  upiLink, upiSettings, verifyCheckoutSignature, verifyWebhookSignature, zMonth,
} from '../services/payments.js';
import { config } from '../config/env.js';

const router = Router();

/** Razorpay server-to-server confirmation. Mounted with express.raw() in app.js. */
export async function razorpayWebhook(req, res) {
  if (!verifyWebhookSignature(req.body, req.get('x-razorpay-signature'))) return res.status(400).json({ error: 'Bad signature' });
  const event = JSON.parse(req.body.toString('utf8'));
  const entity = event?.payload?.payment?.entity;
  if (entity && ['payment.captured', 'order.paid'].includes(event.event)) {
    const p = await prisma.payment.findUnique({ where: { gatewayOrderId: entity.order_id } });
    if (p) {
      const method = { upi: 'UPI', card: 'CARD', netbanking: 'NETBANKING' }[entity.method] ?? 'OTHER';
      await markPaid(p.id, { method, gatewayPaymentId: entity.id });
    }
  }
  res.json({ ok: true });
}

router.get('/plans', async (_req, res) => {
  const plans = await prisma.subscriptionPlan.findMany({ where: { active: true }, orderBy: { amount: 'asc' } });
  res.json(plans.map(planOut));
});

/** Which ways to pay are switched on (for the public Online Payment page): yes / no only. */
router.get('/methods', async (_req, res) => {
  const upi = await upiSettings();
  res.json({ razorpay: razorpayConfigured(), upi: Boolean(upi.upiId) });
});

router.use(requireAuth);

/** My payments, how long I'm paid up to, and which ways to pay are available. */
router.get('/mine', async (req, res) => {
  const [rows, until, upi] = await Promise.all([
    prisma.payment.findMany({ where: { userId: req.user.id, status: { in: ['PAID', 'SUBMITTED'] } }, orderBy: { createdAt: 'desc' }, include: { plan: true } }),
    paidUntil(req.user.id),
    upiSettings(),
  ]);
  res.json({
    paidUntil: until,
    lifeMember: req.user.lifeMember, // life members pay no monthly subscription
    duesPending: !req.user.lifeMember && (!until || until < today()),
    category: feeCategory(req.user), // the plans this member pays
    categoryLabel: FEE_CATEGORY_LABEL[feeCategory(req.user)],
    months: monthsToPay(req.user, until), // the monthly plan: which months can be paid for
    payments: rows.map(paymentOut),
    methods: { razorpay: razorpayConfigured(), upi: Boolean(upi.upiId) },
    upi,
  });
});

/**
 * Start a payment for a plan. Monthly plan: `from` and `to`, the months to pay for (without them: the next month).
 *  method "razorpay" → returns the order for Razorpay Checkout.
 *  method "upi"      → returns a UPI link to show as a QR code; the member then submits the UTR.
 */
router.post('/order', async (req, res) => {
  const b = parse(z.object({ planId: zText(20), method: z.enum(['razorpay', 'upi']).default('upi'), from: zMonth, to: zMonth }), req.body);
  const plan = await prisma.subscriptionPlan.findFirst({ where: { id: b.planId, active: true } });
  if (!plan) throw notFound('Plan');
  const mine = feeCategory(req.user);
  if (plan.category !== mine) throw new HttpError(400, `This plan is for “${FEE_CATEGORY_LABEL[plan.category]}”. Your fees are “${FEE_CATEGORY_LABEL[mine]}”: please choose one of those plans.`);
  // Check the method is available before touching any earlier unfinished payment.
  if (b.method === 'razorpay' && !razorpayConfigured()) throw new HttpError(400, 'Online card/netbanking payment is not available yet. Please pay by UPI QR.');
  const upi = b.method === 'upi' ? await upiSettings() : null;
  if (upi && !upi.upiId) throw new HttpError(400, 'UPI payment is not set up yet. Please pay at the Bar office.');

  const chosen = plan.period === 'MONTHLY' && (b.from || b.to);
  const period = chosen ? chosenMonths(req.user, await paidUntil(req.user.id), b) : await nextPeriod(req.user.id, plan);
  const amount = plan.amount * (period.months ?? 1);

  // Re-use an unfinished payment for the same plan instead of piling up new ones.
  await prisma.payment.deleteMany({ where: { userId: req.user.id, status: 'CREATED' } });
  // Don't take a second payment for a period whose UPI payment is still being verified.
  const waiting = await prisma.payment.findFirst({ where: { userId: req.user.id, status: 'SUBMITTED', periodStart: { lte: toDate(period.end) }, periodEnd: { gte: toDate(period.start) } } });
  if (waiting) throw new HttpError(409, `Your payment for ${waiting.periodLabel} is waiting for the Treasurer to verify it. Please wait for it to be confirmed before paying again.`);
  const payment = await prisma.payment.create({
    data: {
      userId: req.user.id, planId: plan.id, amount,
      periodLabel: period.label, periodStart: toDate(period.start), periodEnd: toDate(period.end), status: 'CREATED',
    },
  });

  if (b.method === 'razorpay') {
    const order = await createRazorpayOrder({ amount, receipt: payment.id, notes: { member: req.user.enrolmentNo ?? req.user.name, period: period.label } });
    await prisma.payment.update({ where: { id: payment.id }, data: { gatewayOrderId: order.id } });
    return res.status(201).json({
      paymentId: payment.id,
      method: 'razorpay',
      razorpay: {
        key: config.razorpay.keyId, orderId: order.id, amount: order.amount, currency: 'INR',
        name: 'District Bar Association, SAS Nagar', description: `Subscription — ${period.label}`,
        prefill: { name: req.user.name, email: req.user.email, contact: req.user.mobile },
      },
      period,
    });
  }

  res.status(201).json({
    paymentId: payment.id,
    method: 'upi',
    amount,
    period,
    upi: { ...upi, link: upiLink(upi, amount, `DBA ${req.user.enrolmentNo ?? ''} ${period.label}`.trim()) },
  });
});

/** After Razorpay Checkout succeeds in the browser. */
router.post('/verify', async (req, res) => {
  const b = parse(z.object({ razorpay_order_id: zText(80), razorpay_payment_id: zText(80), razorpay_signature: zText(200) }), req.body);
  const p = await prisma.payment.findFirst({ where: { gatewayOrderId: b.razorpay_order_id, userId: req.user.id } });
  if (!p) throw notFound('Payment');
  if (!verifyCheckoutSignature({ orderId: b.razorpay_order_id, paymentId: b.razorpay_payment_id, signature: b.razorpay_signature })) {
    await prisma.payment.update({ where: { id: p.id }, data: { status: 'FAILED' } });
    throw new HttpError(400, 'Payment could not be verified. If money was deducted, it will be confirmed automatically or refunded by the bank.');
  }
  const paid = await markPaid(p.id, { gatewayPaymentId: b.razorpay_payment_id });
  await logActivity(req, { module: 'Subscriptions', action: 'Paid online', detail: `₹${paid.amount} — ${paid.periodLabel} (${paid.receiptNo})` });
  res.json(paymentOut(paid));
});

/**
 * After paying by UPI QR: the member enters the 12-digit UTR and can add the payment receipt; the office verifies it.
 * { utr }, or multipart: utr + "slip" (optional: PDF, JPG or PNG).
 */
router.post('/:id/utr', async (req, _res, next) => {
  // Before the upload, so nothing is stored for a payment that isn't theirs or was already sent.
  const p = await prisma.payment.findFirst({ where: { id: req.params.id, userId: req.user.id } });
  if (!p) throw notFound('Payment');
  if (p.status !== 'CREATED') throw new HttpError(400, 'This payment has already been submitted.');
  next();
}, upload({ folder: 'payment-slips', kind: 'document', isPrivate: true }).single('slip'), async (req, res) => {
  let updated;
  try {
    const b = parse(z.object({ utr: z.string().trim().regex(/^[A-Za-z0-9]{8,30}$/, 'Enter the UPI reference / UTR number shown in your UPI app') }), req.body ?? {});
    const reference = b.utr.toUpperCase();
    const dup = await prisma.payment.findFirst({ where: { reference, status: { in: ['SUBMITTED', 'PAID'] } } });
    if (dup) throw new HttpError(409, 'This UTR has already been used for another payment.');
    // Only while it is still unsent: the same form sent twice must not replace the first receipt.
    const { count } = await prisma.payment.updateMany({ where: { id: req.params.id, status: 'CREATED' }, data: { status: 'SUBMITTED', method: 'UPI', reference, slipPath: req.file?.path } });
    if (!count) throw new HttpError(400, 'This payment has already been submitted.');
    updated = await prisma.payment.findUnique({ where: { id: req.params.id } });
  } catch (err) {
    if (req.file) await fs.unlink(req.file.path).catch(() => {}); // not used: don't keep the file
    throw err;
  }
  await logActivity(req, { module: 'Subscriptions', action: 'Submitted UPI payment', detail: `₹${updated.amount} — ${updated.periodLabel}, UTR ${updated.reference}` });
  res.json(paymentOut(updated));
});

export default router;
