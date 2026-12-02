// Advocate e-Diary — each member sees only their own cases.
// Columns: Pr. Date · Court · Case Title · Case Status · Next Date, plus case history.
import { Router } from 'express';
import { z } from 'zod';
import { HttpError, ilike, notFound, parse, zDate, zOptDate, zOptText, zText } from '../lib/http.js';
import { addDays, monthEnd, monthStart, toDate, today, ymd } from '../lib/dates.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const STATUS = { ACTIVE: 'Active', ADJOURNED: 'Adjourned', RESERVED: 'Reserved', DISPOSED: 'Disposed' };
const zStatus = z.string().transform((s) => s.toUpperCase()).pipe(z.enum(Object.keys(STATUS)));

const caseOut = (c) => ({
  id: c.id,
  caseNo: c.caseNo,
  type: c.caseType,
  title: c.title,
  client: c.client,
  court: c.court,
  prDate: ymd(c.prDate),
  nextDate: ymd(c.nextDate),
  stage: c.stage,
  status: STATUS[c.status],
  notes: c.notes,
  history: c.hearings?.map((h) => ({ id: h.id, date: ymd(h.date), purpose: h.purpose, proceedings: h.proceedings })),
  updatedAt: c.updatedAt,
});

async function ownCase(req, include) {
  const c = await prisma.case.findFirst({ where: { id: req.params.id, userId: req.user.id }, include });
  if (!c) throw notFound('Case');
  return c;
}

const d = (s) => toDate(s);

/** Dashboard numbers: today, tomorrow, this week, overdue (next date passed but not updated). */
router.get('/overview', async (req, res) => {
  const t = today();
  const mine = { userId: req.user.id, status: { not: 'DISPOSED' } };
  const [todayCases, tomorrow, week, overdue, byStatus, total, noNextDate] = await Promise.all([
    prisma.case.findMany({ where: { ...mine, nextDate: d(t) }, orderBy: { court: 'asc' } }),
    prisma.case.count({ where: { ...mine, nextDate: d(addDays(t, 1)) } }),
    prisma.case.count({ where: { ...mine, nextDate: { gte: d(t), lte: d(addDays(t, 6)) } } }),
    prisma.case.findMany({ where: { ...mine, nextDate: { lt: d(t) } }, orderBy: { nextDate: 'asc' }, take: 20 }),
    prisma.case.groupBy({ by: ['status'], where: { userId: req.user.id }, _count: true }),
    prisma.case.count({ where: { userId: req.user.id } }),
    prisma.case.count({ where: { ...mine, nextDate: null } }),
  ]);
  res.json({
    today: todayCases.map(caseOut),
    counts: {
      today: todayCases.length,
      tomorrow,
      thisWeek: week,
      overdue: overdue.length,
      total,
      noNextDate,
      ...Object.fromEntries(byStatus.map((s) => [STATUS[s.status].toLowerCase(), s._count])),
    },
    overdue: overdue.map(caseOut),
  });
});

/** ?q= &status= &court= &from= &to= (next date range) &noDate=1 (no next date) &sort=next|pr|title */
router.get('/cases', async (req, res) => {
  const { q, status, court, from, to, sort, noDate } = req.query;
  const where = { userId: req.user.id };
  if (q) where.OR = [{ title: ilike(q) }, { caseNo: ilike(q) }, { caseType: ilike(q) }, { client: ilike(q) }, { court: ilike(q) }, { stage: ilike(q) }];
  if (status) where.status = parse(zStatus, status);
  if (court) where.court = court;
  if (from || to) where.nextDate = { ...(from && { gte: d(parse(zDate, from)) }), ...(to && { lte: d(parse(zDate, to)) }) };
  if (noDate === '1' || noDate === 'true') where.nextDate = null;
  const orderBy = sort === 'pr' ? { prDate: 'desc' } : sort === 'title' ? { title: 'asc' } : [{ nextDate: { sort: 'asc', nulls: 'last' } }, { court: 'asc' }];
  const rows = await prisma.case.findMany({ where, orderBy, take: 1000 });
  res.json(rows.map(caseOut));
});

/** Courts this advocate has used — for the court filter / autocomplete. */
router.get('/courts', async (req, res) => {
  const rows = await prisma.case.findMany({ where: { userId: req.user.id }, distinct: ['court'], select: { court: true }, orderBy: { court: 'asc' } });
  res.json(rows.map((r) => r.court));
});

