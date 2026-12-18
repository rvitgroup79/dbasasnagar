// Admin → Income & Expenses. Treasurer uploads Income and Expenditure Excel
// sheets; Secretary/President can view with filters and export. Members see the entries in their
// e-Diary, view only: routes/accounts.js uses listEntries, yearSummary and listHeads.
import { Router } from 'express';
import { z } from 'zod';
import { HttpError, ilike, notFound, paging, parse, zDate, zOptText, zRupees, zText } from '../../lib/http.js';
import { financialYear, istDateTime, toDate, today, ymd } from '../../lib/dates.js';
import { DEPOSIT_HEAD, MEMBERSHIP_HEAD, cashPart, placeOf } from '../../lib/ledger.js';
import { prisma } from '../../lib/prisma.js';
import { advName, barMemberId, enrolmentWithYear } from '../../lib/members.js';
import { METHOD_LABEL } from '../../services/payments.js';
import { KIND_LABEL as ORDER_KIND, STATUS_LABEL as ORDER_STATUS } from '../../services/onlineOrders.js';
import { requirePermission } from '../../middleware/auth.js';
import { upload } from '../../middleware/upload.js';
import { logActivity } from '../../services/activity.js';
import { ledgerExport, ledgerTable, ledgerTemplate, parseLedgerRows, readSheet } from '../../services/excel.js';

const router = Router();
const view = requirePermission('accounts.view');
const manage = requirePermission('accounts.manage');
const zKind = z.enum(['income', 'expense']);

export const DEFAULT_HEADS = {
  income: ['Member subscriptions', MEMBERSHIP_HEAD, DEPOSIT_HEAD, 'New admission fee', 'Canteen licence fee', 'Photocopy stall licence', 'Welfare fund contribution', 'e-Tickets', 'Donations'],
  expense: ['Staff salaries', 'Electricity & water', 'Library & journals', 'Repairs & maintenance', 'Events & meetings', 'Stationery & printing', 'Website, hosting & WhatsApp API'],
};

const entryOut = (e) => ({
  id: e.id, date: ymd(e.date), kind: e.kind, head: e.head, particulars: e.particulars, amount: e.amount,
  mode: e.mode, voucher: e.voucher, importId: e.importId,
  paidBothWays: placeOf(e.mode) === 'both', cashAmount: e.cashAmount, // "UPI/Cash": the part that was cash, null until given
});

/** Filters shared by the list, totals and export. ?kind= &head= &from= &to= &fy=2026 &q= */
function filters(query) {
  const where = {};
  if (query.kind) where.kind = parse(zKind, query.kind);
  if (query.head) where.head = query.head;
  if (query.mode) where.mode = query.mode;
  if (query.fy && /^\d{4}$/.test(query.fy)) {
    const fy = financialYear(`${query.fy}-04-01`);
    where.date = { gte: toDate(fy.start), lte: toDate(fy.end) };
  }
  if (query.from || query.to) where.date = { ...(query.from && { gte: toDate(parse(zDate, query.from)) }), ...(query.to && { lte: toDate(parse(zDate, query.to)) }) };
  if (query.q) where.OR = [{ particulars: ilike(query.q) }, { head: ilike(query.q) }, { voucher: ilike(query.q) }];
  return where;
}

/**
 * → { income, expense, balance, bank, cash, unsplit, unsplitCount }, where balance = bank + cash + unsplit.
 * unsplit: entries whose mode is both ("UPI/Cash") without the cash part, or that have no mode.
 */
async function totals(where) {
  const [whole, parts] = await Promise.all([
    prisma.ledgerEntry.groupBy({ by: ['kind', 'mode'], where: { AND: [where, { cashAmount: null }] }, _sum: { amount: true }, _count: true }),
    prisma.ledgerEntry.groupBy({ by: ['kind'], where: { AND: [where, { cashAmount: { not: null } }] }, _sum: { amount: true, cashAmount: true } }),
  ]);
  const t = { income: 0, expense: 0, balance: 0, bank: 0, cash: 0, unsplit: 0, unsplitCount: 0 };
  const add = (kind, place, amount) => {
    const signed = kind === 'income' ? amount : -amount;
    t[kind] += amount;
    t.balance += signed;
    t[place] += signed;
  };
  for (const s of whole) {
    const place = placeOf(s.mode);
    const known = place === 'bank' || place === 'cash';
    add(s.kind, known ? place : 'unsplit', s._sum.amount ?? 0);
    if (!known) t.unsplitCount += s._count;
  }
  for (const s of parts) {
    add(s.kind, 'cash', s._sum.cashAmount ?? 0);
    add(s.kind, 'bank', (s._sum.amount ?? 0) - (s._sum.cashAmount ?? 0));
  }
  return t;
}

