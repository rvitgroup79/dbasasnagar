// Legal links — the links on the public Legal Resources page (/resources), edited in Admin → Legal Links.
//   GET    /api/legal-links          the links shown on the website, in page order (?all=1: hidden ones too, for editors)
//   POST   /api/legal-links          add a link (at the end of its section)
//   PATCH  /api/legal-links/:id      edit a link (moving it to another section puts it at that section's end)
//   DELETE /api/legal-links/:id      remove a link
//   PUT    /api/legal-links/order    { section, ids } — the new order of every link in one section
// Editing needs the content.edit permission ("Edit website content").
import { Router } from 'express';
import { z } from 'zod';
import { HttpError, notFound, parse, zBool, zInt } from '../lib/http.js';
import { prisma } from '../lib/prisma.js';
import { can } from '../config/permissions.js';
import { CARD_SECTIONS, LINK_ICONS, LINK_SECTIONS, SECTION_KEYS } from '../config/legalLinks.js';
import { requirePermission } from '../middleware/auth.js';
import { logActivity } from '../services/activity.js';
import { legalLinkOut, listLegalLinks } from '../services/legalLinks.js';

const router = Router();
const editLinks = requirePermission('content.edit');
const sectionName = Object.fromEntries(LINK_SECTIONS);

// The same messages are shown under each field of the admin form.
const zName = (max, msg) => z.string({ error: msg }).trim().min(1, { error: msg, abort: true })
  .max(max, { error: `Use at most ${max} characters.` })
  .refine((s) => /[\p{L}\p{N}]/u.test(s), { error: msg })
  .transform((s) => s.replace(/\s+/g, ' '));
const zOptMax = (max) => z.string().trim().max(max, { error: `Use at most ${max} characters.` }).optional().nullable().transform((v) => v?.replace(/\s+/g, ' ') || null);
/** A web address; "www.example.com" is saved as "https://www.example.com". */
const zWebAddress = z.string({ error: 'Enter the web address.' }).trim().min(1, { error: 'Enter the web address.', abort: true })
  .max(500, { error: 'Use at most 500 characters.' })
  .transform((s) => (/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`))
  .refine((s) => {
    try {
      const u = new URL(s);
      return ['https:', 'http:'].includes(u.protocol) && u.hostname.includes('.');
    } catch {
      return false;
    }
  }, { error: 'Enter a web address, e.g. https://highcourtchd.gov.in/' });

const linkSchema = z.object({
  section: z.enum(SECTION_KEYS, { error: 'Choose where the link is shown.' }),
  group: zOptMax(80),
  label: zName(120, 'Enter the name shown for the link.'),
  url: zWebAddress,
  note: zOptMax(200),
  icon: z.enum(LINK_ICONS, { error: 'Choose an icon from the list.' }).optional().nullable(),
  active: zBool.optional(),
}).superRefine((b, ctx) => {
  if (b.section === 'quick' && !b.group) ctx.addIssue({ code: 'custom', path: ['group'], message: 'Enter the heading it is listed under, e.g. Legal services.' });
});

const FIELDS = ['section', 'group', 'label', 'url', 'note', 'icon', 'active'];

/** What is stored: cards keep a note and an icon, quick links a group heading. */
const toRow = (b) => (CARD_SECTIONS.includes(b.section)
  ? { section: b.section, group: null, label: b.label, url: b.url, note: b.note, icon: b.icon || 'Globe' }
  : { section: b.section, group: b.group, label: b.label, url: b.url, note: null, icon: null });

const nextOrder = async (section) => ((await prisma.legalLink.aggregate({ where: { section }, _max: { sortOrder: true } }))._max.sortOrder ?? -1) + 1;
const linkId = (req) => parse(zInt.positive(), req.params.id);

router.get('/', async (req, res) => {
  const all = Boolean(req.query.all) && req.user && can(req.user.role, 'content.edit');
  res.json((await listLegalLinks(prisma, { all })).map(legalLinkOut));
});

router.post('/', editLinks, async (req, res) => {
  const b = parse(linkSchema, req.body);
  const l = await prisma.legalLink.create({ data: { ...toRow(b), active: b.active ?? true, sortOrder: await nextOrder(b.section) } });
  await logActivity(req, { module: 'Legal links', action: 'Added link', detail: `${l.label} — ${sectionName[l.section]}${l.group ? ` › ${l.group}` : ''}${l.active ? '' : ' (hidden)'}` });
  res.status(201).json(legalLinkOut(l));
});

router.patch('/:id', editLinks, async (req, res) => {
  const id = linkId(req);
  const old = await prisma.legalLink.findUnique({ where: { id } });
  if (!old) throw notFound('Link');
  // The fields not sent keep their saved value; the whole link is checked again.
  const sent = Object.fromEntries(Object.entries(req.body ?? {}).filter(([k]) => FIELDS.includes(k)));
  const b = parse(linkSchema, { ...Object.fromEntries(FIELDS.map((k) => [k, old[k]])), ...sent });
  const moved = b.section !== old.section;
  const l = await prisma.legalLink.update({
    where: { id },
    data: { ...toRow(b), active: b.active ?? old.active, ...(moved ? { sortOrder: await nextOrder(b.section) } : {}) },
  });
  const what = old.active !== l.active && Object.keys(sent).length === 1 ? (l.active ? 'Showed link' : 'Hid link') : 'Edited link';
  await logActivity(req, { module: 'Legal links', action: what, detail: `${l.label} — ${sectionName[l.section]}${moved ? ` (moved from ${sectionName[old.section]})` : ''}${l.active ? '' : ' (hidden)'}` });
  res.json(legalLinkOut(l));
});

router.delete('/:id', editLinks, async (req, res) => {
  const id = linkId(req);
  const old = await prisma.legalLink.findUnique({ where: { id } });
  if (!old) throw notFound('Link');
  await prisma.legalLink.delete({ where: { id } });
  await logActivity(req, { module: 'Legal links', action: 'Deleted link', detail: `${old.label} — ${sectionName[old.section]} (${old.url})` });
  res.json({ ok: true });
});

const orderSchema = z.object({
  section: z.enum(SECTION_KEYS),
  ids: z.array(zInt.positive()).max(500),
});

router.put('/order', editLinks, async (req, res) => {
  const { section, ids } = parse(orderSchema, req.body);
  const have = await prisma.legalLink.findMany({ where: { section }, select: { id: true } });
  // Every link of the section, each once — so a list that changed meanwhile (another editor) is refused, not half-applied.
  const same = ids.length === have.length && new Set(ids).size === ids.length && have.every((l) => ids.includes(l.id));
  if (!same) throw new HttpError(409, 'The list has changed since it was opened. Reload the page and try again.');
  await prisma.$transaction(ids.map((id, i) => prisma.legalLink.update({ where: { id }, data: { sortOrder: i } })));
  await logActivity(req, { module: 'Legal links', action: 'Changed the order', detail: sectionName[section] });
  res.json((await listLegalLinks(prisma, { all: true })).filter((l) => l.section === section).map(legalLinkOut));
});

export default router;
