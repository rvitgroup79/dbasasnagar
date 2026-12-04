// Admin → e-Tickets: ticket types, daily sales entry, totals sold.
// (Ticket types and prices are samples until confirmed by the Treasurer.)
import { Router } from 'express';
import { z } from 'zod';
import { HttpError, notFound, parse, zDate, zInt, zOptDate, zRupees, zText } from '../../lib/http.js';
import { addDays, istDateTime, monthStart, toDate, today, ymd } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { requirePermission } from '../../middleware/auth.js';
import { logActivity } from '../../services/activity.js';

const router = Router();
const typeOut = (t) => ({ id: t.id, name: t.name, short: t.short, price: t.price, active: t.active });

router.get('/types', requirePermission('etickets.view'), async (_req, res) => {
  res.json((await prisma.ticketType.findMany({ orderBy: { price: 'asc' } })).map(typeOut));
});

// A type's code is a key of the daily rows ({ date, vak: 120, …, amount }), so it cannot be one of these.
const RESERVED_IDS = ['date', 'amount'];
const sameText = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A code for a new ticket type from its short name: "Welfare stamp" → "welfare-stamp" (unique, 2–20 characters). */
function newTypeId(text, existing) {
  const taken = new Set([...existing.map((t) => t.id), ...RESERVED_IDS]);
  let base = text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (base.length > 20) { // cut at the end of a word: "zz-test-welfare", not "zz-test-welfare-stam"
    const cut = base.slice(0, 21).lastIndexOf('-');
    base = cut >= 2 ? base.slice(0, cut) : base.slice(0, 20);
  }
  if (base.length < 2) base = 'ticket'; // e.g. a name in Punjabi or Hindi only
  for (let n = 1; ; n += 1) {
    const id = n === 1 ? base : `${base.slice(0, 19 - String(n).length).replace(/-+$/, '')}-${n}`;
    if (!taken.has(id)) return id;
  }
}

/** Add a ticket type: { name, short?, price } (Admin → E-Tickets → Prices → Add ticket type). */
router.post('/types', requirePermission('etickets.manage'), async (req, res) => {
  const b = parse(z.object({
    id: z.string().regex(/^[a-z0-9-]{2,20}$/, 'Short code: lowercase letters/numbers').refine((v) => !RESERVED_IDS.includes(v), 'This code is reserved.').optional(),
    name: z.string({ error: 'Enter the ticket name.' }).trim().min(1, 'Enter the ticket name.').max(80, 'Use at most 80 characters.'),
    short: z.string().trim().max(30, 'Use at most 30 characters.').optional(),
    price: z.coerce.number({ error: 'Enter the price in rupees, e.g. 25.' }).int('Enter the price in whole rupees, e.g. 25.')
      .min(1, 'Enter a price of at least ₹1.').max(100_000, 'Use at most ₹1,00,000.'),
  }), req.body);
  // The short name is the column heading in the sales tables; blank = the ticket name.
  const short = b.short || b.name;
  if (short.length > 30) throw new HttpError(400, 'Please correct the details below.', [{ field: 'short', message: 'The ticket name is long: enter a short name of up to 30 characters for the sales tables.' }]);
  const existing = await prisma.ticketType.findMany();
  const clash = [];
  if (existing.some((t) => sameText(t.name, b.name))) clash.push({ field: 'name', message: 'There is already a ticket type with this name.' });
  if (existing.some((t) => sameText(t.short, short))) clash.push({ field: 'short', message: 'Another ticket type already uses this short name.' });
  if (clash.length) throw new HttpError(409, 'This ticket type is already set up.', clash);
  const t = await prisma.ticketType.create({ data: { id: b.id ?? newTypeId(short, existing), name: b.name, short, price: b.price } });
  await logActivity(req, { module: 'e-Tickets', action: 'Added ticket type', detail: `${t.name} ₹${t.price}` });
  res.status(201).json(typeOut(t));
});

router.patch('/types/:id', requirePermission('etickets.manage'), async (req, res) => {
  const b = parse(z.object({ name: zText(80), short: zText(30), price: zRupees, active: z.boolean() }).partial(), req.body);
  const t = await prisma.ticketType.update({ where: { id: req.params.id }, data: b });
  await logActivity(req, { module: 'e-Tickets', action: 'Changed ticket type', detail: `${t.name} ₹${t.price}${t.active ? '' : ' (inactive)'}` });
  res.json(typeOut(t));
});

/**
 * Totals: today, this month, all time, by type, and one row per day
 * ({ date, vak: 120, wel: 40, … , amount }) for the last ?days= days (default 30).
 */
