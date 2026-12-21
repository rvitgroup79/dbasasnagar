// Public website content with admin editing: events, gallery, holidays,
// Lok Adalat, forms, page content, settings and the contact form.
import fs from 'node:fs/promises';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { HttpError, ilike, notFound, paging, parse, zBool, zDate, zInt, zOptDate, zOptText, zText } from '../lib/http.js';
import { istDateTime, isDateString, toDate, today, ymd } from '../lib/dates.js';
import { prisma } from '../lib/prisma.js';
import { titleAfter } from '../lib/members.js';
import { can } from '../config/permissions.js';
import { requirePermission } from '../middleware/auth.js';
import { fileUrl, removePublicFile, upload } from '../middleware/upload.js';
import { logActivity } from '../services/activity.js';
import { mailEnabled, sendMail } from '../services/mail.js';
import { channelUrl } from '../services/channel.js';
import { contactReplyEmail } from '../services/emailTemplates.js';
import { officeDetails } from '../services/memberMail.js';
import { DEFAULT_POLICIES } from '../config/policies.js';
import { verifyRecaptcha } from '../services/recaptcha.js';
import { planOut, upiSettings } from '../services/payments.js';
import { pushEvent } from '../services/push.js';
import { listPracticeAreas } from '../services/practiceAreas.js';
import { listCourts } from '../services/courts.js';
import { holidayTemplate, parseHolidayRows, readSheet } from '../services/excel.js';
import { formCategoryByName, listFormCategories } from '../services/formCategories.js';

const router = Router();
const editCalendar = requirePermission('calendar.edit');
// PATCH: keep only the fields the client actually sent (optional text fields
// otherwise parse to null and would wipe the stored value).
const sentOnly = (b, body) => Object.fromEntries(Object.entries(b).filter(([k]) => body && Object.hasOwn(body, k)));
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const dmy = (s) => s.split('-').reverse().join('/');
const fieldError = (status, field, message) => new HttpError(status, 'Please correct the details below.', [{ field, message }]);
// Rules shared by the admin forms (their pages show the same messages under each field).
const zOptMax = (max) => z.string().trim().max(max, { error: `Use at most ${max} characters.` }).optional().nullable().transform((v) => v || null);
/** A required title: with a letter or number, at most `max` characters; runs of spaces become one. */
const zTitle = (max, msg) => z.string({ error: msg }).trim().min(1, { error: msg, abort: true })
  .max(max, { error: `Use at most ${max} characters.` })
  .refine((s) => /[\p{L}\p{N}]/u.test(s), { error: msg })
  .transform((s) => s.replace(/\s+/g, ' '));
/** Run a save that came with an uploaded file; if it fails (e.g. a field problem), the new file is removed again. */
async function keepUploadOnlyIfSaved(req, folder, save) {
  try {
    return await save();
  } catch (err) {
    if (req.file) removePublicFile(fileUrl(req.file, folder));
    throw err;
  }
}

// ── Events (News & events) ───────────────────────────────────

const eventOut = (e) => ({
  id: e.id, date: ymd(e.date), title: e.title, place: e.place, kind: e.kind, cover: e.cover,
  summary: e.summary, body: e.body, published: e.published, upcoming: ymd(e.date) >= today(),
});

router.get('/events', async (req, res) => {
  // Drafts (published: false) only for people who edit events.
  const where = req.query.all && req.user && can(req.user.role, 'calendar.edit') ? {} : { published: true };
  if (req.query.when === 'upcoming') where.date = { gte: toDate(today()) };
  if (req.query.when === 'past') where.date = { lt: toDate(today()) };
  const rows = await prisma.event.findMany({ where, orderBy: { date: req.query.when === 'upcoming' ? 'asc' : 'desc' } });
  res.json(rows.map(eventOut));
});

router.get('/events/:id', async (req, res) => {
  const e = await prisma.event.findUnique({ where: { id: req.params.id } });
  if (!e || (!e.published && !(req.user && can(req.user.role, 'calendar.edit')))) throw notFound('Event');
  res.json(eventOut(e));
});

// The same rules (and messages) as the news / event drawer (frontend EventsAdmin.jsx).
const EVENT_TITLE_MSG = 'Enter the title, e.g. Lecture on new criminal laws.';
const eventSchema = z.object({
  date: z.string({ error: 'Choose the date.' }).min(1, { error: 'Choose the date.', abort: true })
    .refine(isDateString, { error: 'Enter a real date as dd/mm/yyyy, e.g. 15/12/2026.' }),
  title: zTitle(160, EVENT_TITLE_MSG),
  place: zOptMax(160),
  kind: zOptMax(40),
  summary: zOptMax(500),
  // JSON array of paragraphs, or one text block split on blank lines.
  body: z.union([z.array(z.string()), z.string()]).optional()
    .transform((v) => (v === undefined ? undefined : Array.isArray(v) ? v : v.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean))),
  published: zBool.optional(),
  cover: zOptText(300),
});
const coverUpload = upload({ folder: 'events', kind: 'image' }).single('cover');

