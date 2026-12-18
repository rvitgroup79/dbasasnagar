// Admin → Donations & Tickets: what visitors sent from the website's Donation & Tickets page (services/onlineOrders.js).
// The Treasurer verifies or rejects each payment; ticket orders are then handed over at the Bar office.
import { Router } from 'express';
import { z } from 'zod';
import { HttpError, notFound, parse, zOptText } from '../../lib/http.js';
import { toDate, today } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { requirePermission } from '../../middleware/auth.js';
import { logActivity } from '../../services/activity.js';
import { decideOrder, orderOut } from '../../services/onlineOrders.js';
import { checkLeft, isTreasurer, listItems, withStock } from './etickets.js';

const router = Router();
const withPeople = { decidedBy: { select: { name: true } }, handedOverBy: { select: { name: true } } };

/**
 * ?kind=DONATION|TICKETS &status=SUBMITTED|VERIFIED|REJECTED|HANDED_OVER &q=reference no. (or UTR, name, mobile)
 * → { items, counts } (newest first, at most 500). The tab counts follow the kind and the search.
 */
router.get('/', requirePermission('donations.view'), async (req, res) => {
  const base = {};
  if (['DONATION', 'TICKETS'].includes(req.query.kind)) base.kind = req.query.kind;
  const q = String(req.query.q ?? '').trim().slice(0, 60);
  if (q) {
    const has = { contains: q, mode: 'insensitive' };
    const digits = q.replace(/\D/g, '');
    base.OR = [{ refNo: has }, { reference: has }, { name: has }, ...(digits.length >= 4 ? [{ mobile: { contains: digits } }] : [])];
  }
  const where = { ...base };
  if (['SUBMITTED', 'VERIFIED', 'REJECTED', 'HANDED_OVER'].includes(req.query.status)) where.status = req.query.status;
  const [rows, groups] = await Promise.all([
    prisma.onlineOrder.findMany({ where, orderBy: { createdAt: 'desc' }, take: 500, include: withPeople }),
    prisma.onlineOrder.groupBy({ by: ['status'], where: base, _count: { _all: true } }),
  ]);
  const counts = Object.fromEntries(groups.map((g) => [g.status, g._count._all]));
  // Tickets verified but not handed over yet: waiting at the Bar office.
  const toHandOver = await prisma.onlineOrder.count({ where: { kind: 'TICKETS', status: 'VERIFIED' } });
  res.json({ items: rows.map((o) => orderOut(o, { admin: true })), counts, toHandOver });
});

/** The payment receipt the visitor uploaded. */
router.get('/:id/slip', requirePermission('donations.view'), async (req, res) => {
  const o = await prisma.onlineOrder.findUnique({ where: { id: req.params.id }, select: { slipPath: true } });
  if (!o?.slipPath) throw notFound('Payment receipt');
  res.sendFile(o.slipPath, (err) => { if (err && !res.headersSent) res.status(404).json({ error: 'File missing on server' }); });
});

/** { approve: true } or { approve: false, reason } → { email } */
router.post('/:id/decide', requirePermission('donations.verify'), async (req, res) => {
  const b = parse(z.object({ approve: z.boolean(), reason: zOptText(300) }), req.body);
  res.json(await decideOrder(req, req.params.id, b));
});

/**
 * The buyer collected the tickets: the sale is recorded from the tickets of a Treasurer (as in E-Tickets → sales).
 * A Treasurer gives their own; the President chooses whose: { treasurerId }.
 */
router.post('/:id/hand-over', requirePermission('donations.verify'), async (req, res) => {
  const b = parse(z.object({ treasurerId: zOptText(40) }), req.body ?? {});
  const o = await prisma.onlineOrder.findUnique({ where: { id: req.params.id } });
  if (!o) throw notFound('Ticket order');
  if (o.kind !== 'TICKETS') throw new HttpError(400, 'Only ticket orders are handed over.');
  if (o.status !== 'VERIFIED') throw new HttpError(409, o.status === 'HANDED_OVER' ? 'These tickets have already been handed over.' : 'Verify the payment first.');
  const own = req.user.role === 'TREASURER';
  const treasurerId = own ? req.user.id : b.treasurerId;
  if (!treasurerId) throw new HttpError(400, 'Choose the Treasurer whose tickets are given.', [{ field: 'treasurerId', message: 'Choose the Treasurer.' }]);
  const treasurer = await prisma.user.findUnique({ where: { id: treasurerId }, select: { id: true, name: true, role: true, status: true } });
  if (!treasurer || !isTreasurer(treasurer)) throw new HttpError(400, 'Choose a Treasurer.', [{ field: 'treasurerId', message: 'Choose a Treasurer.' }]);

  const lines = o.items ?? [];
  const types = await prisma.ticketType.findMany({ where: { id: { in: lines.map((l) => l.type) } } });
  const items = lines.map((l) => ({ type: types.find((t) => t.id === l.type), quantity: l.quantity, amount: l.amount })).filter((i) => i.type);
  if (items.length !== lines.length) throw new HttpError(409, 'One of these ticket types no longer exists. Record this sale in E-Tickets instead.');
  const now = new Date();
  await withStock(items.map((i) => i.type.id), async (tx, stock) => {
    checkLeft(items, (typeId) => stock.held(treasurer.id, typeId).left, treasurer.name);
    const { count } = await tx.onlineOrder.updateMany({ where: { id: o.id, status: 'VERIFIED' }, data: { status: 'HANDED_OVER', handedOverById: req.user.id, handedOverAt: now } });
    if (!count) throw new HttpError(409, 'These tickets have already been handed over. Please refresh the page.');
    // At the price paid online, which may differ from today's price.
    await tx.ticketSale.createMany({ data: items.map((i) => ({ date: toDate(today()), typeId: i.type.id, quantity: i.quantity, amount: i.amount, treasurerId: treasurer.id, recordedById: req.user.id })) });
  });
  await logActivity(req, { module: 'Donations & Tickets', action: 'Handed over tickets', detail: `${o.refNo} — ${o.name}: ${listItems(items)}${own ? '' : `, from the tickets of ${treasurer.name}`}` });
  res.json({ ok: true });
});

/** The Treasurers in office, for the President's "whose tickets" choice. */
router.get('/treasurers', requirePermission('donations.verify'), async (_req, res) => {
  const people = await prisma.user.findMany({ where: { role: 'TREASURER', status: 'APPROVED' }, select: { id: true, name: true }, orderBy: { name: 'asc' } });
  res.json(people);
});

export default router;