router.get('/summary', requirePermission('etickets.view'), async (req, res) => {
  const t = today();
  const days = Math.min(Number(req.query.days) || 30, 366);
  const since = toDate(addDays(t, -(days - 1)));
  const agg = (where) => prisma.ticketSale.aggregate({ where, _sum: { quantity: true, amount: true } });
  const [types, todayAgg, monthAgg, allAgg, byType, recent] = await Promise.all([
    prisma.ticketType.findMany({ orderBy: { price: 'asc' } }),
    agg({ date: toDate(t) }),
    agg({ date: { gte: toDate(monthStart(t)) } }),
    agg({}),
    prisma.ticketSale.groupBy({ by: ['typeId'], where: { date: { gte: toDate(monthStart(t)) } }, _sum: { quantity: true, amount: true } }),
    prisma.ticketSale.groupBy({ by: ['date', 'typeId'], where: { date: { gte: since } }, _sum: { quantity: true, amount: true }, orderBy: { date: 'desc' } }),
  ]);
  const daily = new Map();
  for (const r of recent) {
    const key = ymd(r.date);
    if (!daily.has(key)) daily.set(key, { date: key, amount: 0 });
    const row = daily.get(key);
    row[r.typeId] = (row[r.typeId] ?? 0) + r._sum.quantity;
    row.amount += r._sum.amount;
  }
  const pick = (a) => ({ tickets: a._sum.quantity ?? 0, amount: a._sum.amount ?? 0 });
  res.json({
    types: types.map(typeOut),
    today: pick(todayAgg),
    thisMonth: pick(monthAgg),
    allTime: pick(allAgg),
    thisMonthByType: byType.map((b) => ({ type: b.typeId, tickets: b._sum.quantity ?? 0, amount: b._sum.amount ?? 0 })),
    daily: [...daily.values()],
  });
});

/** Daily sales as Excel. ?from= &to= (default: everything) */
router.get('/export', requirePermission('etickets.view'), async (req, res) => {
  const where = {};
  if (req.query.from || req.query.to) where.date = { ...(req.query.from && { gte: toDate(parse(zDate, req.query.from)) }), ...(req.query.to && { lte: toDate(parse(zDate, req.query.to)) }) };
  const [types, rows] = await Promise.all([
    prisma.ticketType.findMany({ orderBy: { price: 'asc' } }),
    prisma.ticketSale.groupBy({ by: ['date', 'typeId'], where, _sum: { quantity: true, amount: true }, orderBy: { date: 'desc' } }),
  ]);
  const daily = new Map();
  for (const r of rows) {
    const key = ymd(r.date);
    if (!daily.has(key)) daily.set(key, { date: key, tickets: 0, amount: 0 });
    const d = daily.get(key);
    d[r.typeId] = (d[r.typeId] ?? 0) + r._sum.quantity;
    d.tickets += r._sum.quantity;
    d.amount += r._sum.amount;
  }
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('e-Tickets');
  ws.columns = [{ header: 'Date', key: 'date', width: 12 }, ...types.map((t) => ({ header: `${t.short} (₹${t.price})`, key: t.id, width: 16 })), { header: 'Total tickets', key: 'tickets', width: 13 }, { header: 'Amount', key: 'amount', width: 12, style: { numFmt: '#,##0' } }];
  ws.getRow(1).font = { bold: true };
  daily.forEach((d) => ws.addRow(d));
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="dba-etickets-${today()}.xlsx"`);
  res.send(Buffer.from(await wb.xlsx.writeBuffer()));
});

/** Individual sale entries. ?from= &to= */
router.get('/sales', requirePermission('etickets.view'), async (req, res) => {
  const where = {};
  if (req.query.from || req.query.to) where.date = { ...(req.query.from && { gte: toDate(req.query.from) }), ...(req.query.to && { lte: toDate(req.query.to) }) };
  const rows = await prisma.ticketSale.findMany({ where, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], take: 500, include: { type: true, recordedBy: { select: { name: true } } } });
  res.json(rows.map((s) => ({ id: s.id, date: ymd(s.date), type: s.typeId, typeName: s.type.short, quantity: s.quantity, amount: s.amount, by: s.recordedBy?.name, at: istDateTime(s.createdAt) })));
});

/** Record sales for a day: { date?, items: [{ type: 'vak', quantity: 146 }, …] } */
router.post('/sales', requirePermission('etickets.record'), async (req, res) => {
  const b = parse(z.object({
    date: zOptDate,
    items: z.array(z.object({ type: zText(20), quantity: zInt.min(1).max(100000) })).min(1),
  }), req.body);
  const date = b.date ?? today();
  if (date > today()) throw new HttpError(400, 'Sales cannot be entered for a future date.');
  const types = await prisma.ticketType.findMany({ where: { id: { in: b.items.map((i) => i.type) } } });
  const rows = b.items.map((i) => {
    const t = types.find((x) => x.id === i.type);
    if (!t) throw notFound(`Ticket type "${i.type}"`);
    return { date: toDate(date), typeId: t.id, quantity: i.quantity, amount: i.quantity * t.price, recordedById: req.user.id };
  });
  await prisma.ticketSale.createMany({ data: rows });
  const detail = rows.map((r) => `${r.quantity} ${types.find((t) => t.id === r.typeId).short.toLowerCase()}`).join(', ');
  await logActivity(req, { module: 'e-Tickets', action: 'Recorded sale', detail: `${date}: ${detail}` });
  res.status(201).json({ ok: true, date, tickets: rows.reduce((s, r) => s + r.quantity, 0), amount: rows.reduce((s, r) => s + r.amount, 0) });
});

router.delete('/sales/:id', requirePermission('etickets.manage'), async (req, res) => {
  const s = await prisma.ticketSale.delete({ where: { id: req.params.id }, include: { type: true } });
  await logActivity(req, { module: 'e-Tickets', action: 'Deleted sale entry', detail: `${ymd(s.date)}: ${s.quantity} ${s.type.short}` });
  res.json({ ok: true });
});

export default router;