/** One entry per title per day (case and extra spaces ignored), so the same news is not listed twice. */
async function eventFree(title, date, exceptId) {
  const same = await prisma.event.findFirst({ where: { title: { equals: title, mode: 'insensitive' }, date: toDate(date), ...(exceptId && { NOT: { id: exceptId } }) } });
  if (same) throw fieldError(409, 'title', `“${same.title}” on ${dmy(date)} is already listed. Change the title or the date, or edit that one.`);
}

router.post('/events', editCalendar, coverUpload, async (req, res) => {
  const e = await keepUploadOnlyIfSaved(req, 'events', async () => {
    const b = parse(eventSchema, req.body);
    await eventFree(b.title, b.date);
    let id = slugify(`${b.title}-${b.date.slice(0, 4)}`);
    if (await prisma.event.findUnique({ where: { id } })) id = `${id}-${Date.now().toString(36)}`;
    return prisma.event.create({
      data: { ...b, id, date: toDate(b.date), body: b.body ?? [], cover: req.file ? fileUrl(req.file, 'events') : b.cover },
    });
  });
  await logActivity(req, { module: 'Events', action: 'Added event', detail: `${e.title} (${ymd(e.date)})` });
  pushEvent(req, e);
  res.status(201).json(eventOut(e));
});

router.patch('/events/:id', editCalendar, coverUpload, async (req, res) => {
  const { old, e } = await keepUploadOnlyIfSaved(req, 'events', async () => {
    const before = await prisma.event.findUnique({ where: { id: req.params.id } });
    if (!before) throw notFound('Event');
    const b = sentOnly(parse(eventSchema.partial(), req.body), req.body);
    if (b.title || b.date) await eventFree(b.title ?? before.title, b.date ?? ymd(before.date), before.id);
    const after = await prisma.event.update({
      where: { id: before.id },
      data: { ...b, date: b.date ? toDate(b.date) : undefined, cover: req.file ? fileUrl(req.file, 'events') : b.cover },
    });
    return { old: before, e: after };
  });
  if (req.file) removePublicFile(old.cover); // the old cover goes only once the new one is saved
  await logActivity(req, { module: 'Events', action: 'Edited event', detail: e.title });
  pushEvent(req, e); // only if this put it on the website for the first time
  res.json(eventOut(e));
});

router.delete('/events/:id', editCalendar, async (req, res) => {
  const e = await prisma.event.delete({ where: { id: req.params.id } });
  removePublicFile(e.cover);
  await logActivity(req, { module: 'Events', action: 'Deleted event', detail: e.title });
  res.json({ ok: true });
});

// ── Ads & promotions ─────────────────────────────────────────
// Shown on the home page from the start date to the end date (both included), while active.

const editPromotions = requirePermission('content.edit');
const promoUpload = upload({ folder: 'promotions', kind: 'image' }).single('image');
const PROMO_TITLE_MSG = 'Enter the title, e.g. Free health check-up camp.';
const zPromoDate = (msg) => z.string({ error: msg }).min(1, { error: msg, abort: true })
  .refine(isDateString, { error: 'Enter a real date as dd/mm/yyyy, e.g. 15/12/2026.' });
const promotionSchema = z.object({
  title: zTitle(120, PROMO_TITLE_MSG),
  message: zOptMax(600),
  startDate: zPromoDate('Choose the start date.'),
  endDate: zPromoDate('Choose the end date.'),
  active: zBool.optional(),
  removeImage: zBool.optional(),
});
function checkPromoDates(start, end) {
  if (start && end && end < start) throw fieldError(400, 'endDate', 'The end date can’t be before the start date.');
}
const promotionOut = (p) => {
  const start = ymd(p.startDate);
  const end = ymd(p.endDate);
  const now = today();
  const state = !p.active ? 'inactive' : now < start ? 'scheduled' : now > end ? 'ended' : 'live';
  return { id: p.id, title: p.title, message: p.message, image: p.image, startDate: start, endDate: end, active: p.active, state };
};

/** The ads to show today. ?all=1 (Website Content permission): every ad, for the admin page. */
router.get('/promotions', async (req, res) => {
  if (req.query.all) {
    if (!req.user || !can(req.user.role, 'content.edit')) throw new HttpError(403, 'You don’t have access to this.');
    const rows = await prisma.promotion.findMany({ orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }] });
    return res.json(rows.map(promotionOut));
  }
  const day = toDate(today());
  const rows = await prisma.promotion.findMany({
    where: { active: true, startDate: { lte: day }, endDate: { gte: day } },
    orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
  });
  res.json(rows.map(promotionOut));
});