/**
 * people: the office's list (not the members'): each entry also has who paid, from the member's payment or the
 * online donation it came from, and the search also finds the name, mobile and email.
 */
export async function listEntries(req, res, { people = false } = {}) {
  const where = filters(req.query);
  if (people && req.query.q) {
    const q = String(req.query.q).trim();
    const digits = q.replace(/\D/g, '');
    const match = [{ name: ilike(q) }, { email: ilike(q) }, ...(digits.length >= 4 ? [{ mobile: { contains: digits } }] : [])];
    const orders = await prisma.onlineOrder.findMany({ where: { ledgerEntryId: { not: null }, OR: match }, select: { ledgerEntryId: true } });
    where.OR = [...where.OR, { payment: { user: { OR: match } } }, ...(orders.length ? [{ id: { in: orders.map((o) => o.ledgerEntryId) } }] : [])];
  }
  const { skip, take, wrap } = paging(req.query, { defaultSize: 50, maxSize: 500 });
  const [rows, total, sums] = await Promise.all([
    prisma.ledgerEntry.findMany({
      where, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], skip, take,
      ...(people && { include: { payment: { select: { user: { select: { id: true, name: true, mobile: true, email: true } } } } } }),
    }),
    prisma.ledgerEntry.count({ where }),
    totals(where),
  ]);
  let items = rows.map(entryOut);
  if (people) {
    const orders = await prisma.onlineOrder.findMany({ where: { ledgerEntryId: { in: rows.map((r) => r.id) } }, select: { ledgerEntryId: true, name: true, mobile: true, email: true } });
    const byEntry = new Map(orders.map((o) => [o.ledgerEntryId, o]));
    items = items.map((x, i) => {
      const u = rows[i].payment?.user;
      const o = byEntry.get(x.id);
      const who = u ? { name: advName(u.name), mobile: u.mobile, email: u.email, memberId: u.id } : o ? { name: o.name, mobile: o.mobile, email: o.email } : null;
      return { ...x, who };
    });
  }
  res.json({ ...wrap(items, total), totals: sums });
}
router.get('/', view, (req, res) => listEntries(req, res, { people: true }));

/** Month-by-month and head-wise totals for a financial year (default: current). */
export async function yearSummary(req, res) {
  const fy = financialYear(/^\d{4}$/.test(req.query.fy ?? '') ? `${req.query.fy}-04-01` : today());
  const where = { date: { gte: toDate(fy.start), lte: toDate(fy.end) } };
  const [rows, byHead, sums] = await Promise.all([
    prisma.ledgerEntry.findMany({ where, select: { date: true, kind: true, amount: true } }),
    prisma.ledgerEntry.groupBy({ by: ['kind', 'head'], where, _sum: { amount: true }, orderBy: { _sum: { amount: 'desc' } } }),
    totals(where),
  ]);
  const months = new Map();
  for (let i = 0; i < 12; i += 1) {
    const d = new Date(Date.UTC(Number(fy.start.slice(0, 4)), 3 + i, 1));
    months.set(ymd(d).slice(0, 7), { month: ymd(d).slice(0, 7), income: 0, expense: 0 });
  }
  for (const r of rows) months.get(ymd(r.date).slice(0, 7))[r.kind] += r.amount;
  res.json({
    fy: fy.label, from: fy.start, to: fy.end, totals: sums,
    months: [...months.values()],
    heads: byHead.map((h) => ({ kind: h.kind, head: h.head, amount: h._sum.amount ?? 0 })),
  });
}
router.get('/summary', view, yearSummary);

export async function listHeads(_req, res) {
  const [used, modes] = await Promise.all([
    prisma.ledgerEntry.groupBy({ by: ['kind', 'head'] }),
    prisma.ledgerEntry.groupBy({ by: ['mode'], where: { mode: { not: null } }, orderBy: { mode: 'asc' } }),
  ]);
  const out = { income: new Set(DEFAULT_HEADS.income), expense: new Set(DEFAULT_HEADS.expense) };
  used.forEach((u) => out[u.kind].add(u.head));
  res.json({ income: [...out.income].sort(), expense: [...out.expense].sort(), modes: modes.map((m) => m.mode) });
}
router.get('/heads', view, listHeads);

const xlsx = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

