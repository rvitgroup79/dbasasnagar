// Admin → Subscriptions: who has paid, dues pending, cash entries, verifying the payments members send (subscriptions, renewals and new members' membership fees).
import { Router } from 'express';
import { z } from 'zod';
import { HttpError, ilike, notFound, paging, parse, zOptDate, zOptText, zRupees, zText } from '../../lib/http.js';
import { monthStart, toDate, today, ymd } from '../../lib/dates.js';
import { FEE_CATEGORY_LABEL, advName, isRegistering, paidUpFilter } from '../../lib/members.js';
import { can } from '../../config/permissions.js';
import { prisma } from '../../lib/prisma.js';
import { requirePermission } from '../../middleware/auth.js';
import { logActivity } from '../../services/activity.js';
import { markPaid, nextPeriod, paymentOut, planOut } from '../../services/payments.js';
import { decidePayment } from '../../services/registration.js';
import { decideRenewal } from '../../services/renewal.js';

const router = Router();
const view = requirePermission('subscriptions.view');
const record = requirePermission('subscriptions.record');
const anyOf = (...permissions) => (req, _res, next) => {
  if (!permissions.some((p) => can(req.user?.role, p))) throw new HttpError(403, 'Your role does not allow this action.');
  next();
};
/** Whoever verifies payments also needs the payments list. */
const viewOrRecord = anyOf('subscriptions.view', 'subscriptions.record', 'members.verifyPayment');
const include = { user: { select: { id: true, name: true, enrolmentNo: true } }, recordedBy: { select: { name: true } } };

/** Totals for the top of the page. */
router.get('/summary', view, async (_req, res) => {
  const t = today();
  const monthFrom = toDate(monthStart(t));
  const [members, paidUp, collectedMonth, toVerify, plans] = await Promise.all([
    prisma.user.count({ where: { role: 'ADVOCATE', status: 'APPROVED' } }),
    prisma.user.count({ where: { role: 'ADVOCATE', status: 'APPROVED', ...paidUpFilter() } }),
    prisma.payment.aggregate({ where: { status: 'PAID', paidAt: { gte: monthFrom } }, _sum: { amount: true }, _count: true }),
    prisma.payment.count({ where: { status: 'SUBMITTED' } }),
    prisma.subscriptionPlan.findMany({ orderBy: { amount: 'asc' } }),
  ]);
  res.json({
    members, paidUp, duesPending: members - paidUp,
    collectedThisMonth: collectedMonth._sum.amount ?? 0, paymentsThisMonth: collectedMonth._count,
    awaitingVerification: toVerify,
    plans: plans.map((p) => ({ ...planOut(p), active: p.active })),
  });
});

function paymentWhere({ status, from, to, q }) {
  const where = { status: status ? parse(z.enum(['PAID', 'SUBMITTED', 'FAILED', 'CREATED']), status) : { in: ['PAID', 'SUBMITTED'] } };
  if (from || to) where.createdAt = { ...(from && { gte: new Date(`${from}T00:00:00+05:30`) }), ...(to && { lte: new Date(`${to}T23:59:59.999+05:30`) }) };
  if (q) where.OR = [{ receiptNo: ilike(q) }, { reference: ilike(q) }, { user: { name: ilike(q) } }, { user: { enrolmentNo: ilike(q) } }];
  return where;
}

/** Payments list. ?status=PAID|SUBMITTED|FAILED &from= &to= &q= */
router.get('/payments', viewOrRecord, async (req, res) => {
  const where = paymentWhere(req.query);
  const { skip, take, wrap } = paging(req.query);
  const [rows, total, sum] = await Promise.all([
    prisma.payment.findMany({ where, include, orderBy: { createdAt: 'desc' }, skip, take }),
    prisma.payment.count({ where }),
    prisma.payment.aggregate({ where: { ...where, status: 'PAID' }, _sum: { amount: true } }),
  ]);
  res.json({ ...wrap(rows.map(paymentOut), total), totalPaid: sum._sum.amount ?? 0 });
});

