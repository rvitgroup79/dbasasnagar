// Hon'ble Judicial Officers and "judges on leave" (posted by the Secretary).
import { Router } from 'express';
import { z } from 'zod';
import { HttpError, notFound, parse, zBool, zDate, zInt, zOptText, zText } from '../lib/http.js';
import { toDate, today, ymd } from '../lib/dates.js';
import { prisma } from '../lib/prisma.js';
import { requirePermission } from '../middleware/auth.js';
import { fileUrl, removePublicFile, upload } from '../middleware/upload.js';
import { logActivity } from '../services/activity.js';

const router = Router();
const edit = requirePermission('judges.edit');

const officerOut = (o) => ({
  id: o.id, name: o.name, designation: o.designation, room: o.room, location: o.location, photo: o.photo,
  group: o.group, station: o.station, active: o.active,
});

const leaveOut = (l) => ({
  id: l.id,
  officer: l.officerId,
  from: ymd(l.from),
  to: ymd(l.to),
  note: l.note,
  by: l.postedBy?.name ?? 'Secretary',
  today: ymd(l.from) <= today() && ymd(l.to) >= today(),
  ...(l.officer && { name: l.officer.name, designation: l.officer.designation, room: l.officer.room, location: l.officer.location, photo: l.officer.photo }),
});

/** Grouped like the District Court's list: [{ group, officers: [...] }]. ?station=Kharar */
router.get('/', async (req, res) => {
  const where = { active: true };
  if (req.query.station) where.station = req.query.station;
  const rows = await prisma.judicialOfficer.findMany({ where, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
  const groups = [];
  for (const o of rows) {
    let g = groups.find((x) => x.group === o.group);
    if (!g) groups.push((g = { group: o.group, officers: [] }));
    g.officers.push(officerOut(o));
  }
  const source = await prisma.setting.findUnique({ where: { key: 'judgesSource' } });
  res.json({ groups, source: source?.value ?? null });
});

/** ?when=today (default) | upcoming | all */
router.get('/leaves', async (req, res) => {
  const t = toDate(today());
  const where = req.query.when === 'all' ? {} : req.query.when === 'upcoming' ? { to: { gte: t } } : { from: { lte: t }, to: { gte: t } };
  const rows = await prisma.judgeLeave.findMany({ where, orderBy: { from: 'asc' }, include: { officer: true, postedBy: { select: { name: true } } } });
  res.json(rows.map(leaveOut));
});

const leaveSchema = z.object({ officer: zText(80), from: zDate, to: zDate, note: zOptText(500) });

router.post('/leaves', edit, async (req, res) => {
  const b = parse(leaveSchema, req.body);
  if (b.to < b.from) throw new HttpError(400, '“To” date cannot be before “From” date.');
  const officer = await prisma.judicialOfficer.findUnique({ where: { id: b.officer } });
  if (!officer) throw notFound('Judicial officer');
  const l = await prisma.judgeLeave.create({
    data: { officerId: officer.id, from: toDate(b.from), to: toDate(b.to), note: b.note, postedById: req.user.id },
    include: { officer: true, postedBy: { select: { name: true } } },
  });
  await logActivity(req, { module: 'Courts', action: 'Posted judge’s leave', detail: `${officer.name}, ${officer.designation}${officer.room ? `, Court Room ${officer.room}` : ''} — ${b.from}${b.to !== b.from ? ` to ${b.to}` : ''}` });
  res.status(201).json(leaveOut(l));
});

router.delete('/leaves/:id', edit, async (req, res) => {
  const l = await prisma.judgeLeave.delete({ where: { id: req.params.id }, include: { officer: true } });
  await logActivity(req, { module: 'Courts', action: 'Removed judge’s leave', detail: `${l.officer.name} — ${ymd(l.from)}` });
  res.json({ ok: true });
});

const officerSchema = z.object({
  name: zText(120), designation: zText(160), room: zOptText(20), location: zOptText(120),
  group: zText(160), station: z.enum(['SAS Nagar', 'Kharar', 'Dera Bassi']).default('SAS Nagar'),
  sortOrder: zInt.optional(), active: zBool.optional(),
});
const photoUpload = upload({ folder: 'judges', kind: 'image' }).single('photo');

router.post('/', edit, photoUpload, async (req, res) => {
  const b = parse(officerSchema, req.body);
  let id = b.name.toLowerCase().replace(/^(sh|smt|ms|mr|dr)\.?\s+/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (await prisma.judicialOfficer.findUnique({ where: { id } })) id = `${id}-${Date.now().toString(36)}`;
  const o = await prisma.judicialOfficer.create({ data: { ...b, id, photo: req.file ? fileUrl(req.file, 'judges') : null } });
  await logActivity(req, { module: 'Courts', action: 'Added judicial officer', detail: `${o.name}, ${o.designation}` });
  res.status(201).json(officerOut(o));
});

router.patch('/:id', edit, photoUpload, async (req, res) => {
  const old = await prisma.judicialOfficer.findUnique({ where: { id: req.params.id } });
  if (!old) throw notFound('Judicial officer');
  const raw = parse(officerSchema.partial(), req.body);
  // Only touch fields that were sent (omitted optional fields would otherwise become null / the default station).
  const b = Object.fromEntries(Object.entries(raw).filter(([k]) => Object.hasOwn(req.body ?? {}, k)));
  if (req.file) removePublicFile(old.photo);
  const o = await prisma.judicialOfficer.update({ where: { id: old.id }, data: { ...b, photo: req.file ? fileUrl(req.file, 'judges') : undefined } });
  await logActivity(req, { module: 'Courts', action: 'Edited judicial officer', detail: `${o.name}, ${o.designation}` });
  res.json(officerOut(o));
});

/** Transferred officers are hidden (active=false) rather than deleted, to keep leave history. */
/** An officer with no leave records (e.g. added by mistake) is deleted outright, photo included. */
router.delete('/:id', edit, async (req, res) => {
  const old = await prisma.judicialOfficer.findUnique({ where: { id: req.params.id }, include: { _count: { select: { leaves: true } } } });
  if (!old) throw notFound('Judicial officer');
  let removed = 'hidden';
  if (old._count.leaves === 0) {
    await prisma.judicialOfficer.delete({ where: { id: old.id } });
    if (old.photo?.startsWith('/uploads/')) removePublicFile(old.photo);
    removed = 'deleted';
  } else {
    await prisma.judicialOfficer.update({ where: { id: old.id }, data: { active: false } });
  }
  await logActivity(req, { module: 'Courts', action: 'Removed judicial officer', detail: `${old.name}, ${old.designation}` });
  res.json({ ok: true, removed });
});

export default router;