router.post('/promotions', editPromotions, promoUpload, async (req, res) => {
  const p = await keepUploadOnlyIfSaved(req, 'promotions', async () => {
    const { removeImage, ...b } = parse(promotionSchema, req.body);
    checkPromoDates(b.startDate, b.endDate);
    return prisma.promotion.create({
      data: { ...b, active: b.active ?? true, startDate: toDate(b.startDate), endDate: toDate(b.endDate), image: req.file ? fileUrl(req.file, 'promotions') : null },
    });
  });
  await logActivity(req, { module: 'Ads & Promotions', action: 'Added ad', detail: `${p.title} (${ymd(p.startDate)} to ${ymd(p.endDate)})` });
  res.status(201).json(promotionOut(p));
});

router.patch('/promotions/:id', editPromotions, promoUpload, async (req, res) => {
  const { old, p } = await keepUploadOnlyIfSaved(req, 'promotions', async () => {
    const before = await prisma.promotion.findUnique({ where: { id: req.params.id } });
    if (!before) throw notFound('Ad');
    const { removeImage, ...b } = sentOnly(parse(promotionSchema.partial(), req.body), req.body);
    checkPromoDates(b.startDate ?? ymd(before.startDate), b.endDate ?? ymd(before.endDate));
    const image = req.file ? fileUrl(req.file, 'promotions') : removeImage ? null : undefined;
    const after = await prisma.promotion.update({
      where: { id: before.id },
      data: { ...b, startDate: b.startDate ? toDate(b.startDate) : undefined, endDate: b.endDate ? toDate(b.endDate) : undefined, image },
    });
    return { old: before, p: after };
  });
  if (old.image && old.image !== p.image) removePublicFile(old.image); // the old image goes only once the change is saved
  await logActivity(req, { module: 'Ads & Promotions', action: 'Edited ad', detail: p.title });
  res.json(promotionOut(p));
});

router.delete('/promotions/:id', editPromotions, async (req, res) => {
  const p = await prisma.promotion.delete({ where: { id: req.params.id } }).catch(() => null);
  if (!p) throw notFound('Ad');
  removePublicFile(p.image);
  await logActivity(req, { module: 'Ads & Promotions', action: 'Deleted ad', detail: p.title });
  res.json({ ok: true });
});

// ── Gallery ──────────────────────────────────────────────────

const albumOut = (a) => ({
  id: a.id, title: a.title, date: a.date, cover: a.cover ?? a.photos?.[0]?.src ?? null, credit: a.credit,
  count: a.photos?.length ?? a._count?.photos ?? 0,
  photos: a.photos?.map((p) => ({ id: p.id, src: p.src, title: p.title })),
});

router.get('/gallery', async (_req, res) => {
  const rows = await prisma.galleryAlbum.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }], include: { photos: { orderBy: { sortOrder: 'asc' } } } });
  res.json(rows.map(albumOut));
});

router.get('/gallery/:id', async (req, res) => {
  const a = await prisma.galleryAlbum.findUnique({ where: { id: req.params.id }, include: { photos: { orderBy: { sortOrder: 'asc' } } } });
  if (!a) throw notFound('Album');
  res.json(albumOut(a));
});

// The same rules (and messages) as the album drawer (frontend GalleryAdmin.jsx).
const ALBUM_NAME_MSG = 'Enter the album name, e.g. Republic Day 2027.';
const albumSchema = z.object({ title: zTitle(160, ALBUM_NAME_MSG), date: zOptMax(20), credit: zOptMax(300), sortOrder: zInt.optional() });

/** One album per name (case and extra spaces ignored), so the gallery has no look-alike albums. */
async function albumNameFree(title, exceptId) {
  const same = await prisma.galleryAlbum.findFirst({ where: { title: { equals: title, mode: 'insensitive' }, ...(exceptId && { NOT: { id: exceptId } }) } });
  if (same) {
    throw fieldError(409, 'title', `There is already an album called “${same.title}”. Choose another name, or open that album to add photos.`);
  }
}

router.post('/gallery', editCalendar, async (req, res) => {
  const b = parse(albumSchema, req.body);
  await albumNameFree(b.title);
  let id = slugify(b.title) || 'album'; // a name with no a–z/0–9 (e.g. in Punjabi) still gets a usable id
  if (await prisma.galleryAlbum.findUnique({ where: { id } })) id = `${id}-${Date.now().toString(36)}`;
  const a = await prisma.galleryAlbum.create({ data: { ...b, id }, include: { photos: true } });
  await logActivity(req, { module: 'Gallery', action: 'Added album', detail: a.title });
  res.status(201).json(albumOut(a));
});

