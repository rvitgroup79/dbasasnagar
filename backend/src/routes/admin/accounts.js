// Admin → Income & Expenses. Treasurer uploads Income and Expenditure Excel
// sheets; Secretary/President can view with filters and export.
import { Router } from 'express';
import { z } from 'zod';
import { HttpError, ilike, notFound, paging, parse, zDate, zOptText, zRupees, zText } from '../../lib/http.js';
import { financialYear, istDateTime, toDate, today, ymd } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { requirePermission } from '../../middleware/auth.js';
import { upload } from '../../middleware/upload.js';
import { logActivity } from '../../services/activity.js';
import { ledgerExport, ledgerTable, ledgerTemplate, parseLedgerRows, readSheet } from '../../services/excel.js';

const router = Router();
const view = requirePermission('accounts.view');
const manage = requirePermission('accounts.manage');
const zKind = z.enum(['income', 'expense']);

export const DEFAULT_HEADS = {
  income: ['Member subscriptions', 'New admission fee', 'Canteen licence fee', 'Photocopy stall licence', 'Welfare fund contribution', 'e-Tickets', 'Donations'],
  expense: ['Staff salaries', 'Electricity & water', 'Library & journals', 'Repairs & maintenance', 'Events & meetings', 'Stationery & printing', 'Website, hosting & WhatsApp API'],
};

const entryOut = (e) => ({
  id: e.id, date: ymd(e.date), kind: e.kind, head: e.head, particulars: e.particulars, amount: e.amount,
  mode: e.mode, voucher: e.voucher, importId: e.importId,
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

async function totals(where) {
  const sums = await prisma.ledgerEntry.groupBy({ by: ['kind'], where, _sum: { amount: true } });
  const income = sums.find((s) => s.kind === 'income')?._sum.amount ?? 0;
  const expense = sums.find((s) => s.kind === 'expense')?._sum.amount ?? 0;
  return { income, expense, balance: income - expense };
}

router.get('/', view, async (req, res) => {
  const where = filters(req.query);
  const { skip, take, wrap } = paging(req.query, { defaultSize: 50, maxSize: 500 });
  const [rows, total, sums] = await Promise.all([
    prisma.ledgerEntry.findMany({ where, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], skip, take }),
    prisma.ledgerEntry.count({ where }),
    totals(where),
  ]);
  res.json({ ...wrap(rows.map(entryOut), total), totals: sums });
});

/** Month-by-month and head-wise totals for a financial year (default: current). */
router.get('/summary', view, async (req, res) => {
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
});

router.get('/heads', view, async (_req, res) => {
  const [used, modes] = await Promise.all([
    prisma.ledgerEntry.groupBy({ by: ['kind', 'head'] }),
    prisma.ledgerEntry.groupBy({ by: ['mode'], where: { mode: { not: null } }, orderBy: { mode: 'asc' } }),
  ]);
  const out = { income: new Set(DEFAULT_HEADS.income), expense: new Set(DEFAULT_HEADS.expense) };
  used.forEach((u) => out[u.kind].add(u.head));
  res.json({ income: [...out.income].sort(), expense: [...out.expense].sort(), modes: modes.map((m) => m.mode) });
});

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
});

router.post('/', manage, async (req, res) => {
  const b = parse(entrySchema, req.body);
  const e = await prisma.ledgerEntry.create({ data: { ...b, date: toDate(b.date) } });
  await logActivity(req, { module: 'Accounts', action: 'Added entry', detail: `${b.kind === 'income' ? 'Income' : 'Expense'}: ${b.head} ₹${b.amount.toLocaleString('en-IN')}` });
  res.status(201).json(entryOut(e));
});

router.patch('/:id', manage, async (req, res) => {
  const b = parse(entrySchema.partial(), req.body);
  const e = await prisma.ledgerEntry.update({ where: { id: req.params.id }, data: { ...b, date: b.date ? toDate(b.date) : undefined } });
  await logActivity(req, { module: 'Accounts', action: 'Edited entry', detail: `${e.head} ₹${e.amount.toLocaleString('en-IN')} (${ymd(e.date)})` });
  res.json(entryOut(e));
});

router.delete('/:id', manage, async (req, res) => {
  const e = await prisma.ledgerEntry.delete({ where: { id: req.params.id } });
  await logActivity(req, { module: 'Accounts', action: 'Deleted entry', detail: `${e.head} ₹${e.amount.toLocaleString('en-IN')} (${ymd(e.date)})` });
  res.json({ ok: true });
});

export default router;
