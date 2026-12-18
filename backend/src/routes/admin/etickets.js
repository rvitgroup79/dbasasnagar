// Admin → e-Tickets: ticket types, stock, daily sales entry, totals sold.
// Only the President creates tickets: the types and prices, the stock, and how much of it each Treasurer is given.
// Sales are taken from the tickets of one Treasurer: a Treasurer's own, or the one chosen by the President or office staff.
// (Ticket types and prices are samples until confirmed by the Treasurer.)
import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { HttpError, notFound, parse, zDate, zInt, zOptDate, zOptText, zRupees, zText } from '../../lib/http.js';
import { addDays, istDateTime, monthStart, toDate, today, ymd } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { can } from '../../config/permissions.js';
import { requirePermission } from '../../middleware/auth.js';
import { logActivity } from '../../services/activity.js';

const router = Router();
const typeOut = (t) => ({ id: t.id, name: t.name, short: t.short, price: t.price, active: t.active });

router.get('/types', requirePermission('etickets.view'), async (_req, res) => {
  res.json((await prisma.ticketType.findMany({ orderBy: { price: 'asc' } })).map(typeOut));
});

// A type's code is a key of the daily rows ({ date, vak: 120, …, amount }) and of the forms, so it cannot be one of these.
const RESERVED_IDS = ['date', 'amount', 'note'];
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