router.patch('/gallery/:id', editCalendar, async (req, res) => {
  const b = sentOnly(parse(albumSchema.partial().extend({ cover: zOptText(300) }), req.body), req.body);
  if (!(await prisma.galleryAlbum.findUnique({ where: { id: req.params.id } }))) throw notFound('Album');
  if (b.title) await albumNameFree(b.title, req.params.id);
  const a = await prisma.galleryAlbum.update({ where: { id: req.params.id }, data: b, include: { photos: { orderBy: { sortOrder: 'asc' } } } });
  await logActivity(req, { module: 'Gallery', action: 'Edited album', detail: a.title });
  res.json(albumOut(a));
});

router.delete('/gallery/:id', editCalendar, async (req, res) => {
  const a = await prisma.galleryAlbum.findUnique({ where: { id: req.params.id }, include: { photos: true } });
  if (!a) throw notFound('Album');
  await prisma.galleryAlbum.delete({ where: { id: a.id } });
  a.photos.forEach((p) => removePublicFile(p.src));
  await logActivity(req, { module: 'Gallery', action: 'Deleted album', detail: a.title });
  res.json({ ok: true });
});

/** Multipart: up to 20 "photos" files; optional "titles" (JSON array, same order). */
router.post('/gallery/:id/photos', editCalendar, upload({ folder: 'gallery', kind: 'image' }).array('photos', 20), async (req, res) => {
  const album = await prisma.galleryAlbum.findUnique({ where: { id: req.params.id }, include: { _count: { select: { photos: true } } } });
  if (!album) throw notFound('Album');
  if (!req.files?.length) throw new HttpError(400, 'Choose at least one photo.');
  let titles = [];
  try { titles = JSON.parse(req.body.titles || '[]'); } catch { /* titles are optional */ }
  await prisma.galleryPhoto.createMany({
    data: req.files.map((f, i) => ({ albumId: album.id, src: fileUrl(f, 'gallery'), title: titles[i] || null, sortOrder: album._count.photos + i })),
  });
  if (!album.cover) await prisma.galleryAlbum.update({ where: { id: album.id }, data: { cover: fileUrl(req.files[0], 'gallery') } });
  await logActivity(req, { module: 'Gallery', action: 'Uploaded photos', detail: `${req.files.length} photo(s) to ${album.title}` });
  const a = await prisma.galleryAlbum.findUnique({ where: { id: album.id }, include: { photos: { orderBy: { sortOrder: 'asc' } } } });
  res.status(201).json(albumOut(a));
});

/** Edit a photo's caption. */
router.patch('/gallery/:id/photos/:photoId', editCalendar, async (req, res) => {
  const { title } = parse(z.object({ title: zOptText(200) }), req.body);
  const p = await prisma.galleryPhoto.findFirst({ where: { id: req.params.photoId, albumId: req.params.id } });
  if (!p) throw notFound('Photo');
  const u = await prisma.galleryPhoto.update({ where: { id: p.id }, data: { title } });
  res.json({ id: u.id, src: u.src, title: u.title });
});

router.delete('/gallery/:id/photos/:photoId', editCalendar, async (req, res) => {
  const p = await prisma.galleryPhoto.findFirst({ where: { id: req.params.photoId, albumId: req.params.id } });
  if (!p) throw notFound('Photo');
  await prisma.galleryPhoto.delete({ where: { id: p.id } });
  removePublicFile(p.src);
  // If this was the album cover, fall back to the next photo (or none).
  const album = await prisma.galleryAlbum.findUnique({ where: { id: p.albumId }, include: { photos: { orderBy: { sortOrder: 'asc' }, take: 1 } } });
  if (album && album.cover === p.src) await prisma.galleryAlbum.update({ where: { id: album.id }, data: { cover: album.photos[0]?.src ?? null } });
  res.json({ ok: true });
});

// ── Holidays & Lok Adalat ────────────────────────────────────

const holidayOut = (h) => ({ id: h.id, date: ymd(h.date), end: ymd(h.endDate), name: h.name, type: h.type });

/** ?year=2026 or ?from=&to=; ?upcoming=5 for the homepage box. */
router.get('/holidays', async (req, res) => {
  const { year, upcoming } = req.query;
  const where = {};
  if (/^\d{4}$/.test(year ?? '')) where.date = { gte: toDate(`${year}-01-01`), lte: toDate(`${year}-12-31`) };
  if (upcoming) where.OR = [{ date: { gte: toDate(today()) } }, { endDate: { gte: toDate(today()) } }];
  const rows = await prisma.holiday.findMany({ where, orderBy: { date: 'asc' }, take: upcoming ? Math.min(Number(upcoming) || 5, 50) : undefined });
  res.json(rows.map(holidayOut));
});

const holidaySchema = z.object({
  date: zDate, end: zOptDate, name: zText(160), type: z.enum(['gazetted', 'court', 'vacation', 'association']),
});

router.post('/holidays', editCalendar, async (req, res) => {
  const b = parse(holidaySchema, req.body);
  const h = await prisma.holiday.create({ data: { date: toDate(b.date), endDate: b.end ? toDate(b.end) : null, name: b.name, type: b.type } });
  await logActivity(req, { module: 'Holidays', action: 'Added holiday', detail: `${h.name} — ${ymd(h.date)}` });
  res.status(201).json(holidayOut(h));
});

