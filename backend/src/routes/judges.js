// Hon'ble Judicial Officers and "judges on leave" (posted by the Secretary).
import fs from 'node:fs/promises';
import { Router } from 'express';
import { z } from 'zod';
import { HttpError, notFound, paging, parse, zBool, zDate, zInt, zOptText, zText } from '../lib/http.js';
import { toDate, today, ymd } from '../lib/dates.js';
import { prisma } from '../lib/prisma.js';
import { requirePermission } from '../middleware/auth.js';
import { fileUrl, removePublicFile, upload } from '../middleware/upload.js';
import { logActivity } from '../services/activity.js';
import { courtGroupByName, listCourtGroups } from '../services/courtGroups.js';
import { courtStationByName, firstCourtStation, listCourtStations } from '../services/courtStations.js';

const router = Router();
const edit = requirePermission('judges.edit');
/** An error shown under one field of the form: { field, message }. */
const fieldError = (status, field, message) => new HttpError(status, 'Please correct the details below.', [{ field, message }]);

const withLinks = { group: { select: { name: true } }, station: { select: { name: true } } };
const officerOut = (o) => ({
  id: o.id, name: o.name, designation: o.designation, room: o.room, location: o.location, photo: o.photo,
  group: o.group?.name ?? null, station: o.station?.name ?? null, active: o.active,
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
  if (req.query.station) where.station = { name: String(req.query.station) };
  // Groups in the CourtGroup order, officers in their own order within a group.
  const orderBy = [{ group: { sortOrder: 'asc' } }, { group: { name: 'asc' } }, { sortOrder: 'asc' }, { name: 'asc' }];
  const rows = await prisma.judicialOfficer.findMany({ where, orderBy, include: withLinks });
  const groups = [];
  for (const o of rows.map(officerOut)) {
    let g = groups.find((x) => x.group === o.group);
    if (!g) groups.push((g = { group: o.group, officers: [] }));
    g.officers.push(o);
  }
  const source = await prisma.setting.findUnique({ where: { key: 'judgesSource' } });
  res.json({ groups, source: source?.value ?? null });
});

/** Officer groups (CourtGroup table), in order: { groups: [names] }. */
router.get('/groups', async (_req, res) => {
  res.json({ groups: await listCourtGroups() });
});

/** Court stations (CourtStation table), in order: { stations: [{ name, address }] }. */
router.get('/stations', async (_req, res) => {
  res.json({ stations: await listCourtStations() });
});

/**
 * ?when=today (default) | upcoming | all → a list, earliest first (the website).
 * With ?page= (&pageSize=, default 10) → one page, latest dates first (the admin list), as
 * { items, total, page, pageSize, pages, upcoming }; upcoming counts every leave from today on, for the tab.
 */
router.get('/leaves', async (req, res) => {
  const t = toDate(today());
  const where = req.query.when === 'all' ? {} : req.query.when === 'upcoming' ? { to: { gte: t } } : { from: { lte: t }, to: { gte: t } };
  const include = { officer: true, postedBy: { select: { name: true } } };
  if (req.query.page === undefined) {
    const rows = await prisma.judgeLeave.findMany({ where, orderBy: { from: 'asc' }, include });
    return res.json(rows.map(leaveOut));
  }
  const { skip, take, wrap } = paging(req.query, { defaultSize: 10, maxSize: 100 });
  const [rows, total, upcoming] = await prisma.$transaction([
    prisma.judgeLeave.findMany({ where, orderBy: [{ from: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }], skip, take, include }),
    prisma.judgeLeave.count({ where }),
    prisma.judgeLeave.count({ where: { to: { gte: t } } }),
  ]);
  res.json({ ...wrap(rows.map(leaveOut), total), upcoming });
});

const leaveSchema = z.object({ officer: zText(80), from: zDate, to: zDate, note: zOptText(500) });
const dmy = (s) => s.split('-').reverse().join('/');

