// Advocate e-Diary — each member sees only their own cases.
// Columns: Pr. Date · Court · Case Title · Case Status · Next Date, plus case history.
import { Router } from 'express';
import { z } from 'zod';
import { HttpError, ilike, notFound, parse, zDate, zOptDate, zOptText } from '../lib/http.js';
import { addDays, addYears, isDateString, monthEnd, monthStart, toDate, today, ymd } from '../lib/dates.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { listCourts } from '../services/courts.js';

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
  const [todayCases, tomorrow, week, overdue, byStatus, total, noNextDate, undated, activeUndated] = await Promise.all([
    prisma.case.findMany({ where: { ...mine, nextDate: d(t) }, orderBy: { court: 'asc' } }),
    prisma.case.count({ where: { ...mine, nextDate: d(addDays(t, 1)) } }),
    prisma.case.count({ where: { ...mine, nextDate: { gte: d(t), lte: d(addDays(t, 6)) } } }),
    prisma.case.findMany({ where: { ...mine, nextDate: { lt: d(t) } }, orderBy: { nextDate: 'asc' }, take: 20 }),
    prisma.case.groupBy({ by: ['status'], where: { userId: req.user.id }, _count: true }),
    prisma.case.count({ where: { userId: req.user.id } }),
    prisma.case.count({ where: { ...mine, nextDate: null } }),
    prisma.case.count({ where: { ...mine, nextDate: { lt: d(t) } } }), // "Undated": next date passed, not updated
    prisma.case.count({ where: { userId: req.user.id, status: 'ACTIVE', nextDate: { lt: d(t) } } }), // shown under Undated, not Active
  ]);
  const statusCounts = Object.fromEntries(byStatus.map((s) => [STATUS[s.status].toLowerCase(), s._count]));
  if (statusCounts.active !== undefined) statusCounts.active -= activeUndated;
  res.json({
    today: todayCases.map(caseOut),
    counts: {
      today: todayCases.length,
      tomorrow,
      thisWeek: week,
      overdue: overdue.length,
      total,
      noNextDate,
      undated,
      ...statusCounts, // active: only those with a next date from today on (or none)
    },
    overdue: overdue.map(caseOut),
  });
});

/**
 * ?q= &status= &court= &from= &to= (next date range) &noDate=1 (no next date)
 * &undated=1 (not disposed, and the next date has passed without being updated) &sort=next|pr|title
 */