router.patch('/holidays/:id', editCalendar, async (req, res) => {
  const b = sentOnly(parse(holidaySchema.partial(), req.body), req.body);
  const h = await prisma.holiday.update({
    where: { id: req.params.id },
    data: { name: b.name, type: b.type, date: b.date ? toDate(b.date) : undefined, endDate: b.end === undefined ? undefined : b.end ? toDate(b.end) : null },
  });
  await logActivity(req, { module: 'Holidays', action: 'Edited holiday', detail: `${h.name} — ${ymd(h.date)}` });
  res.json(holidayOut(h));
});

router.delete('/holidays/:id', editCalendar, async (req, res) => {
  const h = await prisma.holiday.delete({ where: { id: req.params.id } });
  await logActivity(req, { module: 'Holidays', action: 'Deleted holiday', detail: `${h.name} — ${ymd(h.date)}` });
  res.json({ ok: true });
});

// Import the High Court's yearly list from Excel / CSV (Admin → Court Holidays → Import High Court list).
const sameHoliday = (date, name) => `${date}|${name.trim().toLowerCase().replace(/\s+/g, ' ')}`;

router.get('/holidays/import/template', editCalendar, async (_req, res) => {
  const year = Number(today().slice(0, 4)) + 1; // the list is usually published for the coming year
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="dba-holidays-template-${year}.xlsx"`);
  res.send(Buffer.from(await holidayTemplate(year)));
});

/**
 * ?dryRun=1 only checks the sheet. Rows with problems are reported and not imported; holidays
 * already in the calendar (same date and name) and rows repeated in the sheet are skipped.
 * → { dryRun, created, rows: [{ row, date, end, name, type, sameDay }], skipped, errors }
 */
router.post('/holidays/import', editCalendar, upload({ kind: 'sheet', memory: true }).single('file'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Choose the Excel file.');
  const { holidays, errors } = parseHolidayRows(await readSheet(req.file.buffer, req.file.originalname), Number(today().slice(0, 4)));
  const dryRun = req.query.dryRun === '1';
  const existing = holidays.length
    ? await prisma.holiday.findMany({ where: { date: { in: [...new Set(holidays.map((h) => h.date))].map(toDate) } }, select: { date: true, name: true } })
    : [];
  const onDay = new Map(); // date → names already in the calendar
  for (const h of existing) onDay.set(ymd(h.date), [...(onDay.get(ymd(h.date)) ?? []), h.name]);
  const firstRow = new Map(); // same date and name → the row it was first seen on
  const rows = [];
  const skipped = [];
  for (const h of holidays) {
    const key = sameHoliday(h.date, h.name);
    const sameDay = onDay.get(h.date) ?? [];
    if (sameDay.some((n) => sameHoliday(h.date, n) === key)) skipped.push({ row: h.row, date: h.date, name: h.name, reason: 'already in the calendar' });
    else if (firstRow.has(key)) skipped.push({ row: h.row, date: h.date, name: h.name, reason: `same as row ${firstRow.get(key)}` });
    else {
      firstRow.set(key, h.row);
      rows.push({ ...h, sameDay }); // sameDay: other holidays already on that date, for the preview
    }
  }
  if (!dryRun && rows.length) {
    await prisma.holiday.createMany({ data: rows.map((h) => ({ date: toDate(h.date), endDate: h.end ? toDate(h.end) : null, name: h.name, type: h.type })) });
    await logActivity(req, { module: 'Holidays', action: 'Imported holidays', detail: `${req.file.originalname} — ${rows.length} added, ${skipped.length} skipped${errors.length ? `, ${errors.length} rows with problems` : ''}` });
  }
  res.json({ dryRun, created: rows.length, rows, skipped, errors });
});

router.get('/lok-adalat', async (_req, res) => {
  const rows = await prisma.lokAdalat.findMany({ orderBy: { date: 'asc' } });
  res.json(rows.map((l) => ({ id: l.id, no: l.no, date: ymd(l.date) })));
});

router.post('/lok-adalat', editCalendar, async (req, res) => {
  const b = parse(z.object({ no: zText(10), date: zDate }), req.body);
  const l = await prisma.lokAdalat.create({ data: { no: b.no, date: toDate(b.date) } });
  await logActivity(req, { module: 'Lok Adalat', action: 'Added date', detail: `${l.no} — ${ymd(l.date)}` });
  res.status(201).json({ id: l.id, no: l.no, date: ymd(l.date) });
});

router.patch('/lok-adalat/:id', editCalendar, async (req, res) => {
  const b = parse(z.object({ no: zText(10).optional(), date: zDate.optional() }), req.body);
  const l = await prisma.lokAdalat.update({ where: { id: req.params.id }, data: { no: b.no, date: b.date ? toDate(b.date) : undefined } });
  await logActivity(req, { module: 'Lok Adalat', action: 'Changed date', detail: `${l.no} — ${ymd(l.date)}` });
  res.json({ id: l.id, no: l.no, date: ymd(l.date) });
});

router.delete('/lok-adalat/:id', editCalendar, async (req, res) => {
  await prisma.lokAdalat.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
});

// ── Forms (PDF downloads) ────────────────────────────────────

const kb = (n) => (n == null ? null : n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const withCategory = { category: { select: { name: true } } }; // Form.categoryId → FormCategory
const formOut = (f) => ({ id: f.id, name: f.name, category: f.category?.name ?? null, url: f.fileUrl, size: kb(f.sizeBytes), pages: f.pages, updated: ymd(f.updatedAt) });

async function pdfPages(path) {
  try {
    const text = (await fs.readFile(path)).toString('latin1');
    const n = (text.match(/\/Type\s*\/Page(?!s)/g) || []).length;
    return n || null;
  } catch {
    return null;
  }
}

router.get('/forms', async (req, res) => {
  const where = req.query.category ? { category: { name: String(req.query.category) } } : {};
  const rows = await prisma.form.findMany({ where, include: withCategory, orderBy: [{ category: { name: 'asc' } }, { name: 'asc' }] });
  res.json(rows.map(formOut));
});

const formUpload = upload({ folder: 'forms', kind: 'pdf' }).single('file');
const formSchema = z.object({ name: zText(160), category: zText(60) });

/** Categories for Admin → Forms (FormCategory table). */
router.get('/form-categories', async (_req, res) => {
  res.json({ categories: await listFormCategories() });
});

/** The id of the chosen category: one offered in Admin → Forms, or the one the form already has. */
async function formCategoryId(req, name, currentId) {
  const c = await formCategoryByName(name);
  if (c && (c.active || c.id === currentId)) return c.id;
  if (req.file) await fs.unlink(req.file.path).catch(() => {}); // the form isn't saved, so don't keep its PDF
  throw new HttpError(400, 'Please correct the details below.', [{ field: 'category', message: 'Choose a category from the list.' }]);
}

router.post('/forms', editCalendar, formUpload, async (req, res) => {
  const b = parse(formSchema, req.body);
  const categoryId = await formCategoryId(req, b.category);
  if (!req.file) throw new HttpError(400, 'Choose the PDF to upload.');
  const f = await prisma.form.create({
    data: { name: b.name, categoryId, fileUrl: fileUrl(req.file, 'forms'), sizeBytes: req.file.size, pages: await pdfPages(req.file.path) },
    include: withCategory,
  });
  await logActivity(req, { module: 'Forms', action: 'Uploaded PDF', detail: f.name });
  res.status(201).json(formOut(f));
});

router.patch('/forms/:id', editCalendar, formUpload, async (req, res) => {
  const old = await prisma.form.findUnique({ where: { id: req.params.id } });
  if (!old) throw notFound('Form');
  const b = parse(formSchema.partial(), req.body);
  const { category, ...data } = sentOnly(b, req.body);
  if (category !== undefined) data.categoryId = await formCategoryId(req, category, old.categoryId);
  if (req.file) {
    removePublicFile(old.fileUrl);
    Object.assign(data, { fileUrl: fileUrl(req.file, 'forms'), sizeBytes: req.file.size, pages: await pdfPages(req.file.path) });
  }
  const f = await prisma.form.update({ where: { id: old.id }, data, include: withCategory });
  await logActivity(req, { module: 'Forms', action: req.file ? 'Replaced PDF' : 'Edited form', detail: f.name });
  res.json(formOut(f));
});

router.delete('/forms/:id', editCalendar, async (req, res) => {
  const f = await prisma.form.delete({ where: { id: req.params.id } });
  removePublicFile(f.fileUrl);
  await logActivity(req, { module: 'Forms', action: 'Deleted form', detail: f.name });
  res.json({ ok: true });
});

// ── Page content (About, President's message, office bearers…) ─

export const CONTENT_KEYS = ['about', 'presidentMessage', 'officeBearers', 'executiveCommittee', 'pastOfficeBearers', 'ticker', 'facilities', 'rules', 'photoCredits', 'policies'];
// Blocks the website shows from built-in defaults until they are saved (npm run db:seed:policies puts them in the database).
const CONTENT_DEFAULTS = { policies: DEFAULT_POLICIES };

// "Adv" goes after a name: an office bearer saved as "Adv. Punia" is sent, and saved again, as "Punia Adv".
const withName = (x) => (x && typeof x === 'object' && !Array.isArray(x) && typeof x.name === 'string' ? { ...x, name: titleAfter(x.name) } : x);
const CONTENT_NAMES = {
  presidentMessage: withName,
  officeBearers: (list) => (Array.isArray(list) ? list.map(withName) : list),
  executiveCommittee: (list) => (Array.isArray(list) ? list.map(withName) : list),
  pastOfficeBearers: (list) => (Array.isArray(list)
    ? list.map((p) => (p && typeof p === 'object' ? { ...p, president: titleAfter(p.president), secretary: titleAfter(p.secretary) } : p))
    : list),
};
const contentOut = (key, data) => (CONTENT_NAMES[key] ? CONTENT_NAMES[key](data) : data);

/** Website policies as saved: every section needs a title and text; its link (`id`) is kept, or made from the title. */
function cleanPolicies(b) {
  if (!b || !Array.isArray(b.sections)) throw new HttpError(400, 'Send the policies as { sections: [{ title, body }], creditsIntro }.');
  if (b.sections.length > 20) throw new HttpError(400, 'Use at most 20 sections.');
  const used = new Set(['credits']); // the photo credits section's link
  const sections = b.sections.map((s, i) => {
    const title = String(s?.title ?? '').trim().replace(/\s+/g, ' ');
    const n = `Section ${i + 1}${title ? ` (“${title}”)` : ''}`;
    if (!/[\p{L}\p{N}]/u.test(title)) throw new HttpError(400, `Section ${i + 1}: enter a title.`);
    if (title.length > 120) throw new HttpError(400, `${n}: use at most 120 characters for the title.`);
    const body = (Array.isArray(s?.body) ? s.body : []).map((p) => String(p ?? '').trim()).filter(Boolean);
    if (!body.length) throw new HttpError(400, `${n}: write the text.`);
    if (body.length > 30) throw new HttpError(400, `${n}: use at most 30 paragraphs.`);
    if (body.some((p) => p.length > 3000)) throw new HttpError(400, `${n}: a paragraph can have at most 3000 characters.`);
    const base = typeof s.id === 'string' && /^[a-z0-9-]{1,60}$/.test(s.id) ? s.id : slugify(title) || 'section';
    let id = base;
    for (let k = 2; used.has(id); k++) id = `${base}-${k}`;
    used.add(id);
    return { id, title, body };
  });
  const creditsIntro = String(b.creditsIntro ?? '').trim();
  if (creditsIntro.length > 1000) throw new HttpError(400, 'Photo credits text: use at most 1000 characters.');
  return { sections, creditsIntro };
}

router.get('/content', async (_req, res) => {
  const rows = await prisma.contentBlock.findMany();
  res.json({ ...CONTENT_DEFAULTS, ...Object.fromEntries(rows.map((r) => [r.key, contentOut(r.key, r.data)])) });
});

router.get('/content/:key', async (req, res) => {
  const row = await prisma.contentBlock.findUnique({ where: { key: req.params.key } });
  if (!row && !CONTENT_DEFAULTS[req.params.key]) throw notFound('Content');
  res.json(row ? contentOut(row.key, row.data) : CONTENT_DEFAULTS[req.params.key]);
});

router.put('/content/:key', requirePermission('content.edit'), async (req, res) => {
  if (!CONTENT_KEYS.includes(req.params.key)) throw new HttpError(400, `Unknown content block. Use one of: ${CONTENT_KEYS.join(', ')}`);
  if (req.body == null || typeof req.body !== 'object') throw new HttpError(400, 'Send the content as JSON.');
  const data = req.params.key === 'policies' ? cleanPolicies(req.body) : contentOut(req.params.key, req.body);
  const row = await prisma.contentBlock.upsert({
    where: { key: req.params.key },
    update: { data },
    create: { key: req.params.key, data },
  });
  await logActivity(req, { module: 'Website content', action: 'Updated', detail: req.params.key });
  res.json(row.data);
});

/** Bar office photo for office bearers etc. Returns the URL to put in the content JSON. */
router.post('/content-images', requirePermission('content.edit'), upload({ folder: 'content', kind: 'image' }).single('image'), (req, res) => {
  if (!req.file) throw new HttpError(400, 'Choose an image.');
  res.status(201).json({ url: fileUrl(req.file, 'content') });
});

/**
 * Public settings the website needs: subscription plans, UPI details and the Bar
 * office's contact details (Site Settings → Association contact; null until saved).
 */
router.get('/settings/public', async (_req, res) => {
  const [plans, upi, office, channel] = await Promise.all([
    prisma.subscriptionPlan.findMany({ where: { active: true }, orderBy: { amount: 'asc' } }),
    upiSettings(),
    prisma.setting.findUnique({ where: { key: 'office' } }),
    channelUrl(),
  ]);
  res.json({ plans: plans.map(planOut), upi, office: office?.value ?? null, channelUrl: channel });
});

/** Practice areas for the e-Directory's filter (PracticeArea table). */
router.get('/practice-areas', async (_req, res) => {
  res.json({ areas: await listPracticeAreas() });
});

/** Courts for the e-Diary case form (Court table). */
router.get('/courts', async (_req, res) => {
  res.json({ courts: await listCourts() });
});

// ── Contact form ─────────────────────────────────────────────

const contactLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many messages. Please try again later.' } });

router.post('/contact', contactLimiter, async (req, res) => {
  const b = parse(z.object({
    name: zText(120), email: z.email().max(120).optional().or(z.literal('')), phone: zOptText(20),
    subject: zOptText(160), message: zText(5000), recaptchaToken: z.string().optional(),
  }), req.body);
  await verifyRecaptcha(b.recaptchaToken, req.ip, 'contact');
  if (!b.email && !b.phone) throw new HttpError(400, 'Please give an email or phone number so the office can reply.');
  await prisma.contactMessage.create({ data: { name: b.name, email: b.email || null, phone: b.phone, subject: b.subject, message: b.message } });
  res.status(201).json({ ok: true, message: 'Thank you. The Bar office will get back to you.' });
});

const messageOut = (m) => ({
  id: m.id, name: m.name, email: m.email, phone: m.phone, subject: m.subject, message: m.message,
  handled: m.handled, createdAt: istDateTime(m.createdAt),
});

/** Admin → Contact Messages. ?status=open|handled (default: all) &q= &page= */
router.get('/contact', requirePermission('contact.view'), async (req, res) => {
  const where = {};
  if (req.query.status === 'open') where.handled = false;
  if (req.query.status === 'handled') where.handled = true;
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q) where.OR = ['name', 'email', 'phone', 'subject', 'message'].map((f) => ({ [f]: ilike(q) }));
  const { skip, take, wrap } = paging(req.query);
  const [rows, total, byStatus] = await Promise.all([
    prisma.contactMessage.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take }),
    prisma.contactMessage.count({ where }),
    prisma.contactMessage.groupBy({ by: ['handled'], _count: true }),
  ]);
  const count = (handled) => byStatus.find((s) => s.handled === handled)?._count ?? 0;
  res.json({ ...wrap(rows.map(messageOut), total), counts: { open: count(false), handled: count(true), all: count(false) + count(true) }, emailReady: mailEnabled() });
});

/** Mark a message handled (replied to) or move it back to New. */
router.patch('/contact/:id', requirePermission('contact.view'), async (req, res) => {
  const { handled } = parse(z.object({ handled: zBool }), req.body);
  const m = await prisma.contactMessage.update({ where: { id: req.params.id }, data: { handled } });
  await logActivity(req, { module: 'Contact messages', action: handled ? 'Marked handled' : 'Marked as new', detail: `${m.name}${m.phone ? ` (${m.phone})` : ''}` });
  res.json(messageOut(m));
});

const REPLY_MSG = 'Write your reply.';
const replySchema = z.object({
  subject: zTitle(200, 'Enter a subject.'),
  message: z.string({ error: REPLY_MSG }).trim().min(1, { error: REPLY_MSG, abort: true })
    .max(5000, { error: 'Use at most 5000 characters.' })
    .refine((s) => /[\p{L}\p{N}]/u.test(s), { error: REPLY_MSG }),
  markHandled: zBool.optional(),
});

/** Reply to a message by email, from the Bar office's address (MAIL_* in .env); optionally marks it handled. */
router.post('/contact/:id/reply', requirePermission('contact.view'), async (req, res) => {
  const b = parse(replySchema, req.body);
  const m = await prisma.contactMessage.findUnique({ where: { id: req.params.id } });
  if (!m) throw notFound('Message');
  if (!m.email) throw new HttpError(400, 'This message has no email address. Reply by phone or WhatsApp.');
  if (!mailEnabled()) throw new HttpError(503, 'Email is not set up on the server (MAIL_HOST in backend/.env), so the reply cannot be sent.');
  const [day, time] = istDateTime(m.createdAt).split(' ');
  const sentOn = `${new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })} at ${time}`;
  const office = await officeDetails();
  try {
    await sendMail({ to: { name: m.name, address: m.email }, ...contactReplyEmail({ subject: b.subject, reply: b.message, original: { subject: m.subject, message: m.message, sentOn }, office }) });
  } catch (err) {
    console.error(`[mail] Reply to contact message ${m.id} not sent:`, err.message);
    throw new HttpError(502, 'The email could not be sent. Please try again; if it keeps failing, check the email settings (MAIL_* in backend/.env).');
  }
  const marked = b.markHandled && !m.handled;
  const saved = marked ? await prisma.contactMessage.update({ where: { id: m.id }, data: { handled: true } }) : m;
  await logActivity(req, { module: 'Contact messages', action: 'Replied by email', detail: `${m.name} (${m.email}) — “${b.subject}”${marked ? '; marked handled' : ''}` });
  res.json(messageOut(saved));
});

export default router;