/** Add a ticket type: { name, short?, price } (Admin → E-Tickets → Ticket types → Add ticket type). */
router.post('/types', requirePermission('etickets.create'), async (req, res) => {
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

router.patch('/types/:id', requirePermission('etickets.create'), async (req, res) => {
  const b = parse(z.object({ name: zText(80), short: zText(30), price: zRupees, active: z.boolean() }).partial(), req.body);
  const t = await prisma.ticketType.update({ where: { id: req.params.id }, data: b });
  await logActivity(req, { module: 'e-Tickets', action: 'Changed ticket type', detail: `${t.name} ₹${t.price}${t.active ? '' : ' (inactive)'}` });
  res.json(typeOut(t));
});

// ── Stock ────────────────────────────────────────────────────
// Each Treasurer has their own: the tickets given to their account. Nothing is stored as "left": it is always counted
// from the entries, so deleting a wrong one corrects it.

/**
 * The stock now: { byType, held, holders }.
 *   byType   Map of type id → { total, given, sold, withPresident, withTreasurers }; given: less what was taken back
 *   held(treasurerId, typeId) → { given, sold, left } of one Treasurer
 *   holders  the ids of everyone who was ever given tickets
 */
async function readStock(db = prisma) {
  const moves = await db.ticketStock.groupBy({ by: ['typeId', 'kind', 'treasurerId'], _sum: { quantity: true } });
  const sales = await db.ticketSale.groupBy({ by: ['typeId', 'treasurerId'], where: { treasurerId: { not: null } }, _sum: { quantity: true } });
  const types = await db.ticketType.findMany({ select: { id: true } });
  const sum = (rows, where) => rows.filter((r) => Object.entries(where).every(([k, v]) => r[k] === v)).reduce((n, r) => n + r._sum.quantity, 0);
  const givenTo = (where) => sum(moves, { ...where, kind: 'GIVEN' }) - sum(moves, { ...where, kind: 'RETURNED' });
  return {
    byType: new Map(types.map(({ id: typeId }) => {
      const [total, given, sold] = [sum(moves, { typeId, kind: 'ADDED' }), givenTo({ typeId }), sum(sales, { typeId })];
      return [typeId, { total, given, sold, withPresident: total - given, withTreasurers: given - sold }];
    })),
    held: (treasurerId, typeId) => {
      const [given, sold] = [givenTo({ typeId, treasurerId }), sum(sales, { typeId, treasurerId })];
      return { given, sold, left: given - sold };
    },
    holders: [...new Set(moves.map((m) => m.treasurerId).filter(Boolean))],
  };
}

/** change(tx, stock) with these ticket types locked: two people at once can't give, sell or take back the same tickets. */
export const withStock = (typeIds, change) => prisma.$transaction(async (tx) => {
  await tx.$queryRaw`SELECT "id" FROM "TicketType" WHERE "id" IN (${Prisma.join(typeIds)}) ORDER BY "id" FOR UPDATE`;
  return change(tx, await readStock(tx));
});

export const isTreasurer = (u) => u.role === 'TREASURER' && u.status === 'APPROVED';
/** A Treasurer works with their own tickets only: their id. Null for the other roles, who see everyone's. */
const ownStock = (req) => (req.user.role === 'TREASURER' ? req.user.id : null);

/** The Treasurers with their tickets: those in office, and former ones (current: false) while they have some left. `only`: just this one. */
async function treasurersOut(stock, types, only) {
  const people = await prisma.user.findMany({
    where: only ? { id: only } : { OR: [{ role: 'TREASURER', status: 'APPROVED' }, { id: { in: stock.holders } }] },
    select: { id: true, name: true, username: true, enrolmentNo: true, role: true, status: true },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
  return people
    .map((u) => ({ id: u.id, name: u.name, login: u.username ?? u.enrolmentNo, current: isTreasurer(u), stock: types.map((t) => ({ type: t.id, ...stock.held(u.id, t.id) })) }))
    .filter((u) => only || u.current || u.stock.some((x) => x.left > 0));
}

async function findTreasurer(id) {
  if (!id) throw new HttpError(400, 'Choose the Treasurer.', [{ field: 'treasurerId', message: 'Choose the Treasurer.' }]);
  const u = await prisma.user.findUnique({ where: { id }, select: { id: true, name: true, role: true, status: true } });
  if (!u) throw notFound('Treasurer');
  return u;
}

const zItems = z.array(z.object({ type: zText(20), quantity: zInt.min(1).max(1_000_000) })).min(1).max(100);

/** [{ type, quantity }] → [{ type: the TicketType, quantity }], one per type. */
async function readItems(items) {
  const types = await prisma.ticketType.findMany({ where: { id: { in: items.map((i) => i.type) } } });
  const unknown = items.find((i) => !types.some((t) => t.id === i.type));
  if (unknown) throw notFound(`Ticket type "${unknown.type}"`);
  return types.map((type) => ({ type, quantity: items.filter((i) => i.type === type.id).reduce((s, i) => s + i.quantity, 0) }));
}

/** Refuse more tickets than there are. leftOf(type id) → how many `who` has. */
export function checkLeft(items, leftOf, who) {
  const short = items.filter((i) => i.quantity > leftOf(i.type.id));
  if (!short.length) return;
  throw new HttpError(
    409,
    `Not enough tickets: ${who} has ${short.map((i) => `${leftOf(i.type.id) || 'no'} ${i.type.short}`).join(', ')} left.`,
    short.map((i) => ({ field: i.type.id, message: leftOf(i.type.id) ? `Only ${leftOf(i.type.id)} left.` : 'None left.' })),
  );
}

export const listItems = (items) => items.map((i) => `${i.quantity} ${i.type.short}`).join(', ');

/** The stock entries, newest first. A Treasurer sees those of their own tickets. */
router.get('/stock', requirePermission('etickets.view'), async (req, res) => {
  const own = ownStock(req);
  const rows = await prisma.ticketStock.findMany({
    where: own ? { treasurerId: own } : {}, orderBy: { createdAt: 'desc' }, take: 200, include: { type: true, treasurer: { select: { name: true } }, recordedBy: { select: { name: true } } },
  });
  res.json(rows.map((s) => ({
    id: s.id, date: ymd(s.date), kind: s.kind, type: s.typeId, typeName: s.type.short, quantity: s.quantity, treasurer: s.treasurer?.name ?? null, note: s.note, by: s.recordedBy?.name ?? null, at: istDateTime(s.createdAt),
  })));
});

const STOCK_ACTION = { ADDED: 'Added tickets to the stock', GIVEN: 'Gave tickets to a Treasurer', RETURNED: 'Took tickets back from a Treasurer' };
const stockDetail = (kind, name) => ({ ADDED: 'added', GIVEN: `given to ${name}`, RETURNED: `taken back from ${name}` })[kind];

/**
 * Move tickets: { kind, treasurerId?, date?, note?, items: [{ type: 'vak', quantity: 1000 }, …] }.
 * ADDED: new tickets, to the President's stock. GIVEN: from there to a Treasurer. RETURNED: what a Treasurer has left, back to it.
 */
router.post('/stock', requirePermission('etickets.create'), async (req, res) => {
  const b = parse(z.object({ kind: z.enum(['ADDED', 'GIVEN', 'RETURNED']), treasurerId: zOptText(40), date: zOptDate, note: zOptText(120), items: zItems }), req.body);
  const date = b.date ?? today();
  if (date > today()) throw new HttpError(400, 'The date can’t be in the future.', [{ field: 'date', message: 'Can’t be in the future.' }]);
  const treasurer = b.kind === 'ADDED' ? null : await findTreasurer(b.treasurerId);
  if (b.kind === 'GIVEN' && !isTreasurer(treasurer)) throw new HttpError(400, `${treasurer.name} is not a Treasurer.`, [{ field: 'treasurerId', message: 'Choose a Treasurer.' }]);
  const items = await readItems(b.items);
  await withStock(items.map((i) => i.type.id), async (tx, stock) => {
    if (b.kind === 'GIVEN') checkLeft(items, (type) => stock.byType.get(type).withPresident, 'the President');
    if (b.kind === 'RETURNED') checkLeft(items, (type) => stock.held(treasurer.id, type).left, treasurer.name);
    await tx.ticketStock.createMany({ data: items.map((i) => ({ date: toDate(date), typeId: i.type.id, kind: b.kind, quantity: i.quantity, treasurerId: treasurer?.id ?? null, note: b.note, recordedById: req.user.id })) });
  });
  await logActivity(req, { module: 'e-Tickets', action: STOCK_ACTION[b.kind], detail: `${date}: ${listItems(items)} ${stockDetail(b.kind, treasurer?.name)}${b.note ? ` (${b.note})` : ''}` });
  res.status(201).json({ ok: true, date, tickets: items.reduce((s, i) => s + i.quantity, 0), treasurer: treasurer?.name ?? null });
});

/** Delete a wrong stock entry, as long as its tickets have not moved on (given, sold or taken back). */
router.delete('/stock/:id', requirePermission('etickets.create'), async (req, res) => {
  const s = await prisma.ticketStock.findUnique({ where: { id: req.params.id }, include: { type: true, treasurer: { select: { name: true } } } });
  if (!s) throw notFound('Stock entry');
  await withStock([s.typeId], async (tx, stock) => {
    // Without the entry, its tickets are gone from where it had put them: they must still be there.
    const given = s.kind === 'GIVEN';
    const left = given ? stock.held(s.treasurerId, s.typeId).left : stock.byType.get(s.typeId).withPresident;
    if (s.quantity > left) throw new HttpError(409, `This entry can’t be deleted: only ${left} of these ${s.type.short} are still with ${given ? s.treasurer.name : 'the President'}. The others were ${given ? 'sold or taken back' : 'given to a Treasurer'}.`);
    await tx.ticketStock.delete({ where: { id: s.id } });
  });
  await logActivity(req, { module: 'e-Tickets', action: 'Deleted stock entry', detail: `${ymd(s.date)}: ${s.quantity} ${s.type.short} ${stockDetail(s.kind, s.treasurer?.name)}` });
  res.json({ ok: true });
});

/**
 * Totals: today, this month, all time, by type, the stock, the tickets of each Treasurer, and one row per day
 * ({ date, vak: 120, wel: 40, … , amount }) for the last ?days= days (default 30).
 * A Treasurer gets only their own tickets: own = true, stock = null, and themselves in treasurers.
 */
router.get('/summary', requirePermission('etickets.view'), async (req, res) => {
  const t = today();
  const days = Math.min(Number(req.query.days) || 30, 366);
  const since = toDate(addDays(t, -(days - 1)));
  const agg = (where) => prisma.ticketSale.aggregate({ where, _sum: { quantity: true, amount: true } });
  const [types, todayAgg, monthAgg, allAgg, byType, recent, stock, before] = await Promise.all([
    prisma.ticketType.findMany({ orderBy: { price: 'asc' } }),
    agg({ date: toDate(t) }),
    agg({ date: { gte: toDate(monthStart(t)) } }),
    agg({}),
    prisma.ticketSale.groupBy({ by: ['typeId'], where: { date: { gte: toDate(monthStart(t)) } }, _sum: { quantity: true, amount: true } }),
    prisma.ticketSale.groupBy({ by: ['date', 'typeId'], where: { date: { gte: since } }, _sum: { quantity: true, amount: true }, orderBy: { date: 'desc' } }),
    readStock(),
    agg({ treasurerId: null }),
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
    own: Boolean(ownStock(req)),
    stock: ownStock(req) ? null : types.map((x) => ({ type: x.id, ...stock.byType.get(x.id) })),
    treasurers: await treasurersOut(stock, types, ownStock(req)),
    soldBeforeStock: pick(before).tickets, // not taken from the stock
  });
});

/** Daily sales as Excel, with the stock as it is now on more sheets: all of it (not for a Treasurer), and by Treasurer. ?from= &to= (the sales; default: everything) */
router.get('/export', requirePermission('etickets.view'), async (req, res) => {
  const where = {};
  if (req.query.from || req.query.to) where.date = { ...(req.query.from && { gte: toDate(parse(zDate, req.query.from)) }), ...(req.query.to && { lte: toDate(parse(zDate, req.query.to)) }) };
  const [types, rows, stock] = await Promise.all([
    prisma.ticketType.findMany({ orderBy: { price: 'asc' } }),
    prisma.ticketSale.groupBy({ by: ['date', 'typeId'], where, _sum: { quantity: true, amount: true }, orderBy: { date: 'desc' } }),
    readStock(),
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
  const addSheet = (name, columns, lines) => {
    const sheet = wb.addWorksheet(name);
    sheet.columns = columns.map(([header, key, width]) => ({ header, key, width }));
    sheet.getRow(1).font = { bold: true };
    lines.forEach((l) => sheet.addRow(l));
  };
  if (!ownStock(req)) {
    addSheet('Stock', [['Ticket', 'name', 34], ['Price', 'price', 9], ['Total', 'total', 10], ['Given to Treasurers', 'given', 19], ['Sold', 'sold', 10], ['Left with President', 'withPresident', 19], ['Left with Treasurers', 'withTreasurers', 20]],
      types.map((t) => ({ name: t.name, price: t.price, ...stock.byType.get(t.id) })));
  }
  const treasurers = await treasurersOut(stock, types, ownStock(req));
  addSheet('Stock by Treasurer', [['Treasurer', 'treasurer', 28], ['Ticket', 'name', 34], ['Price', 'price', 9], ['Given', 'given', 10], ['Sold', 'sold', 10], ['Left', 'left', 10]],
    treasurers.flatMap((p) => types.map((t, i) => ({ treasurer: p.name, name: t.name, price: t.price, ...p.stock[i] }))));
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="dba-etickets-${today()}.xlsx"`);
  res.send(Buffer.from(await wb.xlsx.writeBuffer()));
});

/** With etickets.manage. A Treasurer: only sales from their own tickets, or from before the stock was kept. */
const mayDeleteSale = (req, s) => can(req.user.role, 'etickets.manage') && (!ownStock(req) || !s.treasurerId || s.treasurerId === ownStock(req));

/** Individual sale entries. ?from= &to= */
router.get('/sales', requirePermission('etickets.view'), async (req, res) => {
  const where = {};
  if (req.query.from || req.query.to) where.date = { ...(req.query.from && { gte: toDate(req.query.from) }), ...(req.query.to && { lte: toDate(req.query.to) }) };
  const rows = await prisma.ticketSale.findMany({ where, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], take: 500, include: { type: true, treasurer: { select: { name: true } }, recordedBy: { select: { name: true } } } });
  res.json(rows.map((s) => ({
    id: s.id, date: ymd(s.date), type: s.typeId, typeName: s.type.short, quantity: s.quantity, amount: s.amount, treasurer: s.treasurer?.name ?? null, by: s.recordedBy?.name, at: istDateTime(s.createdAt), canDelete: mayDeleteSale(req, s),
  })));
});

/**
 * Record sales for a day: { treasurerId?, date?, items: [{ type: 'vak', quantity: 146 }, …] }. They are taken from the
 * tickets of that Treasurer. A Treasurer sells their own, so needs no treasurerId.
 */
router.post('/sales', requirePermission('etickets.record'), async (req, res) => {
  const b = parse(z.object({ treasurerId: zOptText(40), date: zOptDate, items: zItems }), req.body);
  const date = b.date ?? today();
  if (date > today()) throw new HttpError(400, 'Sales cannot be entered for a future date.');
  const own = ownStock(req);
  if (own && b.treasurerId && b.treasurerId !== own) throw new HttpError(403, 'You can record sales only from your own tickets.');
  const treasurer = own ? req.user : await findTreasurer(b.treasurerId);
  const items = await readItems(b.items);
  const rows = items.map(({ type, quantity }) => ({ date: toDate(date), typeId: type.id, quantity, amount: quantity * type.price, treasurerId: treasurer.id, recordedById: req.user.id }));
  await withStock(items.map((i) => i.type.id), async (tx, stock) => {
    checkLeft(items, (type) => stock.held(treasurer.id, type).left, treasurer.name);
    await tx.ticketSale.createMany({ data: rows });
  });
  await logActivity(req, { module: 'e-Tickets', action: 'Recorded sale', detail: `${date}: ${listItems(items)}${own ? '' : `, from the tickets of ${treasurer.name}`}` });
  res.status(201).json({ ok: true, date, tickets: rows.reduce((s, r) => s + r.quantity, 0), amount: rows.reduce((s, r) => s + r.amount, 0) });
});

/** Delete a wrong sales entry: its tickets are back with the Treasurer they were taken from. */
router.delete('/sales/:id', requirePermission('etickets.manage'), async (req, res) => {
  const s = await prisma.ticketSale.findUnique({ where: { id: req.params.id }, include: { type: true } });
  if (!s) throw notFound('Sales entry');
  if (!mayDeleteSale(req, s)) throw new HttpError(403, 'This sale is from another Treasurer’s tickets.');
  await prisma.ticketSale.delete({ where: { id: s.id } });
  await logActivity(req, { module: 'e-Tickets', action: 'Deleted sale entry', detail: `${ymd(s.date)}: ${s.quantity} ${s.type.short}` });
  res.json({ ok: true });
});

export default router;
