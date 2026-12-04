// Notices & resolutions. Public list + admin publishing, with optional WhatsApp broadcast.
import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { can } from '../config/permissions.js';
import { HttpError, ilike, notFound, paging, parse, zBool, zOptDate, zText } from '../lib/http.js';
import { istDateTime, toDate, today, ymd } from '../lib/dates.js';
import { prisma } from '../lib/prisma.js';
import { requirePermission } from '../middleware/auth.js';
import { fileUrl, removePublicFile, upload } from '../middleware/upload.js';
import { logActivity } from '../services/activity.js';
import { AUDIENCES, countAudience, startBroadcast, whatsappConfigured } from '../services/whatsapp.js';

const router = Router();

export const NOTICE_TAGS = ['Resolution', 'General Body', 'Courts', 'Welfare', 'Library', 'Elections', 'Holiday', 'Events', 'General'];

const sentVia = (n) => [n.viaWhatsApp && 'WhatsApp', n.onWebsite && 'Website'].filter(Boolean).join(' + ');

export const noticeOut = (n) => ({
  id: n.id,
  no: n.number,
  date: ymd(n.date),
  tag: n.tag,
  title: n.title,
  body: n.body,
  attachment: n.attachmentUrl,
  sentVia: sentVia(n),
  onWebsite: n.onWebsite,
  viaWhatsApp: n.viaWhatsApp,
  reach: n.reach,
  postedBy: n.createdBy?.name,
  broadcasts: n.broadcasts?.map((b) => ({
    id: b.id, at: istDateTime(b.createdAt), audience: b.audience, recipients: b.recipients, sent: b.sent, failed: b.failed, status: b.status, error: b.error,
  })),
});

/** Public: ?tag= &q= &year= &page= — admins add ?all=1 to include WhatsApp-only notices. */
router.get('/', async (req, res) => {
  const { tag, q, year, all } = req.query;
  const admin = all && req.user && can(req.user.role, 'notices.post');
  const where = admin ? {} : { onWebsite: true };
  if (tag) where.tag = tag;
  if (q) where.OR = [{ title: ilike(q) }, { body: ilike(q) }, { number: ilike(q) }];
  if (/^\d{4}$/.test(year ?? '')) where.date = { gte: toDate(`${year}-01-01`), lte: toDate(`${year}-12-31`) };
  const { skip, take, wrap } = paging(req.query, { defaultSize: 20 });
  const [rows, total] = await Promise.all([
    prisma.notice.findMany({
      where, orderBy: [{ date: 'desc' }, { number: 'desc' }], skip, take,
      // Admin list (?all=1) also carries the latest WhatsApp broadcast for the status column.
      include: { createdBy: { select: { name: true } }, ...(admin && { broadcasts: { orderBy: { createdAt: 'desc' }, take: 1 } }) },
    }),
    prisma.notice.count({ where }),
  ]);
  res.json({ ...wrap(rows.map(noticeOut), total), tags: NOTICE_TAGS });
});

/** For the "Send WhatsApp / Notice" composer: audiences with member counts. */
router.get('/audiences', requirePermission('notices.post'), async (_req, res) => {
  const list = await Promise.all(Object.entries(AUDIENCES).map(async ([id, label]) => ({ id, label, count: await countAudience(id) })));
  res.json({ whatsappLive: whatsappConfigured(), audiences: list });
});

const BROADCAST_STATUS = { QUEUED: 'Queued', SENDING: 'Sending', SENT: 'Sent', PARTIAL: 'Partly sent', FAILED: 'Failed', DRY_RUN: 'Not sent (WhatsApp not set up)' };
// [header, key, Excel width, type for the PDF]
const WHATSAPP_COLUMNS = [
  ['Sent on', 'at', 17], ['Notice No', 'number', 20], ['Notice / message', 'title', 46], ['Sent to', 'audience', 26],
  ['Members', 'recipients', 10, 'number'], ['Sent', 'sent', 9, 'number'], ['Failed', 'failed', 9, 'number'], ['Status', 'status', 26], ['Last error', 'error', 40],
];