router.post('/leaves', edit, async (req, res) => {
  const b = parse(leaveSchema, req.body);
  if (b.to < b.from) throw fieldError(400, 'to', '“To” date cannot be before “From” date.');
  const officer = await prisma.judicialOfficer.findUnique({ where: { id: b.officer } });
  if (!officer) throw notFound('Judicial officer');
  // One leave entry per officer per day: dates that overlap a leave already posted are refused.
  // The lock (per officer, held until the transaction ends) makes a second click, or a second
  // admin posting at the same moment, wait for the first post and then see it.
  const l = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`judge-leave:${officer.id}`}))`;
    const clash = await tx.judgeLeave.findFirst({
      where: { officerId: officer.id, from: { lte: toDate(b.to) }, to: { gte: toDate(b.from) } },
      orderBy: { from: 'asc' },
    });
    if (clash) {
      const [f, t] = [ymd(clash.from), ymd(clash.to)];
      throw fieldError(409, 'from', `${officer.name} is already on leave ${f === t ? `on ${dmy(f)}` : `from ${dmy(f)} to ${dmy(t)}`}. To change it, remove that entry first.`);
    }
    return tx.judgeLeave.create({
      data: { officerId: officer.id, from: toDate(b.from), to: toDate(b.to), note: b.note, postedById: req.user.id },
      include: { officer: true, postedBy: { select: { name: true } } },
    });
  });
  await logActivity(req, { module: 'Courts', action: 'Posted judge’s leave', detail: `${officer.name}, ${officer.designation}${officer.room ? `, Court Room ${officer.room}` : ''} — ${b.from}${b.to !== b.from ? ` to ${b.to}` : ''}` });
  res.status(201).json(leaveOut(l));
});

router.delete('/leaves/:id', edit, async (req, res) => {
  const l = await prisma.judgeLeave.delete({ where: { id: req.params.id }, include: { officer: true } });
  await logActivity(req, { module: 'Courts', action: 'Removed judge’s leave', detail: `${l.officer.name} — ${ymd(l.from)}` });
  res.json({ ok: true });
});

// The same rules (and messages) as the Add judicial officer drawer (frontend CourtsAdmin.jsx).
const OFFICER_MSG = {
  name: 'Enter the officer’s name, e.g. Sh. Harpreet Singh.',
  designation: 'Enter the designation, e.g. Civil Judge (Jr. Div.).',
  group: 'Choose the group.',
  room: 'Use only letters, numbers, spaces and / - .',
};
const ROOM_RE = /^[A-Za-z0-9 ./-]+$/;
const hasLetter = (s) => /\p{L}/u.test(s);
// Required text that must contain a letter; one message whether it's missing, blank or only digits.
const zNamed = (max, msg) => z.string({ error: msg }).trim().min(1, { error: msg, abort: true }).max(max, { error: `Use at most ${max} characters.` }).refine(hasLetter, { error: msg });

const officerSchema = z.object({
  name: zNamed(120, OFFICER_MSG.name),
  designation: zNamed(160, OFFICER_MSG.designation),
  room: zOptText(20).refine((v) => v === null || ROOM_RE.test(v), { error: OFFICER_MSG.room }),
  location: zOptText(120),
  group: z.string({ error: OFFICER_MSG.group }).trim().min(1, { error: OFFICER_MSG.group, abort: true }).max(160), // a CourtGroup name
  station: zText(80).optional(), // a CourtStation name; left out → the first station
  sortOrder: zInt.optional(), active: zBool.optional(),
});
const photoUpload = upload({ folder: 'judges', kind: 'image' }).single('photo');

/** "Sh. Harpreet Singh" → "harpreet-singh": the officer's id, and how two names are compared. */
const officerKey = (name) => name.toLowerCase().replace(/^(sh|smt|ms|mr|dr)\.?\s+/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The id of the chosen station: one offered in the form, or the one the officer already has. */
async function stationId(name, currentId) {
  const s = name ? await courtStationByName(name) : await firstCourtStation();
  if (s && (s.active || s.id === currentId)) return s.id;
  throw fieldError(400, 'station', 'Choose a station from the list.');
}

/** The id of the chosen group: one offered in the form, or the one the officer already has. */
async function groupId(name, currentId) {
  const g = await courtGroupByName(name);
  if (g && (g.active || g.id === currentId)) return g.id;
  throw fieldError(400, 'group', 'Choose a group from the list.');
}

/** Refuse a name that is already on the list (ignoring Sh./Smt./Ms./Mr./Dr., case and punctuation). */
async function notListedYet(name, exceptId) {
  const key = officerKey(name);
  if (!key) return;
  const others = await prisma.judicialOfficer.findMany({ where: { active: true, ...(exceptId && { NOT: { id: exceptId } }) }, select: { name: true, designation: true } });
  const same = others.find((o) => officerKey(o.name) === key);
  if (same) throw fieldError(409, 'name', `${same.name} (${same.designation}) is already in the list.`);
}

/** Runs a save; if it fails, the photo just uploaded with it is deleted, so no stray files are left. */
async function keepPhotoOnlyIfSaved(req, save) {
  try {
    return await save();
  } catch (err) {
    if (req.file) await fs.unlink(req.file.path).catch(() => {});
    throw err;
  }
}

router.post('/', edit, photoUpload, async (req, res) => {
  const o = await keepPhotoOnlyIfSaved(req, async () => {
    const { station, group, ...b } = parse(officerSchema, req.body);
    b.groupId = await groupId(group);
    b.stationId = await stationId(station);
    await notListedYet(b.name);
    let id = officerKey(b.name) || 'officer';
    if (await prisma.judicialOfficer.findUnique({ where: { id } })) id = `${id}-${Date.now().toString(36)}`;
    return prisma.judicialOfficer.create({ data: { ...b, id, photo: req.file ? fileUrl(req.file, 'judges') : null }, include: withLinks });
  });
  await logActivity(req, { module: 'Courts', action: 'Added judicial officer', detail: `${o.name}, ${o.designation}` });
  res.status(201).json(officerOut(o));
});

router.patch('/:id', edit, photoUpload, async (req, res) => {
  let oldPhoto;
  const o = await keepPhotoOnlyIfSaved(req, async () => {
    const old = await prisma.judicialOfficer.findUnique({ where: { id: req.params.id } });
    if (!old) throw notFound('Judicial officer');
    oldPhoto = old.photo;
    const raw = parse(officerSchema.partial(), req.body);
    // Only touch fields that were sent (omitted optional fields would otherwise become null / the default station).
    const { station, group, ...b } = Object.fromEntries(Object.entries(raw).filter(([k]) => Object.hasOwn(req.body ?? {}, k)));
    if (group !== undefined) b.groupId = await groupId(group, old.groupId);
    if (station !== undefined) b.stationId = await stationId(station, old.stationId);
    if (b.name !== undefined && officerKey(b.name) !== officerKey(old.name)) await notListedYet(b.name, old.id);
    return prisma.judicialOfficer.update({ where: { id: old.id }, data: { ...b, photo: req.file ? fileUrl(req.file, 'judges') : undefined }, include: withLinks });
  });
  if (req.file) removePublicFile(oldPhoto); // the new photo is saved, so the old one can go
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
