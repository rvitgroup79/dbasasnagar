// Admin → Members: approval queue (Secretary recommends → President approves),
// member records, password reset and bulk import of the existing register.
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { HttpError, ilike, notFound, paging, parse, zBool, zDate, zInt, zOptDate, zOptText, zText } from '../../lib/http.js';
import { adminMember, membershipFilter, normaliseMobile, paidUpFilter } from '../../lib/members.js';
import { istDateTime, toDate, today, ymd } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { can } from '../../config/permissions.js';
import { requirePermission } from '../../middleware/auth.js';
import { upload } from '../../middleware/upload.js';
import { logActivity } from '../../services/activity.js';
import { readSheet, parseMemberRows } from '../../services/excel.js';
import { paidUntil, paymentOut } from '../../services/payments.js';

const router = Router();
const withPeople = { recommendedBy: { select: { name: true } }, approvedBy: { select: { name: true } } };
const label = (u) => `Adv. ${u.name.replace(/^Adv\.\s*/, '')}${u.enrolmentNo ? ` (${u.enrolmentNo})` : ''}`;

/** Filters shared by the list and the Excel export.
 * ?status=PENDING|RECOMMENDED|APPROVED|REJECTED|SUSPENDED|queue|current (approved + suspended)
 * &type=Regular|Provisional &dues=pending|paid &q= */
function memberWhere(query) {
  const { status, type, dues, q } = query;
  const and = [{ role: 'ADVOCATE' }];
  if (status === 'queue') and.push({ status: { in: ['PENDING', 'RECOMMENDED'] } });
  else if (status === 'current') and.push({ status: { in: ['APPROVED', 'SUSPENDED'] } });
  else if (status) and.push({ status: parse(z.enum(['PENDING', 'RECOMMENDED', 'APPROVED', 'REJECTED', 'SUSPENDED']), status) });
  if (type) and.push(membershipFilter(parse(z.enum(['Regular', 'Provisional']), type)));
  if (dues === 'paid') and.push(paidUpFilter());
  if (dues === 'pending') and.push({ status: 'APPROVED', NOT: paidUpFilter() });
  if (q) and.push({ OR: [{ name: ilike(q) }, { enrolmentNo: ilike(q) }, { mobile: ilike(q.replace(/\D/g, '') || q) }, { email: ilike(q) }] });
  return { AND: and };
}

/** Last paid-up date for many members in one query → Map(userId → 'YYYY-MM-DD'). */
async function paidUntilMap(ids) {
  if (!ids.length) return new Map();
  const rows = await prisma.payment.groupBy({ by: ['userId'], where: { userId: { in: ids }, status: 'PAID' }, _max: { periodEnd: true } });
  return new Map(rows.map((r) => [r.userId, ymd(r._max.periodEnd)]));
}

const withDues = (m, until) => ({ ...m, paidUntil: until ?? null, duesPending: m.status === 'APPROVED' && !m.lifeMember ? !until || until < today() : false });

router.get('/', requirePermission('members.view'), async (req, res) => {
  const where = memberWhere(req.query);
  const { skip, take, wrap } = paging(req.query);
  const current = { role: 'ADVOCATE', status: { in: ['APPROVED', 'SUSPENDED'] } };
  const [rows, total, counts, all, duesPending, provisional] = await Promise.all([
    prisma.user.findMany({ where, orderBy: req.query.status === 'queue' ? { createdAt: 'asc' } : { name: 'asc' }, skip, take, include: withPeople }),
    prisma.user.count({ where }),
    prisma.user.groupBy({ by: ['status'], where: { role: 'ADVOCATE' }, _count: true }),
    prisma.user.count({ where: current }),
    prisma.user.count({ where: { role: 'ADVOCATE', status: 'APPROVED', NOT: paidUpFilter() } }),
    prisma.user.count({ where: { ...current, ...membershipFilter('Provisional') } }),
  ]);
  const until = await paidUntilMap(rows.map((r) => r.id));
  res.json({
    ...wrap(rows.map((u) => withDues(adminMember(u), until.get(u.id))), total),
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count])),
    tabs: { all, duesPending, provisional },
  });
});