// Columns of the collections register: [header, key, Excel width, type for the PDF].
const COLLECTION_COLUMNS = [
  ['Date', 'date', 12, 'date'], ['Receipt No', 'receiptNo', 15], ['Member', 'member', 30], ['Enrolment No', 'enrolment', 15], ['Period', 'period', 18],
  ['Method', 'method', 14], ['Reference / UTR', 'reference', 20], ['Amount', 'amount', 12, 'money'], ['Status', 'status', 20], ['Recorded by', 'recordedBy', 22],
];

/** Collections register as Excel — same filters as the list. ?format=json: the same rows, for the printable PDF on the Reports page. */
router.get('/payments/export', view, async (req, res) => {
  const rows = await prisma.payment.findMany({ where: paymentWhere(req.query), include, orderBy: { createdAt: 'asc' } });
  let sum = 0;
  const lines = rows.map(paymentOut).map((p) => {
    if (p.statusCode === 'PAID') sum += p.amount;
    const line = { ...p, member: p.member ? advName(p.member.name) : '', enrolment: p.member?.enrolment };
    return Object.fromEntries(COLLECTION_COLUMNS.map(([, key]) => [key, line[key] ?? null]));
  });
  const totals = [{ member: 'Total paid', amount: sum }];
  if (req.query.format === 'json') {
    await logActivity(req, { module: 'Subscriptions', action: 'Exported PDF', detail: `${rows.length} payments` });
    return res.json({ columns: COLLECTION_COLUMNS.map(([header, key, , type]) => ({ header, key, type })), rows: lines, totals });
  }
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Collections');
  ws.columns = COLLECTION_COLUMNS.map(([header, key, width]) => ({ header, key, width }));
  ws.getRow(1).font = { bold: true };
  ws.getColumn('amount').numFmt = '#,##0';
  lines.forEach((l) => ws.addRow(l));
  totals.forEach((t) => { ws.addRow(t).font = { bold: true }; });
  await logActivity(req, { module: 'Subscriptions', action: 'Exported Excel', detail: `${rows.length} payments` });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="dba-collections-${today()}.xlsx"`);
  res.send(Buffer.from(await wb.xlsx.writeBuffer()));
});

/** Members with dues pending (no paid period covering today). */
router.get('/dues', view, async (req, res) => {
  const where = { role: 'ADVOCATE', status: 'APPROVED', NOT: paidUpFilter() };
  if (req.query.q) where.OR = [{ name: ilike(req.query.q) }, { enrolmentNo: ilike(req.query.q) }];
  const { skip, take, wrap } = paging(req.query);
  const [rows, total] = await Promise.all([
    prisma.user.findMany({
      where, orderBy: { name: 'asc' }, skip, take,
      select: { id: true, name: true, enrolmentNo: true, mobile: true, chamber: true, payments: { where: { status: 'PAID' }, orderBy: { periodEnd: 'desc' }, take: 1, select: { periodEnd: true } } },
    }),
    prisma.user.count({ where }),
  ]);
  res.json(wrap(rows.map((u) => ({ id: u.id, name: u.name, enrolment: u.enrolmentNo, mobile: u.mobile, chamber: u.chamber, paidUntil: ymd(u.payments[0]?.periodEnd) })), total));
});

/** Record a payment taken at the Bar office (cash / cheque / bank transfer). */
router.post('/record', record, async (req, res) => {
  const b = parse(z.object({
    userId: zText(40), planId: zText(20),
    method: z.enum(['CASH', 'CHEQUE', 'BANK_TRANSFER', 'UPI']).default('CASH'),
    reference: zOptText(60), note: zOptText(300), date: zOptDate,
  }), req.body);
  const [user, plan] = await Promise.all([
    prisma.user.findUnique({ where: { id: b.userId } }),
    prisma.subscriptionPlan.findUnique({ where: { id: b.planId } }),
  ]);
  if (!user) throw notFound('Member');
  if (!plan) throw notFound('Plan');
  if (isRegistering(user)) throw new HttpError(400, 'This is a new registration, not an active member yet. Their membership fee is verified in the approval queue on Members.');
  const period = await nextPeriod(user.id, plan);
  const p = await prisma.payment.create({
    data: {
      userId: user.id, planId: plan.id, amount: plan.amount, periodLabel: period.label,
      periodStart: toDate(period.start), periodEnd: toDate(period.end),
      method: b.method, reference: b.reference, note: b.note, recordedById: req.user.id,
    },
  });
  const paid = await markPaid(p.id, { paidAt: b.date ? new Date(`${b.date}T12:00:00+05:30`) : new Date() });
  await logActivity(req, { module: 'Subscriptions', action: `Marked paid (${b.method.toLowerCase().replace('_', ' ')})`, detail: `${advName(user.name)} — ₹${plan.amount} ${period.label}, receipt ${paid.receiptNo}` });
  res.status(201).json(paymentOut(await prisma.payment.findUnique({ where: { id: p.id }, include })));
});

/** The payment receipt a member uploaded: private, Bar office only. */
router.get('/payments/:id/slip', viewOrRecord, async (req, res) => {
  const p = await prisma.payment.findUnique({ where: { id: req.params.id }, select: { slipPath: true } });
  if (!p?.slipPath) throw notFound('Payment receipt');
  res.sendFile(p.slipPath, (err) => { if (err && !res.headersSent) res.status(404).json({ error: 'File missing on server' }); });
});

/**
 * Confirm (or reject) a payment the member submitted. A new member's membership fee (services/registration.js) and
 * the renewal of an expired membership (services/renewal.js) need 'members.verifyPayment' (the Treasurer), and
 * rejecting them needs a reason (note), which is emailed to the member.
 */
router.post('/payments/:id/verify', anyOf('subscriptions.record', 'members.verifyPayment'), async (req, res) => {
  const { approve, note } = parse(z.object({ approve: z.boolean(), note: zOptText(300) }), req.body);
  const p = await prisma.payment.findUnique({ where: { id: req.params.id }, include });
  if (!p) throw notFound('Payment');
  if (!can(req.user.role, p.forRegistration || p.forRenewal ? 'members.verifyPayment' : 'subscriptions.record')) throw new HttpError(403, 'Your role does not allow this action.');
  if (p.forRegistration) {
    const { email } = await decidePayment(req, p, { approve, reason: note });
    return res.json({ ...paymentOut(await prisma.payment.findUnique({ where: { id: p.id }, include })), email });
  }
  if (p.forRenewal) {
    const email = await decideRenewal(req, p, { approve, reason: note });
    return res.json({ ...paymentOut(await prisma.payment.findUnique({ where: { id: p.id }, include })), email });
  }
  if (p.status !== 'SUBMITTED') throw new HttpError(400, 'This payment is not waiting for verification.');
  if (approve) {
    await prisma.payment.update({ where: { id: p.id }, data: { recordedById: req.user.id, note } });
    await markPaid(p.id);
  } else {
    await prisma.payment.update({ where: { id: p.id }, data: { status: 'FAILED', recordedById: req.user.id, note } });
  }
  await logActivity(req, { module: 'Subscriptions', action: approve ? 'Verified UPI payment' : 'Rejected UPI payment', detail: `${advName(p.user.name)} — ₹${p.amount}, UTR ${p.reference}${note ? ` (${note})` : ''}` });
  res.json(paymentOut(await prisma.payment.findUnique({ where: { id: p.id }, include })));
});

/** Change plan amounts (President / Treasurer). */
router.patch('/plans/:id', requirePermission('accounts.manage'), async (req, res) => {
  const b = parse(z.object({ amount: zRupees.optional(), note: zOptText(200), active: z.boolean().optional(), featured: z.boolean().optional() }), req.body);
  if (!('note' in (req.body ?? {}))) delete b.note; // leave the note alone unless it was sent
  const p = await prisma.subscriptionPlan.update({ where: { id: req.params.id }, data: b });
  await logActivity(req, { module: 'Subscriptions', action: 'Changed plan', detail: `${FEE_CATEGORY_LABEL[p.category]} — ${p.name}: ₹${p.amount}${p.active ? '' : ' (inactive)'}` });
  res.json(planOut(p));
});

export default router;
