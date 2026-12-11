// Courts — the list members choose from in the e-Diary case form and the My Cases filter (Court table),
// edited in Admin → Website Content → Courts. Members get it from GET /api/courts (routes/site.js).
//   GET    /api/admin/courts          every court in order, hidden ones too
//   POST   /api/admin/courts          add a court (at the end)      { name, active? }
//   PATCH  /api/admin/courts/:id      rename, hide or show it       { name?, active? }
//   DELETE /api/admin/courts/:id      remove it
//   PUT    /api/admin/courts/order    { ids } — the new order of all the courts
// A case stores the court's name, so none of this changes the cases already in members' diaries.
// Needs the content.edit permission ("Edit website content").
import { Router } from 'express';
import { z } from 'zod';
import { HttpError, notFound, parse, zBool, zInt } from '../../lib/http.js';
import { prisma } from '../../lib/prisma.js';
import { requirePermission } from '../../middleware/auth.js';
import { logActivity } from '../../services/activity.js';
import { allCourts, syncCourts } from '../../services/courts.js';

const router = Router();
router.use(requirePermission('content.edit'));

const NAME_MSG = 'Enter the name of the court, e.g. Civil Judge (Sr. Div.).';
const courtSchema = z.object({
  name: z.string({ error: NAME_MSG }).trim().min(1, { error: NAME_MSG, abort: true })
    .max(120, { error: 'Use at most 120 characters.' }) // as for a case's court (routes/diary.js)
    .refine((s) => /\p{L}/u.test(s), { error: NAME_MSG })
    .transform((s) => s.replace(/\s+/g, ' ')),
  active: zBool.optional(),
});
const orderSchema = z.object({ ids: z.array(zInt.positive()).max(1000) });

const courtOut = (c) => ({ id: c.id, name: c.name, active: c.active });
const courtId = (req) => parse(zInt.positive(), req.params.id);

/** One change to the list at a time, so two editors can't add the same court or hide the last two together. */
const change = (fn) => prisma.$transaction(async (tx) => {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('courts'))`;
  return fn(tx);
});

/** How two names are compared: "JMIC – Court No. 3" and "jmic court no 3" are the same court. */
const nameKey = (s) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

async function notListedYet(tx, name, exceptId) {
  const same = (await tx.court.findMany({ where: exceptId ? { id: { not: exceptId } } : {} })).find((c) => nameKey(c.name) === nameKey(name));
  if (!same) return;
  const message = `“${same.name}” is already in the list${same.active ? '.' : ', but hidden. Show it instead.'}`;
  throw new HttpError(409, message, [{ field: 'name', message }]);
}

/** Members must always have a court to choose: the last one shown can't be hidden or deleted. */
async function notTheLastShown(tx, court) {
  if (court.active && !(await tx.court.count({ where: { active: true, id: { not: court.id } } }))) {
    throw new HttpError(409, `“${court.name}” is the only court shown in the case form. Add or show another one first.`);
  }
}

async function find(tx, id) {
  const c = await tx.court.findUnique({ where: { id } });
  if (!c) throw notFound('Court');
  return c;
}

router.get('/', async (_req, res) => {
  await syncCourts(); // still empty (seeder not run): members are offered the defaults, so start from those
  res.json((await allCourts()).map(courtOut));
});

router.post('/', async (req, res) => {
  const b = parse(courtSchema, req.body);
  const c = await change(async (tx) => {
    await notListedYet(tx, b.name);
    const last = (await tx.court.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? -1;
    return tx.court.create({ data: { name: b.name, active: b.active ?? true, sortOrder: last + 1 } });
  });
  await logActivity(req, { module: 'Courts', action: 'Added court', detail: `${c.name}${c.active ? '' : ' (hidden)'}` });
  res.status(201).json(courtOut(c));
});

router.put('/order', async (req, res) => {
  const { ids } = parse(orderSchema, req.body);
  await change(async (tx) => {
    const have = await tx.court.findMany({ select: { id: true } });
    // Every court, each once — so a list that changed meanwhile (another editor) is refused, not half-applied.
    const same = ids.length === have.length && new Set(ids).size === ids.length && have.every((c) => ids.includes(c.id));
    if (!same) throw new HttpError(409, 'The list has changed since it was opened. It is loaded again: please try once more.');
    for (const [i, id] of ids.entries()) await tx.court.update({ where: { id }, data: { sortOrder: i } });
  });
  await logActivity(req, { module: 'Courts', action: 'Changed the order of the courts' });
  res.json((await allCourts()).map(courtOut));
});

router.patch('/:id', async (req, res) => {
  const id = courtId(req);
  const b = parse(courtSchema.partial(), req.body);
  const [old, c] = await change(async (tx) => {
    const was = await find(tx, id);
    if (b.name !== undefined && b.name !== was.name) await notListedYet(tx, b.name, id);
    if (b.active === false) await notTheLastShown(tx, was);
    return [was, await tx.court.update({ where: { id }, data: { name: b.name, active: b.active } })];
  });
  const renamed = old.name !== c.name;
  if (renamed || old.active !== c.active) {
    const action = renamed ? 'Renamed court' : c.active ? 'Showed court' : 'Hid court';
    await logActivity(req, { module: 'Courts', action, detail: `${renamed ? `${old.name} → ${c.name}` : c.name}${renamed && old.active !== c.active ? ` (${c.active ? 'shown' : 'hidden'})` : ''}` });
  }
  res.json(courtOut(c));
});

router.delete('/:id', async (req, res) => {
  const id = courtId(req);
  const old = await change(async (tx) => {
    const c = await find(tx, id);
    await notTheLastShown(tx, c);
    return tx.court.delete({ where: { id } });
  });
  await logActivity(req, { module: 'Courts', action: 'Deleted court', detail: old.name });
  res.json({ ok: true });
});

export default router;