/** Members register as Excel — same filters as the list. */
router.get('/export', requirePermission('members.view'), async (req, res) => {
  const rows = await prisma.user.findMany({ where: memberWhere(req.query), orderBy: { name: 'asc' }, include: withPeople });
  const until = await paidUntilMap(rows.map((r) => r.id));
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Members');
  ws.columns = [
    ['Name', 'name', 30], ['Enrolment No', 'enrolment', 16], ['Enrolment Year', 'year', 10], ['Member Since', 'since', 13], ['Membership', 'type', 13],
    ['Mobile', 'mobile', 15], ['Email', 'email', 30], ['Chamber', 'chamber', 10], ['Practice Area', 'area', 16], ['Blood Group', 'blood', 8],
    ['Status', 'status', 22], ['Paid Until', 'paidUntil', 13], ['Dues', 'dues', 10],
  ].map(([header, key, width]) => ({ header, key, width }));
  ws.getRow(1).font = { bold: true };
  for (const u of rows) {
    const m = withDues(adminMember(u), until.get(u.id));
    ws.addRow({
      name: `Adv. ${m.name}`, enrolment: m.enrolment, year: m.enrolledYear, since: m.memberSinceDate, type: m.membership.type, mobile: m.phone, email: m.email,
      chamber: m.chamberNo, area: m.area, blood: m.bloodGroup, status: m.statusLabel, paidUntil: m.paidUntil, dues: m.duesPending ? 'Pending' : m.status === 'APPROVED' ? 'Paid' : '',
    });
  }
  await logActivity(req, { module: 'Members', action: 'Exported Excel', detail: `${rows.length} members` });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="dba-members-${today()}.xlsx"`);
  res.send(Buffer.from(await wb.xlsx.writeBuffer()));
});

router.get('/import/template', requirePermission('members.import'), async (_req, res) => {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Members');
  ws.columns = ['Name', 'Enrolment No', 'Enrolment Year', 'Member Since', 'Mobile', 'Email', 'Chamber', 'Practice Area', 'Blood Group']
    .map((header) => ({ header, width: header === 'Name' || header === 'Email' ? 28 : 16 }));
  ws.getRow(1).font = { bold: true };
  ws.addRow(['Adv. Example Name', 'P/1234/2015', 2015, '01-04-2016', '9876543210', 'name@example.com', '41', 'Civil', 'B+']);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="dba-members-template.xlsx"');
  res.send(Buffer.from(await wb.xlsx.writeBuffer()));
});

/**
 * The member a /:id route acts on. Only advocates: Bar office accounts (President,
 * Secretary, Treasurer, office staff) are managed by the President on Admin Users, so
 * other roles cannot open, edit, suspend or reset them through the Members pages.
 */
async function findMember(req, query = {}) {
  const u = await prisma.user.findUnique({ where: { id: req.params.id }, ...query });
  if (!u || (u.role !== 'ADVOCATE' && !can(req.user.role, 'users.manage'))) throw notFound('Member');
  return u;
}

router.get('/:id', requirePermission('members.view'), async (req, res) => {
  const u = await findMember(req, { include: withPeople });
  if (!u) throw notFound('Member');
  const [payments, until, cases] = await Promise.all([
    prisma.payment.findMany({ where: { userId: u.id, status: { in: ['PAID', 'SUBMITTED'] } }, orderBy: { createdAt: 'desc' }, take: 24, include: { recordedBy: { select: { name: true } } } }),
    paidUntil(u.id),
    prisma.case.count({ where: { userId: u.id } }),
  ]);
  const activity = await prisma.activityLog.findMany({ where: { OR: [{ userId: u.id }, { detail: { contains: u.enrolmentNo ?? u.id } }] }, orderBy: { at: 'desc' }, take: 20 });
  res.json({
    ...adminMember(u),
    paidUntil: until,
    duesPending: !u.lifeMember && (!until || until < today()),
    payments: payments.map(paymentOut),
    caseCount: cases,
    activity: activity.map((a) => ({ at: istDateTime(a.at), type: a.module, user: a.userName, action: a.action, detail: a.detail })),
  });
});

/** The uploaded enrolment certificate — private, admins only. */
router.get('/:id/document', requirePermission('members.view'), async (req, res) => {
  const u = await findMember(req, { select: { role: true, enrolmentDoc: true } });
  if (!u?.enrolmentDoc) throw notFound('Document');
  res.sendFile(u.enrolmentDoc, (err) => { if (err && !res.headersSent) res.status(404).json({ error: 'File missing on server' }); });
});

/** Step 1 — Secretary recommends. */
router.post('/:id/recommend', requirePermission('members.recommend'), async (req, res) => {
  const u = await findMember(req);
  if (!u) throw notFound('Member');
  if (u.status !== 'PENDING') throw new HttpError(400, 'Only new registrations waiting for the Secretary can be recommended.');
  const updated = await prisma.user.update({
    where: { id: u.id },
    data: { status: 'RECOMMENDED', recommendedById: req.user.id, recommendedAt: new Date() },
    include: withPeople,
  });
  await logActivity(req, { module: 'Members', action: 'Recommended', detail: `${label(u)} sent for President’s approval` });
  res.json(adminMember(updated));
});

/** Step 2 — President gives final approval. */
router.post('/:id/approve', requirePermission('members.approve'), async (req, res) => {
  const u = await findMember(req);
  if (!u) throw notFound('Member');
  if (u.status !== 'RECOMMENDED') {
    throw new HttpError(400, u.status === 'PENDING' ? 'The Secretary must recommend this registration first.' : 'This registration is not waiting for approval.');
  }
  const updated = await prisma.user.update({
    where: { id: u.id },
    data: { status: 'APPROVED', approvedById: req.user.id, approvedAt: new Date(), rejectionReason: null },
    include: withPeople,
  });
  const m = adminMember(updated);
  await logActivity(req, { module: 'Members', action: 'Final approval', detail: `Approved ${label(u)} — membership ${m.membership.type}` });
  res.json(m);
});

router.post('/:id/reject', requirePermission('members.recommend'), async (req, res) => {
  const { reason } = parse(z.object({ reason: zText(300) }), req.body);
  const u = await findMember(req);
  if (!u) throw notFound('Member');
  if (!['PENDING', 'RECOMMENDED'].includes(u.status)) throw new HttpError(400, 'Only registrations in the approval queue can be rejected.');
  const updated = await prisma.user.update({ where: { id: u.id }, data: { status: 'REJECTED', rejectionReason: reason }, include: withPeople });
  await logActivity(req, { module: 'Members', action: 'Rejected', detail: `${label(u)} — ${reason}` });
  res.json(adminMember(updated));
});

/** Suspend / reactivate an approved member (President). */
router.post('/:id/status', requirePermission('members.approve'), async (req, res) => {
  const { status, reason } = parse(z.object({ status: z.enum(['APPROVED', 'SUSPENDED']), reason: zOptText(300) }), req.body);
  const u = await findMember(req);
  if (!u) throw notFound('Member');
  if (!['APPROVED', 'SUSPENDED'].includes(u.status)) throw new HttpError(400, 'Use approve / reject for registrations in the queue.');
  const updated = await prisma.user.update({ where: { id: u.id }, data: { status }, include: withPeople });
  await logActivity(req, { module: 'Members', action: status === 'SUSPENDED' ? 'Suspended' : 'Reactivated', detail: `${label(u)}${reason ? ` — ${reason}` : ''}` });
  res.json(adminMember(updated));
});

const editSchema = z.object({
  name: zText(120),
  enrolmentNo: zText(40).transform((s) => s.toUpperCase()),
  enrolmentYear: zInt.min(1950).max(2100),
  memberSince: zOptDate,
  mobile: z.string().transform(normaliseMobile).refine(Boolean, 'Enter a 10-digit mobile number'),
  email: z.email().max(120).transform((s) => s.toLowerCase()).or(z.literal('').transform(() => null)),
  chamber: zOptText(20),
  practiceArea: zOptText(60),
  focus: zOptText(160),
  address: zOptText(200),
  residence: zOptText(120),
  bloodGroup: zOptText(5),
  lifeMember: zBool,
  showInDirectory: zBool,
}).partial();

router.patch('/:id', requirePermission('members.edit'), async (req, res) => {
  const b = parse(editSchema, req.body);
  const data = { ...b, memberSince: b.memberSince === undefined ? undefined : toDate(b.memberSince) };
  await findMember(req);
  const u = await prisma.user.update({ where: { id: req.params.id }, data, include: withPeople });
  await logActivity(req, { module: 'Members', action: 'Edited member', detail: `${label(u)} — ${Object.keys(b).join(', ')}` });
  res.json(adminMember(u));
});

/** Sets a one-time password the office gives to the member (shown once). */
router.post('/:id/reset-password', requirePermission('members.edit'), async (req, res) => {
  const u = await findMember(req);
  if (!u) throw notFound('Member');
  if (u.role === 'PRESIDENT' && req.user.role !== 'PRESIDENT') throw new HttpError(403, 'Only the President can reset this password.');
  const temp = crypto.randomBytes(6).toString('base64url');
  await prisma.user.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(temp, 10) } });
  await logActivity(req, { module: 'Members', action: 'Reset password', detail: label(u) });
  res.json({ temporaryPassword: temp });
});

/** Add an existing member directly (already a DBA member — no approval queue). President only. */
const createSchema = editSchema.required({ name: true, enrolmentNo: true, mobile: true }).extend({ memberSince: zDate });
router.post('/', requirePermission('members.import'), async (req, res) => {
  const b = parse(createSchema, req.body);
  const temp = crypto.randomBytes(6).toString('base64url');
  const u = await prisma.user.create({
    data: {
      ...b, memberSince: toDate(b.memberSince), passwordHash: await bcrypt.hash(temp, 10),
      role: 'ADVOCATE', status: 'APPROVED', approvedById: req.user.id, approvedAt: new Date(),
    },
    include: withPeople,
  });
  await logActivity(req, { module: 'Members', action: 'Added member', detail: label(u) });
  res.status(201).json({ member: adminMember(u), temporaryPassword: temp });
});

/**
 * Bulk import of the existing register from Excel. ?dryRun=1 only checks the sheet.
 * Imported members are APPROVED; the office resets each password when the member first asks.
 */
router.post('/import', requirePermission('members.import'), upload({ kind: 'sheet', memory: true }).single('file'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Choose the Excel file.');
  const { members, errors } = parseMemberRows(await readSheet(req.file.buffer, req.file.originalname));
  const dryRun = req.query.dryRun === '1';
  const created = [];
  const skipped = [];
  for (const m of members) {
    const mobile = normaliseMobile(m.mobile);
    const or = [m.enrolmentNo && { enrolmentNo: m.enrolmentNo }, mobile && { mobile }, m.email && { email: m.email }].filter(Boolean);
    if (or.length && (await prisma.user.findFirst({ where: { OR: or }, select: { id: true } }))) {
      skipped.push({ row: m.row, name: m.name, reason: 'already registered' });
      continue;
    }
    if (dryRun) { created.push({ row: m.row, name: m.name }); continue; }
    const u = await prisma.user.create({
      data: {
        name: m.name, enrolmentNo: m.enrolmentNo, enrolmentYear: m.enrolmentYear, memberSince: m.memberSince ? toDate(m.memberSince) : null,
        mobile, email: m.email, chamber: m.chamber, practiceArea: m.practiceArea, bloodGroup: m.bloodGroup, address: m.address,
        passwordHash: '!', // no password yet — set with "reset password"
        role: 'ADVOCATE', status: 'APPROVED', approvedById: req.user.id, approvedAt: new Date(),
      },
    });
    created.push({ row: m.row, name: u.name, id: u.id });
  }
  if (!dryRun) await logActivity(req, { module: 'Members', action: 'Imported members', detail: `${req.file.originalname} — ${created.length} added, ${skipped.length} skipped` });
  res.json({ dryRun, created: created.length, skipped, errors, rows: created });
});

export default router;