router.get('/template', view, async (req, res) => {
  const kind = parse(zKind, req.query.kind ?? 'income');
  res.setHeader('Content-Type', xlsx);
  res.setHeader('Content-Disposition', `attachment; filename="dba-${kind === 'income' ? 'income' : 'expenditure'}-template.xlsx"`);
  res.send(Buffer.from(await ledgerTemplate(kind, DEFAULT_HEADS[kind])));
});

router.get('/export', view, async (req, res) => {
  const rows = await prisma.ledgerEntry.findMany({ where: filters(req.query), orderBy: { date: 'asc' } });
  // ?format=json: the same statement as a table, for the printable PDF on the Reports page.
  if (req.query.format === 'json') {
    const { columns, rows: lines, totals } = ledgerTable(rows.map(entryOut));
    await logActivity(req, { module: 'Accounts', action: 'Exported PDF', detail: `${rows.length} entries` });
    return res.json({ columns: columns.map(({ header, key, type }) => ({ header, key, type })), rows: lines, totals });
  }
  await logActivity(req, { module: 'Accounts', action: 'Exported Excel', detail: `${rows.length} entries` });
  res.setHeader('Content-Type', xlsx);
  res.setHeader('Content-Disposition', `attachment; filename="dba-accounts-${today()}.xlsx"`);
  res.send(Buffer.from(await ledgerExport(rows.map(entryOut))));
});

const sheetUpload = upload({ kind: 'sheet', memory: true }).single('file');

/**
 * Upload an Income or Expenditure sheet. Multipart: file + kind.
 * ?preview=1 returns the parsed rows and any problems without saving.
 */
router.post('/import', manage, sheetUpload, async (req, res) => {
  const kind = parse(zKind, req.body.kind);
  if (!req.file) throw new HttpError(400, 'Choose the Excel or CSV file.');
  const { entries, errors } = parseLedgerRows(await readSheet(req.file.buffer, req.file.originalname));
  const sum = entries.reduce((s, e) => s + e.amount, 0);
  if (req.query.preview === '1') return res.json({ preview: true, kind, rows: entries.length, total: sum, entries: entries.slice(0, 50), errors });
  if (!entries.length) throw new HttpError(400, 'No valid rows found in the sheet.', errors);
  if (errors.length && req.body.skipErrors !== 'true') {
    throw new HttpError(400, `${errors.length} row(s) have problems. Fix them, or upload again with “skip rows with problems”.`, errors);
  }
  const imp = await prisma.$transaction(async (tx) => {
    const created = await tx.ledgerImport.create({ data: { kind, fileName: req.file.originalname, rows: entries.length, uploadedById: req.user.id } });
    await tx.ledgerEntry.createMany({ data: entries.map((e) => ({ ...e, kind, date: toDate(e.date), importId: created.id })) });
    return created;
  });
  await logActivity(req, { module: 'Accounts', action: 'Uploaded Excel', detail: `${req.file.originalname} — ${entries.length} ${kind === 'income' ? 'income' : 'expenditure'} entries, ₹${sum.toLocaleString('en-IN')}` });
  res.status(201).json({ id: imp.id, kind, rows: entries.length, total: sum, skipped: errors });
});

router.get('/imports', view, async (_req, res) => {
  const rows = await prisma.ledgerImport.findMany({ orderBy: { createdAt: 'desc' }, take: 100, include: { uploadedBy: { select: { name: true } } } });
  res.json(rows.map((i) => ({ id: i.id, kind: i.kind, fileName: i.fileName, rows: i.rows, uploadedBy: i.uploadedBy?.name, at: istDateTime(i.createdAt) })));
});

/** Undo an upload: deletes every entry it added. */
router.delete('/imports/:id', manage, async (req, res) => {
  const imp = await prisma.ledgerImport.findUnique({ where: { id: req.params.id } });
  if (!imp) throw notFound('Upload');
  await prisma.ledgerImport.delete({ where: { id: imp.id } });
  await logActivity(req, { module: 'Accounts', action: 'Deleted upload', detail: `${imp.fileName} — ${imp.rows} entries removed` });
  res.json({ ok: true });
});

const entrySchema = z.object({
  date: zDate, kind: zKind, head: zText(80), particulars: zOptText(300), amount: zRupees.refine((n) => n > 0, 'Amount must be above 0'),
  mode: zOptText(40), voucher: zOptText(40),
  cashAmount: z.union([z.literal('').transform(() => null), z.null(), zRupees]).optional(), // blank: not given (0 is an answer)
});