/**
 * WhatsApp report (Admin → Reports): every WhatsApp broadcast, newest first — the notice, who it
 * went to, and how many messages were sent and failed (delivery and read receipts are not
 * recorded). Excel, or ?format=json for the printable PDF.
 */
router.get('/whatsapp-report', requirePermission('notices.post'), async (req, res) => {
  const list = await prisma.whatsAppBroadcast.findMany({ orderBy: { createdAt: 'desc' }, include: { notice: { select: { number: true, title: true } } } });
  const rows = list.map((b) => ({
    at: istDateTime(b.createdAt), number: b.notice?.number ?? '', title: b.notice?.title ?? b.message, audience: AUDIENCES[b.audience] ?? b.audience,
    recipients: b.recipients, sent: b.sent, failed: b.failed, status: BROADCAST_STATUS[b.status] ?? b.status, error: b.error ?? '',
  }));
  const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
  const totals = rows.length ? [{ title: 'Total', recipients: sum('recipients'), sent: sum('sent'), failed: sum('failed') }] : [];
  if (req.query.format === 'json') {
    await logActivity(req, { module: 'Notices', action: 'Exported PDF', detail: `WhatsApp report — ${rows.length} broadcasts` });
    return res.json({ columns: WHATSAPP_COLUMNS.map(([header, key, , type]) => ({ header, key, type })), rows, totals });
  }
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('WhatsApp');
  ws.columns = WHATSAPP_COLUMNS.map(([header, key, width]) => ({ header, key, width }));
  ws.getRow(1).font = { bold: true };
  rows.forEach((r) => ws.addRow(r));
  totals.forEach((t) => { ws.addRow(t).font = { bold: true }; });
  await logActivity(req, { module: 'Notices', action: 'Exported Excel', detail: `WhatsApp report — ${rows.length} broadcasts` });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="dba-whatsapp-report-${today()}.xlsx"`);
  res.send(Buffer.from(await wb.xlsx.writeBuffer()));
});

router.get('/:id', async (req, res) => {
  const n = await prisma.notice.findFirst({
    where: { OR: [{ id: req.params.id }, { number: req.params.id }] },
    include: { createdBy: { select: { name: true } }, broadcasts: { orderBy: { createdAt: 'desc' } } },
  });
  if (!n || (!n.onWebsite && !(req.user && can(req.user.role, 'notices.post')))) throw notFound('Notice');
  if (!(req.user && can(req.user.role, 'notices.post'))) delete n.broadcasts;
  res.json(noticeOut(n));
});

const noticeSchema = z.object({
  tag: z.enum(NOTICE_TAGS),
  title: zText(200),
  body: zText(10000),
  date: zOptDate,
  onWebsite: zBool.default(true),
  viaWhatsApp: zBool.default(false),
  audience: z.enum(Object.keys(AUDIENCES)).default('all'),
});

async function nextNumber(tag, date) {
  const prefix = `${tag === 'Resolution' ? 'DBA/RES' : 'DBA/SAS'}/${date.slice(0, 4)}/`;
  const last = await prisma.notice.findFirst({ where: { number: { startsWith: prefix } }, orderBy: { number: 'desc' }, select: { number: true } });
  const n = last ? Number.parseInt(last.number.slice(prefix.length), 10) + 1 : 1;
  return `${prefix}${String(n).padStart(3, '0')}`;
}

function checkRights(user, b) {
  if (b.tag === 'Resolution' && !can(user.role, 'notices.resolution')) throw new HttpError(403, 'Only the Secretary or President can post resolutions.');
  if (b.viaWhatsApp && !can(user.role, 'whatsapp.send')) throw new HttpError(403, 'Only the Secretary or President can send WhatsApp messages.');
}

const pdfUpload = upload({ folder: 'notices', kind: 'pdf' }).single('attachment');

/** Multipart (optional "attachment" PDF) or JSON. */
router.post('/', requirePermission('notices.post'), pdfUpload, async (req, res) => {
  const b = parse(noticeSchema, req.body);
  checkRights(req.user, b);
  if (!b.onWebsite && !b.viaWhatsApp) throw new HttpError(400, 'Choose the website, WhatsApp, or both.');
  const date = b.date ?? today();

  let notice;
  for (let attempt = 0; !notice; attempt += 1) {
    try {
      notice = await prisma.notice.create({
        data: {
          number: await nextNumber(b.tag, date),
          date: toDate(date), tag: b.tag, title: b.title, body: b.body,
          onWebsite: b.onWebsite, viaWhatsApp: b.viaWhatsApp,
          attachmentUrl: req.file ? fileUrl(req.file, 'notices') : null,
          createdById: req.user.id,
        },
      });
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002' && attempt < 3)) throw err;
    }
  }

  let broadcast = null;
  if (b.viaWhatsApp) {
    broadcast = await startBroadcast({ notice, audience: b.audience, message: b.title });
    notice = await prisma.notice.update({ where: { id: notice.id }, data: { reach: broadcast.recipients } });
  }
  await logActivity(req, {
    module: 'Notices',
    action: b.tag === 'Resolution' ? 'Posted resolution' : b.viaWhatsApp ? 'Sent WhatsApp' : 'Posted notice',
    detail: `${notice.number} — ${notice.title}${broadcast ? ` (WhatsApp to ${broadcast.recipients} members${broadcast.status === 'DRY_RUN' ? ', dry run' : ''})` : ''}`,
  });
  res.status(201).json({ ...noticeOut(notice), broadcast });
});

router.patch('/:id', requirePermission('notices.post'), pdfUpload, async (req, res) => {
  const existing = await prisma.notice.findUnique({ where: { id: req.params.id } });
  if (!existing) throw notFound('Notice');
  const b = parse(noticeSchema.partial().omit({ viaWhatsApp: true, audience: true }), req.body);
  if ((b.tag ?? existing.tag) === 'Resolution' && !can(req.user.role, 'notices.resolution')) throw new HttpError(403, 'Only the Secretary or President can edit resolutions.');
  if (req.file) removePublicFile(existing.attachmentUrl);
  const n = await prisma.notice.update({
    where: { id: existing.id },
    data: {
      tag: b.tag, title: b.title, body: b.body, onWebsite: b.onWebsite,
      date: b.date ? toDate(b.date) : undefined,
      attachmentUrl: req.file ? fileUrl(req.file, 'notices') : undefined,
    },
  });
  await logActivity(req, { module: 'Notices', action: 'Edited notice', detail: `${n.number} — ${n.title}` });
  res.json(noticeOut(n));
});

/** Send (or re-send) an existing notice on WhatsApp. */
router.post('/:id/whatsapp', requirePermission('whatsapp.send'), async (req, res) => {
  const { audience } = parse(z.object({ audience: z.enum(Object.keys(AUDIENCES)).default('all') }), req.body ?? {});
  const notice = await prisma.notice.findUnique({ where: { id: req.params.id } });
  if (!notice) throw notFound('Notice');
  const broadcast = await startBroadcast({ notice, audience, message: notice.title });
  await prisma.notice.update({ where: { id: notice.id }, data: { viaWhatsApp: true, reach: { increment: broadcast.recipients } } });
  await logActivity(req, { module: 'Notices', action: 'Sent WhatsApp', detail: `${notice.number} to ${broadcast.recipients} members (${AUDIENCES[audience]})` });
  res.json(broadcast);
});

router.delete('/:id', requirePermission('notices.post'), async (req, res) => {
  const n = await prisma.notice.findUnique({ where: { id: req.params.id } });
  if (!n) throw notFound('Notice');
  if (n.tag === 'Resolution' && !can(req.user.role, 'notices.resolution')) throw new HttpError(403, 'Only the Secretary or President can delete resolutions.');
  await prisma.notice.delete({ where: { id: n.id } });
  removePublicFile(n.attachmentUrl);
  await logActivity(req, { module: 'Notices', action: 'Deleted notice', detail: `${n.number} — ${n.title}` });
  res.json({ ok: true });
});

export default router;
