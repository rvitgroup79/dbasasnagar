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

router.post('/types', requirePermission('etickets.manage'), async (req, res) => {
  const b = parse(z.object({ id: z.string().regex(/^[a-z0-9-]{2,20}$/, 'Short code: lowercase letters/numbers'), name: zText(80), short: zText(30), price: zRupees }), req.body);
  const t = await prisma.ticketType.create({ data: b });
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