router.post('/', manage, async (req, res) => {
  const b = parse(entrySchema, req.body);
  const e = await prisma.ledgerEntry.create({ data: { ...b, date: toDate(b.date), cashAmount: cashPart(b) } });
  await logActivity(req, { module: 'Accounts', action: 'Added entry', detail: `${b.kind === 'income' ? 'Income' : 'Expense'}: ${b.head} ₹${b.amount.toLocaleString('en-IN')}` });
  res.status(201).json(entryOut(e));
});

router.patch('/:id', manage, async (req, res) => {
  const b = parse(entrySchema.partial(), req.body);
  const old = await prisma.ledgerEntry.findUnique({ where: { id: req.params.id } });
  if (!old) throw notFound('Entry');
  const e = await prisma.ledgerEntry.update({ where: { id: old.id }, data: { ...b, date: b.date ? toDate(b.date) : undefined, cashAmount: cashPart({ ...old, ...b }) } });
  await logActivity(req, { module: 'Accounts', action: 'Edited entry', detail: `${e.head} ₹${e.amount.toLocaleString('en-IN')} (${ymd(e.date)})` });
  res.json(entryOut(e));
});

/**
 * One entry with everything behind it: the member's payment it came from (with its other entries),
 * the online donation, or the Excel upload, and who added or changed it.
 */
router.get('/:id', view, async (req, res) => {
  const e = await prisma.ledgerEntry.findUnique({
    where: { id: req.params.id },
    include: {
      import: { include: { uploadedBy: { select: { name: true } } } },
      payment: {
        include: {
          user: { select: { id: true, name: true, enrolmentNo: true, enrolmentYear: true, barMemberNo: true, mobile: true, email: true } },
          plan: { select: { name: true } },
          recordedBy: { select: { name: true } },
          ledgerEntries: { orderBy: { head: 'asc' } },
        },
      },
    },
  });
  if (!e) throw notFound('Entry');
  const order = await prisma.onlineOrder.findFirst({ where: { ledgerEntryId: e.id }, include: { decidedBy: { select: { name: true } } } });
  const p = e.payment;
  const money = `₹${e.amount.toLocaleString('en-IN')}`;
  const history = await prisma.activityLog.findMany({
    where: { module: 'Accounts', detail: { contains: `${e.head} ${money}` }, action: { in: ['Added entry', 'Edited entry'] } },
    orderBy: { at: 'desc' }, take: 10,
  });
  res.json({
    ...entryOut(e),
    createdAt: istDateTime(e.createdAt),
    source: p ? 'payment' : order ? 'order' : e.import ? 'import' : 'manual',
    upload: e.import && { id: e.import.id, fileName: e.import.fileName, rows: e.import.rows, by: e.import.uploadedBy?.name ?? null, at: istDateTime(e.import.createdAt) },
    payment: p && {
      id: p.id, receiptNo: p.receiptNo, amount: p.amount, fund: p.fund, plan: p.plan?.name ?? null, period: p.periodLabel,
      periodStart: ymd(p.periodStart), periodEnd: ymd(p.periodEnd), method: METHOD_LABEL[p.method] ?? null, reference: p.reference, note: p.note,
      paidAt: p.paidAt ? istDateTime(p.paidAt) : null, recordedBy: p.recordedBy?.name ?? null, hasSlip: Boolean(p.slipPath),
      what: p.forRegistration ? 'New member’s joining payment' : p.forRenewal ? 'Membership renewal' : 'Subscription payment',
      member: { id: p.user.id, name: advName(p.user.name), barMemberId: barMemberId(p.user.barMemberNo), enrolment: enrolmentWithYear(p.user.enrolmentNo, p.user.enrolmentYear), mobile: p.user.mobile, email: p.user.email },
      entries: p.ledgerEntries.map(entryOut),
    },
    order: order && {
      id: order.id, refNo: order.refNo, kind: ORDER_KIND[order.kind], status: ORDER_STATUS[order.status], name: order.name, mobile: order.mobile, email: order.email,
      purpose: order.purpose, amount: order.amount, method: METHOD_LABEL[order.method], reference: order.reference,
      sentAt: istDateTime(order.createdAt), verifiedBy: order.decidedBy?.name ?? null, verifiedAt: order.decidedAt ? istDateTime(order.decidedAt) : null,
    },
    history: history.map((h) => ({ at: istDateTime(h.at), by: h.userName, action: h.action, detail: h.detail })),
  });
});

router.delete('/:id', manage, async (req, res) => {
  const e = await prisma.ledgerEntry.delete({ where: { id: req.params.id } });
  await logActivity(req, { module: 'Accounts', action: 'Deleted entry', detail: `${e.head} ₹${e.amount.toLocaleString('en-IN')} (${ymd(e.date)})` });
  res.json({ ok: true });
});

export default router;
