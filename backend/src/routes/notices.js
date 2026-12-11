// Notices & resolutions. Public list + admin publishing, sending them to members by email, and keeping
// track of posts on the WhatsApp Channel (made by hand, services/channel.js). Sending on WhatsApp through
// Meta's paid API (services/whatsapp.js) is not used: the admin screens hide it unless its keys are set.
import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { config } from '../config/env.js';
import { ROLE_LABEL, can } from '../config/permissions.js';
import { HttpError, ilike, notFound, paging, parse, zBool, zOptDate, zText } from '../lib/http.js';
import { istDateTime, toDate, today, ymd } from '../lib/dates.js';
import { prisma } from '../lib/prisma.js';
import { requirePermission } from '../middleware/auth.js';
import { fileUrl, removePublicFile, upload } from '../middleware/upload.js';
import { logActivity } from '../services/activity.js';
import { channelUrl } from '../services/channel.js';
import { mailEnabled } from '../services/mail.js';
import { startEmailBroadcast } from '../services/noticeEmail.js';
import { pushNotice } from '../services/push.js';
import { AUDIENCES, countAudience, startBroadcast, whatsappConfigured } from '../services/whatsapp.js';

const router = Router();

export const NOTICE_TAGS = ['Resolution', 'General Body', 'Courts', 'Welfare', 'Library', 'Elections', 'Holiday', 'Events', 'General'];

const sentVia = (n) => [n.viaChannel && 'WhatsApp Channel', n.viaWhatsApp && 'WhatsApp', n.viaEmail && 'Email', n.onWebsite && 'Website'].filter(Boolean).join(' + ');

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
  viaEmail: n.viaEmail,
  reach: n.reach,
  postedBy: n.createdBy?.name,
  postedByRole: ROLE_LABEL[n.createdBy?.role], // "President": the notice is signed with both
  broadcasts: n.broadcasts?.map(broadcastOut),
});

const broadcastOut = (b) => ({
  id: b.id, channel: b.channel, at: istDateTime(b.createdAt), audience: b.audience, recipients: b.recipients, sent: b.sent, failed: b.failed, status: b.status, error: b.error,
});

/** For the office only: null when it is not meant for the WhatsApp Channel, else whether and when it was posted. */
const channelOut = (n) => ({
  channel: n.viaChannel ? { posted: Boolean(n.channelPostedAt), at: n.channelPostedAt && istDateTime(n.channelPostedAt), by: n.channelPostedBy?.name ?? null } : null,
});
const withPoster = { channelPostedBy: { select: { name: true } } };

/** Public: ?tag= &q= &year= &page= — admins add ?all=1 to include notices that are not on the website. */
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
      // Admin list (?all=1) also carries the latest broadcast of each channel for the status column.
      include: { createdBy: { select: { name: true, role: true } }, ...(admin && { ...withPoster, broadcasts: { orderBy: [{ channel: 'asc' }, { createdAt: 'desc' }], distinct: ['channel'] } }) },
    }),
    prisma.notice.count({ where }),
  ]);
  res.json({ ...wrap(rows.map((n) => ({ ...noticeOut(n), ...(admin && channelOut(n)) })), total), tags: NOTICE_TAGS });
});

/** For the "Send WhatsApp / Notice" composer: audiences with how many have a mobile number (count) and an email address (emailCount), and the WhatsApp Channel's link. */
router.get('/audiences', requirePermission('notices.post'), async (_req, res) => {
  const list = await Promise.all(Object.entries(AUDIENCES).map(async ([id, label]) => {
    const [count, emailCount] = await Promise.all([countAudience(id, 'mobile'), countAudience(id, 'email')]);
    return { id, label, count, emailCount };
  }));
  res.json({ whatsappLive: whatsappConfigured(), emailReady: mailEnabled(), channelUrl: await channelUrl(), siteUrl: config.siteUrl, audiences: list });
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
  const list = await prisma.whatsAppBroadcast.findMany({ where: { channel: 'WHATSAPP' }, orderBy: { createdAt: 'desc' }, include: { notice: { select: { number: true, title: true } } } });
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
    include: { createdBy: { select: { name: true, role: true } }, ...withPoster, broadcasts: { orderBy: { createdAt: 'desc' } } },
  });
  const admin = req.user && can(req.user.role, 'notices.post');
  if (!n || (!n.onWebsite && !admin)) throw notFound('Notice');
  if (!admin) delete n.broadcasts;
  res.json({ ...noticeOut(n), ...(admin && channelOut(n)) });
});