router.get('/cases', async (req, res) => {
  const { q, status, court, from, to, sort, noDate, undated } = req.query;
  const where = { userId: req.user.id };
  if (q) where.OR = [{ title: ilike(q) }, { caseNo: ilike(q) }, { caseType: ilike(q) }, { client: ilike(q) }, { court: ilike(q) }, { stage: ilike(q) }];
  if (status) where.status = parse(zStatus, status);
  // Active: only cases whose next date is today or later (or not set). Those whose date has passed are under Undated.
  if (where.status === 'ACTIVE') where.AND = [{ OR: [{ nextDate: null }, { nextDate: { gte: d(today()) } }] }];
  if (court) where.court = court;
  if (from || to) where.nextDate = { ...(from && { gte: d(parse(zDate, from)) }), ...(to && { lte: d(parse(zDate, to)) }) };
  if (noDate === '1' || noDate === 'true') where.nextDate = null;
  if (undated === '1' || undated === 'true') {
    where.status = { not: 'DISPOSED' };
    where.nextDate = { ...(typeof where.nextDate === 'object' && where.nextDate), lt: d(today()) };
  }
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

// ── Case form rules ── the e-Diary form (frontend pages/advocate/CaseForm.jsx) checks the same.
// Case numbers as courts write them: CS/1182/2024, CRM-M-1234-2024, Crl. A. 45/2023.
const CASE_NO_CHARS = /^[A-Za-z0-9][A-Za-z0-9 ./()-]*$/;
const EARLIEST = '1950-01-01';
const NEXT_DATE_YEARS = 5; // a next date further away than this is almost always a typo
const dmy = (s) => s.split('-').reverse().join('/');

const zRequired = (message, max) => z.string({ error: message }).trim().min(1, { message, abort: true }).max(max);

/** Field problems found after parse() → the same 400 as parse(), one message per field. */
function fieldErrors(errs) {
  const list = Object.entries(errs).map(([field, message]) => ({ field, message }));
  if (list.length) throw new HttpError(400, 'Please correct the details below.', list);
}

/**
 * The court: one offered in the form, or another typed in with "Other". A typed name that is a listed court
 * (in other capitals or spacing) is saved as the listed one, so cases of the same court stay together. b is changed.
 */
async function courtProblem(b) {
  if (typeof b.court !== 'string') return null;
  b.court = b.court.replace(/\s+/g, ' ').trim();
  const listed = (await listCourts()).find((c) => c.toLowerCase() === b.court.toLowerCase());
  if (listed) b.court = listed;
  return null;
}

/**
 * No hearing can be listed on a Sunday or a court holiday (Admin → Court Holidays). 'association' entries are
 * events, not holidays, e.g. "National Lok Adalat (courts working)".
 */
async function closedProblem(date) {
  const day = d(date);
  const holidays = await prisma.holiday.findMany({
    where: { type: { not: 'association' }, OR: [{ date: day }, { date: { lte: day }, endDate: { gte: day } }] },
    orderBy: { date: 'asc' },
    select: { name: true },
  });
  const reason = holidays.map((h) => h.name).join(', ') || (day.getUTCDay() === 0 && 'Sunday');
  return reason ? `The courts are closed on ${dmy(date)} (${reason}). Choose another date.` : null;
}

/** The same case number in the same court twice is the same case added again. */
async function rejectDuplicate(userId, caseNo, court, exceptId) {
  const dup = await prisma.case.findFirst({
    where: { userId, court, caseNo: { equals: caseNo, mode: 'insensitive' }, ...(exceptId && { id: { not: exceptId } }) },
    select: { title: true },
  });
  if (dup) throw new HttpError(409, 'This case is already in your diary.', [{ field: 'caseNo', message: `Already in your diary for this court: “${dup.title}”.` }]);
}

const caseSchema = z.object({
  caseNo: zRequired('Enter the case number, e.g. CS/1182/2024.', 60)
    .transform((s) => s.replace(/\s+/g, ' '))
    .pipe(z.string().regex(CASE_NO_CHARS, 'Use only letters, numbers, spaces and / - . ( )').regex(/\d/, 'Include the number, e.g. CS/1182/2024.')),
  type: zOptText(80),
  title: zRequired('Enter the case title, e.g. Party A vs. Party B.', 250),
  client: zOptText(60),
  court: zRequired('Choose the court.', 120),
  prDate: zOptDate, // not asked when a case is added: it gets one when its first hearing is recorded
  nextDate: zOptDate,
  stage: zOptText(160),
  status: zStatus.optional(),
  notes: zOptText(4000),
});

/**
 * Add / edit: the rules that need today's date, the Court table or the case as it was.
 * b = the parsed body (PATCH: only the fields sent); was = the case before the change.
 * Dates are checked only when they change, so an old case can always be edited.
 */
async function checkCase(userId, b, was) {
  if ((b.status ?? was?.status) === 'DISPOSED') b.nextDate = null; // a disposed case has no next date
  const errs = {};
  const pr = b.prDate !== undefined ? b.prDate : ymd(was?.prDate);
  const next = b.nextDate !== undefined ? b.nextDate : ymd(was?.nextDate);
  const prChanged = b.prDate !== undefined && b.prDate !== ymd(was?.prDate);
  const nextChanged = b.nextDate !== undefined && b.nextDate !== ymd(was?.nextDate);

  if (prChanged && b.prDate > today()) errs.prDate = 'The Pr. date can’t be in the future.';
  else if (prChanged && b.prDate < EARLIEST) errs.prDate = `Enter a date from ${dmy(EARLIEST)} onwards.`;
  if (next && (prChanged || nextChanged)) {
    if (pr && next <= pr) errs.nextDate = `Must be after the Pr. date (${dmy(pr)}).`;
    else if (next > addYears(today(), NEXT_DATE_YEARS)) errs.nextDate = `Enter a date within the next ${NEXT_DATE_YEARS} years.`;
    else if (nextChanged) {
      const closed = await closedProblem(next);
      if (closed) errs.nextDate = closed;
    }
  }
  const courtErr = await courtProblem(b);
  if (courtErr) errs.court = courtErr;
  fieldErrors(errs);

  const caseNo = b.caseNo ?? was?.caseNo;
  const court = b.court ?? was?.court;
  if (!was || caseNo.toLowerCase() !== was.caseNo.toLowerCase() || court !== was.court) {
    await rejectDuplicate(userId, caseNo, court, was?.id);
  }
}

const caseData = (b) => ({
  caseNo: b.caseNo, caseType: b.type, title: b.title, client: b.client, court: b.court,
  prDate: b.prDate === undefined ? undefined : d(b.prDate),
  nextDate: b.nextDate === undefined ? undefined : d(b.nextDate),
  stage: b.stage, status: b.status, notes: b.notes,
});

router.post('/cases', async (req, res) => {
  const b = parse(caseSchema, req.body);
  await checkCase(req.user.id, b);
  const c = await prisma.case.create({ data: { ...caseData(b), userId: req.user.id }, include: { hearings: true } });
  res.status(201).json(caseOut(c));
});

router.get('/cases/:id', async (req, res) => {
  res.json(caseOut(await ownCase(req, { hearings: { orderBy: { date: 'desc' } } })));
});

router.patch('/cases/:id', async (req, res) => {
  const was = await ownCase(req);
  const b = parse(caseSchema.partial(), req.body);
  await checkCase(req.user.id, b, was);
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

  const t = today();
  const hearingDate = b.hearingDate ?? ymd(c.nextDate) ?? t;
  const status = b.status ?? (b.nextDate ? 'ADJOURNED' : c.status);
  if (status === 'DISPOSED') b.nextDate = null; // a disposed case has no next date
  const prev = ymd(c.prDate);
  const errs = {};
  if (hearingDate > t) errs.hearingDate = 'The hearing date can’t be in the future.';
  else if (prev && hearingDate < prev) errs.hearingDate = `Can’t be before the previous date (${dmy(prev)}).`;
  if (b.nextDate && b.nextDate <= hearingDate) errs.nextDate = 'Must be after the hearing date.';
  else if (b.nextDate && b.nextDate > addYears(t, NEXT_DATE_YEARS)) errs.nextDate = `Enter a date within the next ${NEXT_DATE_YEARS} years.`;
  else if (!b.nextDate && status !== 'DISPOSED' && status !== 'RESERVED') errs.nextDate = 'Enter the next date, or set the status to Reserved or Disposed.';
  else if (b.nextDate && b.nextDate !== ymd(c.nextDate)) {
    const closed = await closedProblem(b.nextDate);
    if (closed) errs.nextDate = closed;
  }
  const courtErr = await courtProblem(b);
  if (courtErr) errs.court = courtErr;
  fieldErrors(errs);
  if (b.court && b.court !== c.court) await rejectDuplicate(req.user.id, c.caseNo, b.court, c.id);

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