/** Calendar: ?month=2026-12 → cases by next date, plus court holidays. */
router.get('/calendar', async (req, res) => {
  const month = /^\d{4}-\d{2}$/.test(req.query.month ?? '') ? req.query.month : today().slice(0, 7);
  const from = d(monthStart(`${month}-01`));
  const to = d(monthEnd(`${month}-01`));
  const [cases, holidays, hearings] = await Promise.all([
    prisma.case.findMany({ where: { userId: req.user.id, nextDate: { gte: from, lte: to } }, orderBy: { nextDate: 'asc' } }),
    prisma.holiday.findMany({ where: { OR: [{ date: { gte: from, lte: to } }, { endDate: { gte: from }, date: { lte: to } }] }, orderBy: { date: 'asc' } }),
    // Earlier hearings (case history) in this month.
    prisma.hearing.findMany({
      where: { date: { gte: from, lte: to }, case: { userId: req.user.id } },
      orderBy: { date: 'asc' },
      include: { case: true },
    }),
  ]);
  res.json({
    month,
    cases: cases.map(caseOut),
    holidays: holidays.map((h) => ({ date: ymd(h.date), end: ymd(h.endDate), name: h.name, type: h.type })),
    hearings: hearings.map((h) => ({
      id: h.id, date: ymd(h.date), purpose: h.purpose, proceedings: h.proceedings,
      case: { id: h.case.id, caseNo: h.case.caseNo, title: h.case.title, court: h.case.court, status: STATUS[h.case.status] },
    })),
  });
});

const caseSchema = z.object({
  caseNo: zText(60),
  type: zOptText(80),
  title: zText(250),
  client: zOptText(60),
  court: zText(120),
  prDate: zOptDate,
  nextDate: zOptDate,
  stage: zOptText(160),
  status: zStatus.optional(),
  notes: zOptText(4000),
});

const caseData = (b) => ({
  caseNo: b.caseNo, caseType: b.type, title: b.title, client: b.client, court: b.court,
  prDate: b.prDate === undefined ? undefined : d(b.prDate),
  nextDate: b.nextDate === undefined ? undefined : d(b.nextDate),
  stage: b.stage, status: b.status, notes: b.notes,
});

router.post('/cases', async (req, res) => {
  const b = parse(caseSchema, req.body);
  const c = await prisma.case.create({ data: { ...caseData(b), userId: req.user.id }, include: { hearings: true } });
  res.status(201).json(caseOut(c));
});

router.get('/cases/:id', async (req, res) => {
  res.json(caseOut(await ownCase(req, { hearings: { orderBy: { date: 'desc' } } })));
});

router.patch('/cases/:id', async (req, res) => {
  await ownCase(req);
  const b = parse(caseSchema.partial(), req.body);
  const c = await prisma.case.update({
    where: { id: req.params.id },
    data: caseData(b),
    include: { hearings: { orderBy: { date: 'desc' } } },
  });
  res.json(caseOut(c));
});

router.delete('/cases/:id', async (req, res) => {
  await ownCase(req);
  await prisma.case.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
});

/**
 * "Update next date" — records what happened on the hearing date and moves
 * the case on: Pr. Date ← hearing date, Next Date ← new date.
 */
router.post('/cases/:id/next-date', async (req, res) => {
  const c = await ownCase(req);
  const b = parse(z.object({
    hearingDate: zOptDate, // defaults to the current next date
    proceedings: zOptText(4000),
    purpose: zOptText(160), // what the hearing was for (defaults to the current stage)
    nextDate: zOptDate,
    nextPurpose: zOptText(160), // stage for the new date
    court: zOptText(120), // the case may move to another court
    status: zStatus.optional(),
  }), req.body);

  const hearingDate = b.hearingDate ?? ymd(c.nextDate) ?? today();
  const status = b.status ?? (b.nextDate ? 'ADJOURNED' : c.status);
  if (b.nextDate && b.nextDate <= hearingDate) throw new HttpError(400, 'The next date must be after the hearing date.');
  if (!b.nextDate && status !== 'DISPOSED' && status !== 'RESERVED') throw new HttpError(400, 'Enter the next date, or mark the case Reserved or Disposed.');

  const updated = await prisma.$transaction(async (tx) => {
    await tx.hearing.create({
      data: { caseId: c.id, date: d(hearingDate), purpose: b.purpose ?? c.stage, proceedings: b.proceedings },
    });
    return tx.case.update({
      where: { id: c.id },
      data: {
        prDate: d(hearingDate),
        nextDate: b.nextDate ? d(b.nextDate) : null,
        stage: b.nextPurpose ?? c.stage,
        ...(b.court && { court: b.court }),
        status: status === 'ADJOURNED' && !b.nextDate ? c.status : status,
      },
      include: { hearings: { orderBy: { date: 'desc' } } },
    });
  });
  res.json(caseOut(updated));
});

router.delete('/cases/:id/hearings/:hearingId', async (req, res) => {
  await ownCase(req);
  await prisma.hearing.deleteMany({ where: { id: req.params.hearingId, caseId: req.params.id } });
  res.json({ ok: true });
});

export default router;
