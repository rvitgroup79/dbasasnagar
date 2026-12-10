// /api/admin/whatsapp — Admin → Send to WhatsApp: connect the Bar office's own WhatsApp by QR code and send
// messages to members (services/whatsappWeb.js). Only for roles with "whatsapp.send".
import fs from 'node:fs';
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../../config/env.js';
import { HttpError, notFound, paging, parse } from '../../lib/http.js';
import { normaliseMobile, prettyPhone } from '../../lib/members.js';
import { requirePermission } from '../../middleware/auth.js';
import { upload } from '../../middleware/upload.js';
import { logActivity } from '../../services/activity.js';
import { AUDIENCES, countAudience } from '../../services/whatsapp.js';
import { audienceLabel, connect, connection, getSend, groups, listSends, resumeSend, startSend, stopSend, unlink } from '../../services/whatsappWeb.js';

const FOLDER = 'whatsapp'; // in the private uploads
const MODULE = 'WhatsApp';

const router = Router();
router.use(requirePermission('whatsapp.send'));

router.get('/connection', (_req, res) => res.json(connection()));

router.post('/connect', async (_req, res) => {
  await connect();
  res.json(connection());
});

router.post('/unlink', async (req, res) => {
  await unlink();
  await logActivity(req, { module: MODULE, action: 'Disconnected WhatsApp' });
  res.json(connection());
});

router.get('/audiences', async (_req, res) => {
  const audiences = await Promise.all(Object.entries(AUDIENCES).map(async ([id, label]) => ({ id, label, count: await countAudience(id) })));
  res.json({ audiences, gapSeconds: config.whatsappWeb.gapSeconds });
});

/** The WhatsApp groups of the linked number. ?refresh=1: ask WhatsApp again. */
router.get('/groups', async (req, res) => res.json({ items: await groups({ refresh: req.query.refresh === '1' }) }));

router.get('/sends', async (req, res) => {
  const { skip, take, wrap } = paging(req.query, { defaultSize: 10, maxSize: 50 });
  const { items, total } = await listSends({ skip, take });
  res.json(wrap(items, total));
});

router.get('/sends/:id', async (req, res) => {
  const send = await getSend(req.params.id);
  if (!send) throw notFound('Message');
  res.json(send);
});

/** A list sent as JSON in a form with a file. */
const zList = (item) => z.preprocess((v) => { try { return typeof v === 'string' && v ? JSON.parse(v) : v || undefined; } catch { return v; } }, z.array(item).max(500).optional());
const zId = z.string().max(60);
const zMobile = z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number.');
const sendSchema = z.object({
  text: z.string().trim().max(4000).default(''),
  audience: z.enum([...Object.keys(AUDIENCES), 'selected', 'groups', 'number']),
  members: zList(zId),
  groups: zList(zId),
  numbers: zList(zMobile),
});

router.post('/sends', upload({ folder: FOLDER, kind: 'document', isPrivate: true }).single('file'), async (req, res) => {
  try {
    const { text, audience, members, groups: groupIds, numbers } = parse(sendSchema, req.body);
    if (!text && !req.file) throw new HttpError(400, 'Write a message or attach a file.');
    if (audience === 'selected' && !members?.length) throw new HttpError(400, 'Choose at least one member.');
    if (audience === 'groups' && !groupIds?.length) throw new HttpError(400, 'Choose at least one group.');
    if (audience === 'number' && !numbers?.length) throw new HttpError(400, 'Enter at least one mobile number.');
    const mobiles = [...new Set(numbers?.map(normaliseMobile))]; // a number written twice gets it once
    const file = req.file && { path: `${FOLDER}/${req.file.filename}`, name: fileName(req.file.originalname) };
    const sent = await startSend({ text, file, audience, members, groupIds, mobiles, createdById: req.user.id });
    await logActivity(req, { module: MODULE, action: 'Sent WhatsApp message', detail: `${audience === 'number' && mobiles.length === 1 ? prettyPhone(mobiles[0]) : `${audienceLabel(audience)} (${sent.recipients})`}${file ? ` · ${file.name}` : ''}` });
    res.status(201).json(sent);
  } catch (err) {
    if (req.file) fs.promises.unlink(req.file.path).catch(() => {}); // not sent: don't keep the file
    throw err;
  }
});

/** Multer reads the name as Latin-1; browsers send UTF-8. */
const fileName = (name) => Buffer.from(name, 'latin1').toString('utf8').replace(/[\\/\p{Cc}]/gu, ' ').slice(-120);

router.post('/sends/:id/stop', async (req, res) => {
  stopSend(req.params.id);
  await logActivity(req, { module: MODULE, action: 'Stopped WhatsApp message' });
  res.json({ ok: true });
});

router.post('/sends/:id/resume', async (req, res) => {
  if (!(await getSend(req.params.id))) throw notFound('Message');
  const sent = await resumeSend(req.params.id);
  await logActivity(req, { module: MODULE, action: 'Sent WhatsApp message to the rest', detail: String(sent.recipients) });
  res.json(sent);
});

export default router;