const noticeSchema = z.object({
  tag: z.enum(NOTICE_TAGS),
  title: zText(200),
  body: zText(10000),
  date: zOptDate,
  onWebsite: zBool.default(true),
  viaChannel: zBool.default(false),
  viaWhatsApp: zBool.default(false),
  viaEmail: zBool.default(false),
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
  if (b.viaChannel && !can(user.role, 'whatsapp.send')) throw new HttpError(403, 'Only the Secretary or President can post on the WhatsApp Channel.');
  if (b.viaWhatsApp && !can(user.role, 'whatsapp.send')) throw new HttpError(403, 'Only the Secretary or President can send WhatsApp messages.');
  if (b.viaEmail && !can(user.role, 'whatsapp.send')) throw new HttpError(403, 'Only the Secretary or President can email notices to members.');
}

const needMail = () => {
  if (!mailEnabled()) throw new HttpError(503, 'Email is not set up on the server (MAIL_HOST in backend/.env), so the notice cannot be emailed.');
};

const pdfUpload = upload({ folder: 'notices', kind: 'pdf' }).single('attachment');

/** Multipart (optional "attachment" PDF) or JSON. */
router.post('/', requirePermission('notices.post'), pdfUpload, async (req, res) => {
  const b = parse(noticeSchema, req.body);
  checkRights(req.user, b);
  if (!b.onWebsite && !b.viaChannel && !b.viaWhatsApp && !b.viaEmail) throw new HttpError(400, 'Choose the website, the WhatsApp Channel or email.');
  if (b.viaEmail) needMail(); // before anything is saved
  const date = b.date ?? today();

  let notice;
  for (let attempt = 0; !notice; attempt += 1) {
    try {
      notice = await prisma.notice.create({
        data: {
          number: await nextNumber(b.tag, date),
          date: toDate(date), tag: b.tag, title: b.title, body: b.body,
          onWebsite: b.onWebsite, viaChannel: b.viaChannel, viaWhatsApp: b.viaWhatsApp, viaEmail: b.viaEmail,
          attachmentUrl: req.file ? fileUrl(req.file, 'notices') : null,
          createdById: req.user.id,
        },
      });
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002' && attempt < 3)) throw err;
    }
  }

  const broadcast = b.viaWhatsApp ? await startBroadcast({ notice, audience: b.audience, message: b.title }) : null;
  const emailBroadcast = b.viaEmail ? await startEmailBroadcast({ notice, audience: b.audience }) : null;
  if (broadcast || emailBroadcast) {
    notice = await prisma.notice.update({ where: { id: notice.id }, data: { reach: Math.max(broadcast?.recipients ?? 0, emailBroadcast?.recipients ?? 0) } });
  }
  const sentTo = [
    broadcast && `WhatsApp to ${broadcast.recipients} members${broadcast.status === 'DRY_RUN' ? ', dry run' : ''}`,
    emailBroadcast && `email to ${emailBroadcast.recipients} members`,
    b.viaChannel && 'to be posted on the WhatsApp Channel',
  ].filter(Boolean).join('; ');
  await logActivity(req, {
    module: 'Notices',
    action: b.tag === 'Resolution' ? 'Posted resolution' : broadcast ? 'Sent WhatsApp' : emailBroadcast ? 'Sent email' : 'Posted notice',
    detail: `${notice.number} — ${notice.title}${sentTo ? ` (${sentTo})` : ''}`,
  });
  pushNotice(req, notice);
  res.status(201).json({ ...noticeOut(notice), ...channelOut(notice), broadcast, emailBroadcast });
});

router.patch('/:id', requirePermission('notices.post'), pdfUpload, async (req, res) => {
  const existing = await prisma.notice.findUnique({ where: { id: req.params.id } });
  if (!existing) throw notFound('Notice');
  const b = parse(noticeSchema.partial().omit({ viaChannel: true, viaWhatsApp: true, viaEmail: true, audience: true }), req.body);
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
  pushNotice(req, n); // only if this put it on the website for the first time
  res.json(noticeOut(n));
});

const audienceSchema = z.object({ audience: z.enum(Object.keys(AUDIENCES)).default('all') });

/** Send (or re-send) an existing notice by email. */
router.post('/:id/email', requirePermission('whatsapp.send'), async (req, res) => {
  const { audience } = parse(audienceSchema, req.body ?? {});
  needMail();
  const notice = await prisma.notice.findUnique({ where: { id: req.params.id } });
  if (!notice) throw notFound('Notice');
  const broadcast = await startEmailBroadcast({ notice, audience });
  await prisma.notice.update({ where: { id: notice.id }, data: { viaEmail: true, reach: Math.max(notice.reach, broadcast.recipients) } });
  await logActivity(req, { module: 'Notices', action: 'Sent email', detail: `${notice.number} to ${broadcast.recipients} members (${AUDIENCES[audience]})` });
  res.json(broadcast);
});

const CHANNEL_LOG = { POSTED: 'Posted on WhatsApp Channel', WAITING: 'WhatsApp Channel post waiting', NONE: 'Not for the WhatsApp Channel' };

/** The WhatsApp Channel: POSTED once it has been pasted there, WAITING (or back to it), NONE when it is not to be posted. */
router.post('/:id/channel', requirePermission('whatsapp.send'), async (req, res) => {
  const { status } = parse(z.object({ status: z.enum(Object.keys(CHANNEL_LOG)) }), req.body ?? {});
  const existing = await prisma.notice.findUnique({ where: { id: req.params.id } });
  if (!existing) throw notFound('Notice');
  const posted = status === 'POSTED';
  const n = await prisma.notice.update({
    where: { id: existing.id },
    data: { viaChannel: status !== 'NONE', channelPostedAt: posted ? new Date() : null, channelPostedById: posted ? req.user.id : null },
    include: withPoster,
  });
  await logActivity(req, { module: 'Notices', action: CHANNEL_LOG[status], detail: `${n.number} — ${n.title}` });
  res.json({ sentVia: sentVia(n), ...channelOut(n) });
});

/** Send (or re-send) an existing notice on WhatsApp. */
router.post('/:id/whatsapp', requirePermission('whatsapp.send'), async (req, res) => {
  const { audience } = parse(audienceSchema, req.body ?? {});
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
