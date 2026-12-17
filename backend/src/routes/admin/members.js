// Admin → Members: approval of new registrations (Secretary → President → payment → Treasurer, services/registration.js),
// member records, password reset and bulk import of the existing register.
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { HttpError, ilike, notFound, paging, parse, zBool, zInt, zOptDate, zOptText, zText } from '../../lib/http.js';
import { MEMBER_DOCUMENTS, REGISTRATION_STATUSES, adminMember, advName, enrolmentProblem, membershipFilter, normaliseEnrolment, normaliseMobile, paidUpFilter, parseBarMemberId, parseReferenceNo, plainName } from '../../lib/members.js';
import { isDateString, istDateTime, toDate, today, ymd } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { can } from '../../config/permissions.js';
import { requirePermission } from '../../middleware/auth.js';
import { fileUrl, removePublicFile, upload } from '../../middleware/upload.js';
import { logActivity } from '../../services/activity.js';
import { createMember } from '../../services/barMemberNo.js';
import { mailEnabled, sendMail } from '../../services/mail.js';
import { memberSignInEmail } from '../../services/emailTemplates.js';
import { officeDetails } from '../../services/memberMail.js';
import { readSheet, parseMemberRows } from '../../services/excel.js';
import { paidUntil, paymentOut } from '../../services/payments.js';
import { approveAsPresident, approveAsSecretary, lastEmailed, receivePayment, rejectPermission, rejectRegistration, registrationOut, resendEmail, withRegistration } from '../../services/registration.js';

const router = Router();
const withPeople = { recommendedBy: { select: { name: true } }, approvedBy: { select: { name: true } }, archivedBy: { select: { name: true } } };
const label = (u) => `${advName(u.name)}${u.enrolmentNo ? ` (${u.enrolmentNo})` : ''}`;

/** Who acts on a registration at each step (AWAITING_PAYMENT waits for the member). */
const STEP_PERMISSION = { PENDING: 'members.recommend', RECOMMENDED: 'members.approve', PAYMENT_SUBMITTED: 'members.verifyPayment', PAYMENT_VERIFIED: 'members.approve' };

/** Filters shared by the list and the Excel export.
 * ?status=one MemberStatus, or queue (every registration in progress) | todo (those waiting for the
 * signed-in role) | current (approved + suspended) | archived
 * &type=Regular|Provisional &dues=pending|paid &q= */
function memberWhere(query, role) {
  const { status, type, dues, q } = query;
  const and = [{ role: 'ADVOCATE' }];
  if (status === 'queue') and.push({ status: { in: REGISTRATION_STATUSES } });
  else if (status === 'todo') and.push({ status: { in: Object.entries(STEP_PERMISSION).filter(([, p]) => can(role, p)).map(([s]) => s) } });
  else if (status === 'current') and.push({ status: { in: ['APPROVED', 'SUSPENDED'] } });
  else if (status === 'archived') and.push({ status: 'ARCHIVED' }); // deleted members: only on their own tab
  else if (!status) and.push({ status: { not: 'ARCHIVED' } });
  else if (status) and.push({ status: parse(z.enum([...REGISTRATION_STATUSES, 'APPROVED', 'REJECTED', 'SUSPENDED']), status) });
  if (type) and.push(membershipFilter(parse(z.enum(['Regular', 'Provisional']), type)));
  if (dues === 'paid') and.push(paidUpFilter());
  if (dues === 'pending') and.push({ status: 'APPROVED', NOT: paidUpFilter() });
  if (q) {
    const barNo = parseBarMemberId(q); // "BAM/0157"
    const refNo = parseReferenceNo(q); // "REF/0012"
    if (barNo) and.push({ barMemberNo: barNo });
    else if (refNo) and.push({ registrationNo: refNo });
    else and.push({ OR: [{ name: ilike(q) }, { enrolmentNo: ilike(q) }, { mobile: ilike(q.replace(/\D/g, '') || q) }, { email: ilike(q) }] });
  }
  return { AND: and };
}

/** Last paid-up date for many members in one query → Map(userId → 'YYYY-MM-DD'). */
async function paidUntilMap(ids) {
  if (!ids.length) return new Map();
  const rows = await prisma.payment.groupBy({ by: ['userId'], where: { userId: { in: ids }, status: 'PAID' }, _max: { periodEnd: true } });
  return new Map(rows.map((r) => [r.userId, ymd(r._max.periodEnd)]));
}

const withDues = (m, until) => ({ ...m, paidUntil: until ?? null, duesPending: m.status === 'APPROVED' && !m.lifeMember ? !until || until < today() : false });

/** Deleted (archived) members are listed only for those who can delete and restore them. */
function checkArchivedTab(req) {
  if (req.query.status === 'archived' && !can(req.user.role, 'members.delete')) throw new HttpError(403, 'You don’t have permission to see deleted members.');
}

router.get('/', requirePermission('members.view'), async (req, res) => {
  checkArchivedTab(req);
  const where = memberWhere(req.query, req.user.role);
  const inQueue = ['queue', 'todo'].includes(req.query.status); // oldest first, with the plan and payment of each
  const { skip, take, wrap } = paging(req.query);
  const current = { role: 'ADVOCATE', status: { in: ['APPROVED', 'SUSPENDED'] } };
  const [rows, total, counts, all, duesPending, provisional] = await Promise.all([
    prisma.user.findMany({ where, orderBy: inQueue ? { createdAt: 'asc' } : { name: 'asc' }, skip, take, include: inQueue ? { ...withPeople, ...withRegistration } : withPeople }),
    prisma.user.count({ where }),
    prisma.user.groupBy({ by: ['status'], where: { role: 'ADVOCATE' }, _count: true }),
    prisma.user.count({ where: current }),
    prisma.user.count({ where: { role: 'ADVOCATE', status: 'APPROVED', NOT: paidUpFilter() } }),
    prisma.user.count({ where: { ...current, ...membershipFilter('Provisional') } }),
  ]);
  const [until, emailed] = await Promise.all([paidUntilMap(rows.map((r) => r.id)), inQueue ? lastEmailed(rows) : null]);
  res.json({
    ...wrap(rows.map((u) => ({ ...withDues(adminMember(u), until.get(u.id)), ...(inQueue && { registration: registrationOut(u, emailed.get(u.id)) }) })), total),
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count])),
    tabs: { all, duesPending, provisional },
  });
});

// Columns of the members register: [header, key, Excel width, type for the PDF].
const REGISTER_COLUMNS = [
  ['BAR ID', 'barId', 13], ['Name', 'name', 30], ['Enrolment No', 'enrolment', 16], ['Enrolment Year', 'year', 10], ['Member Since', 'since', 13, 'date'], ['Membership', 'type', 13],
  ['Mobile', 'mobile', 15], ['Email', 'email', 30], ['Chamber', 'chamber', 10], ['Practice Area', 'area', 16], ['Blood Group', 'blood', 8],
  ['Status', 'status', 22], ['Paid Until', 'paidUntil', 13, 'date'], ['Dues', 'dues', 10],
];

/**
 * Members register as Excel — same filters as the list (the Reports page also uses it for the
 * defaulters and voter list). ?format=json: the same rows, for the printable PDF on the Reports page.
 */
router.get('/export', requirePermission('members.view'), async (req, res) => {
  checkArchivedTab(req);
  const rows = await prisma.user.findMany({ where: memberWhere(req.query, req.user.role), orderBy: { name: 'asc' }, include: withPeople });
  const until = await paidUntilMap(rows.map((r) => r.id));
  const lines = rows.map((u) => {
    const m = withDues(adminMember(u), until.get(u.id));
    return {
      barId: m.barMemberId, name: advName(m.name), enrolment: m.enrolment, year: m.enrolledYear, since: m.memberSinceDate, type: m.membership.type, mobile: m.phone, email: m.email,
      chamber: m.chamberNo, area: m.area, blood: m.bloodGroup, status: m.statusLabel, paidUntil: m.paidUntil, dues: m.lifeMember ? 'Life member' : m.duesPending ? 'Pending' : m.status === 'APPROVED' ? 'Paid' : '',
    };
  });
  if (req.query.format === 'json') {
    await logActivity(req, { module: 'Members', action: 'Exported PDF', detail: `${rows.length} members` });
    return res.json({ columns: REGISTER_COLUMNS.map(([header, key, , type]) => ({ header, key, type })), rows: lines });
  }
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Members');
  ws.columns = REGISTER_COLUMNS.map(([header, key, width]) => ({ header, key, width }));
  ws.getRow(1).font = { bold: true };
  lines.forEach((l) => ws.addRow(l));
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
  ws.addRow(['Example Name Adv', 'P/1234/2015', 2015, '01-04-2016', '9876543210', 'name@example.com', '41', 'Civil', 'B+']);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="dba-members-template.xlsx"');
  res.send(Buffer.from(await wb.xlsx.writeBuffer()));
});

/**
 * The member a /:id route acts on. Only advocates: Bar office accounts (President,
 * Secretary, Treasurer, office staff) are managed by the President on Admin Users, so
 * other roles cannot open, edit, suspend or reset them through the Members pages.
 */
async function findMember(req, query = {}, { archived = false } = {}) {
  const q = query.select ? { ...query, select: { ...query.select, role: true, status: true } } : query;
  const u = await prisma.user.findUnique({ where: { id: req.params.id }, ...q });
  if (!u || (u.role !== 'ADVOCATE' && !can(req.user.role, 'users.manage'))) throw notFound('Member');
  // A deleted (archived) member: only viewing (archived: true) and restoring, and only for those who can delete.
  if (u.status === 'ARCHIVED') {
    if (!can(req.user.role, 'members.delete')) throw notFound('Member');
    if (!archived) throw new HttpError(409, 'This member has been deleted. Restore them first.');
  }
  return u;
}

router.get('/:id', requirePermission('members.view'), async (req, res) => {
  const u = await findMember(req, { include: { ...withPeople, ...withRegistration } }, { archived: true });
  const [payments, until, cases, emailed] = await Promise.all([
    prisma.payment.findMany({ where: { userId: u.id, status: { in: ['PAID', 'SUBMITTED'] } }, orderBy: { createdAt: 'desc' }, take: 24, include: { recordedBy: { select: { name: true } } } }),
    paidUntil(u.id),
    prisma.case.count({ where: { userId: u.id } }),
    lastEmailed([u]),
  ]);
  const activity = await prisma.activityLog.findMany({ where: { OR: [{ userId: u.id }, { detail: { contains: u.enrolmentNo ?? u.id } }] }, orderBy: { at: 'desc' }, take: 20 });
  res.json({
    ...adminMember(u),
    paidUntil: until,
    duesPending: !u.lifeMember && (!until || until < today()),
    payments: payments.map(paymentOut),
    registration: registrationOut(u, emailed.get(u.id)), // plan, fee and payments of their online registration
    caseCount: cases,
    activity: activity.map((a) => ({ at: istDateTime(a.at), type: a.module, user: a.userName, action: a.action, detail: a.detail })),
  });
});

// ── A member's e-Diary cases — read-only, for admins with 'cases.view'. ──
// The member's private notes are never read from the database here.
const CASE_STATUS = { ACTIVE: 'Active', ADJOURNED: 'Adjourned', RESERVED: 'Reserved', DISPOSED: 'Disposed' };
const CASE_FIELDS = { id: true, caseNo: true, caseType: true, title: true, client: true, court: true, prDate: true, nextDate: true, stage: true, status: true, updatedAt: true };
const adminCaseOut = (c) => ({
  id: c.id,
  caseNo: c.caseNo,
  type: c.caseType,
  title: c.title,
  client: c.client,
  court: c.court,
  prDate: ymd(c.prDate),
  nextDate: ymd(c.nextDate),
  stage: c.stage,
  status: CASE_STATUS[c.status],
  updatedAt: c.updatedAt,
  ...(c.hearings && { history: c.hearings.map((h) => ({ id: h.id, date: ymd(h.date), purpose: h.purpose, proceedings: h.proceedings })) }),
});

/**
 * A member's cases, a page at a time, sorted by next date.
 * ?status=Active|Adjourned|Reserved|Disposed &q= (title, case no., court, type, party, stage) &page= &pageSize=
 * → { items, total, page, pageSize, pages, counts } — counts by status cover all the member's cases (for the tabs).
 */
router.get('/:id/cases', requirePermission('cases.view'), async (req, res) => {
  const u = await findMember(req, { select: { id: true, role: true } }, { archived: true });
  const mine = { userId: u.id };
  const where = { ...mine };
  const status = Object.keys(CASE_STATUS).find((k) => CASE_STATUS[k] === req.query.status);
  if (status) where.status = status;
  const q = String(req.query.q ?? '').trim().slice(0, 100);
  if (q) where.OR = [{ title: ilike(q) }, { caseNo: ilike(q) }, { court: ilike(q) }, { caseType: ilike(q) }, { client: ilike(q) }, { stage: ilike(q) }];
  const { skip, take, wrap } = paging(req.query, { defaultSize: 10, maxSize: 100 });
  const [rows, total, byStatus] = await Promise.all([
    prisma.case.findMany({
      where,
      select: CASE_FIELDS,
      // id last: cases with the same date and court keep one order, so none repeats or goes missing across pages
      orderBy: [{ nextDate: { sort: 'asc', nulls: 'last' } }, { court: 'asc' }, { id: 'asc' }],
      skip,
      take,
    }),
    prisma.case.count({ where }),
    prisma.case.groupBy({ by: ['status'], where: mine, _count: true }),
  ]);
  const counts = { All: 0, ...Object.fromEntries(Object.values(CASE_STATUS).map((s) => [s, 0])) };
  for (const s of byStatus) {
    counts[CASE_STATUS[s.status]] = s._count;
    counts.All += s._count;
  }
  res.json({ ...wrap(rows.map(adminCaseOut), total), counts });
});

/** One case with its hearing history. */
router.get('/:id/cases/:caseId', requirePermission('cases.view'), async (req, res) => {
  const u = await findMember(req, { select: { id: true, role: true } }, { archived: true });
  const c = await prisma.case.findFirst({
    where: { id: req.params.caseId, userId: u.id },
    select: { ...CASE_FIELDS, hearings: { orderBy: { date: 'desc' }, select: { id: true, date: true, purpose: true, proceedings: true } } },
  });
  if (!c) throw notFound('Case');
  res.json(adminCaseOut(c));
});

/** An uploaded document of the membership form — private, admins only. kind: aadhaar, law-degree, enrolment or cop. */
async function sendDocument(req, res, kind) {
  const doc = MEMBER_DOCUMENTS.find((d) => d.kind === kind);
  if (!doc) throw notFound('Document');
  const u = await findMember(req, { select: { role: true, [doc.column]: true } }, { archived: true });
  if (!u?.[doc.column]) throw notFound('Document');
  res.sendFile(u[doc.column], (err) => { if (err && !res.headersSent) res.status(404).json({ error: 'File missing on server' }); });
}
router.get('/:id/document', requirePermission('members.view'), (req, res) => sendDocument(req, res, 'enrolment')); // the enrolment certificate
router.get('/:id/document/:kind', requirePermission('members.view'), (req, res) => sendDocument(req, res, req.params.kind));

// ── New registrations (services/registration.js). Each answers with the member and whether the email went out. ──
// The last step, the Treasurer confirming or rejecting the payment, is POST /admin/subscriptions/payments/:id/verify.
const stepOut = async (id, email) => ({ ...adminMember(await prisma.user.findUnique({ where: { id }, include: withPeople })), email });

/** Step 1 — the Secretary approves: the registration goes to the President. */
router.post('/:id/recommend', requirePermission('members.recommend'), async (req, res) => {
  const u = await findMember(req);
  const { email } = await approveAsSecretary(req, u);
  res.json(await stepOut(u.id, email));
});

/** Step 2 — the President approves: the member is emailed how to pay the membership fee. */
router.post('/:id/approve', requirePermission('members.approve'), async (req, res) => {
  const u = await findMember(req);
  const { email } = await approveAsPresident(req, u);
  res.json(await stepOut(u.id, email));
});

/**
 * The membership fee came by cash, cheque or bank transfer: the President enters it in place of the member's slip and the
 * Treasurer's check, so it needs both permissions. The answer also has the receipt no.
 */
router.post('/:id/payment-received', requirePermission('members.approve'), requirePermission('members.verifyPayment'), async (req, res) => {
  const b = parse(z.object({ method: z.enum(['CASH', 'CHEQUE', 'BANK_TRANSFER']), reference: zOptText(60), date: zOptDate }), req.body);
  const u = await findMember(req);
  const { member, email } = await receivePayment(req, u, { method: b.method, reference: b.reference, date: b.date ?? today() });
  res.json({ ...(await stepOut(u.id, email)), receiptNo: member.payments.find((p) => p.status === 'PAID')?.receiptNo ?? null });
});

/** Reject the registration, until the payment is sent: the Secretary at the first step, then the President. */
router.post('/:id/reject', async (req, res) => {
  const { reason } = parse(z.object({ reason: zText(300) }), req.body);
  const u = await findMember(req);
  const needed = rejectPermission(u);
  if (u.status === 'PAYMENT_SUBMITTED') throw new HttpError(400, 'The Treasurer must check the payment first.');
  if (!needed) throw new HttpError(400, 'Only registrations in the approval queue can be rejected.');
  if (!can(req.user.role, needed)) throw new HttpError(403, 'Your role does not allow this action.');
  const { email } = await rejectRegistration(req, u, reason);
  res.json(await stepOut(u.id, email));
});

/** Send the email for the registration's current step again (e.g. the payment instructions). */
router.post('/:id/resend-email', async (req, res) => {
  const allowed = ['members.edit', ...Object.values(STEP_PERMISSION)].some((p) => can(req.user.role, p));
  if (!allowed) throw new HttpError(403, 'Your role does not allow this action.');
  const { email } = await resendEmail(req, await findMember(req));
  res.json({ email });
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

/**
 * "Delete member" — archives: the member disappears from the Members pages, directory, reports
 * and WhatsApp lists and can't sign in, but the record, payments and e-Diary are kept and the
 * President can restore it. To confirm, the enrolment no. (or mobile) is typed.
 */
router.post('/:id/archive', requirePermission('members.delete'), async (req, res) => {
  const b = parse(z.object({ confirm: z.string().trim().max(60), reason: zOptText(300) }), req.body);
  const u = await findMember(req);
  if (u.role !== 'ADVOCATE') throw new HttpError(400, 'Bar office accounts are managed on Admin Users.');
  const expected = u.enrolmentNo ?? u.mobile ?? u.name;
  if (b.confirm.toUpperCase() !== expected.toUpperCase()) {
    throw new HttpError(400, 'Please correct the details below.', [{ field: 'confirm', message: `Type ${expected} to confirm.` }]);
  }
  const updated = await prisma.user.update({
    where: { id: u.id },
    data: { status: 'ARCHIVED', statusBeforeArchive: u.status, archivedAt: new Date(), archivedById: req.user.id, archiveReason: b.reason },
    include: withPeople,
  });
  await logActivity(req, { module: 'Members', action: 'Deleted member', detail: `${label(u)}${b.reason ? ` — ${b.reason}` : ''}` });
  res.json(adminMember(updated));
});

/** Undo "Delete member": back to the status they had (e.g. Active, Suspended). */
router.post('/:id/restore', requirePermission('members.delete'), async (req, res) => {
  const u = await findMember(req, {}, { archived: true });
  if (u.status !== 'ARCHIVED') throw new HttpError(400, 'This member has not been deleted.');
  const updated = await prisma.user.update({
    where: { id: u.id },
    data: { status: u.statusBeforeArchive ?? 'SUSPENDED', statusBeforeArchive: null, archivedAt: null, archivedById: null, archiveReason: null },
    include: withPeople,
  });
  await logActivity(req, { module: 'Members', action: 'Restored member', detail: `${label(u)} — now ${updated.status === 'APPROVED' ? 'active' : updated.status.toLowerCase()}` });
  res.json(adminMember(updated));
});

const editSchema = z.object({
  name: zText(120).transform(plainName).refine(Boolean, 'Enter the name without “Adv” — the site adds it after the name.'), // saved without the title, as at sign-up
  enrolmentNo: zText(40).transform(normaliseEnrolment),
  enrolmentYear: zInt.min(1950).max(2100),
  memberSince: zOptDate,
  dateOfBirth: zOptDate,
  fatherName: zOptText(120),
  mobile: z.string().transform(normaliseMobile).refine(Boolean, 'Enter a 10-digit mobile number.'),
  // '' removes it. A refine rather than "email or ''": a clear message, and the other checks still run.
  email: z.string().trim().max(120)
    .refine((s) => s === '' || z.email().safeParse(s).success, 'Enter a valid email address.')
    .transform((s) => s.toLowerCase() || null),
  chamber: zOptText(20),
  practiceArea: zOptText(60),
  focus: zOptText(160),
  address: zOptText(200),
  residence: zOptText(120),
  bloodGroup: zOptText(5),
  lifeMember: zBool,
  afterRetirement: zBool,
  showInDirectory: zBool,
}).partial();

router.patch('/:id', requirePermission('members.edit'), async (req, res) => {
  const b = parse(editSchema, req.body);
  const data = { ...b, memberSince: b.memberSince === undefined ? undefined : toDate(b.memberSince), dateOfBirth: b.dateOfBirth === undefined ? undefined : toDate(b.dateOfBirth) };
  await findMember(req);
  const u = await prisma.user.update({ where: { id: req.params.id }, data, include: withPeople });
  await logActivity(req, { module: 'Members', action: 'Edited member', detail: `${label(u)} — ${Object.keys(b).join(', ')}` });
  res.json(adminMember(u));
});

// ── The member's photo (e-Directory, ID card). Members can also set their own in My Profile (routes/me.js). ──
/** Checked before the upload is read, so a refused request leaves no file behind. */
const loadMember = async (req, _res, next) => { req.member = await findMember(req); next(); };

/** Multipart: "photo" (JPG, PNG or WebP). Replaces the current one. */
router.post('/:id/photo', requirePermission('members.edit'), loadMember, upload({ folder: 'photos', kind: 'image' }).single('photo'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Choose a photo to upload.');
  const photoUrl = fileUrl(req.file, 'photos');
  let u;
  try {
    u = await prisma.user.update({ where: { id: req.member.id }, data: { photoUrl }, include: withPeople });
  } catch (err) {
    removePublicFile(photoUrl); // not saved: don't keep the file
    throw err;
  }
  removePublicFile(req.member.photoUrl);
  await logActivity(req, { module: 'Members', action: req.member.photoUrl ? 'Changed member photo' : 'Added member photo', detail: label(u) });
  res.json(adminMember(u));
});

router.delete('/:id/photo', requirePermission('members.edit'), loadMember, async (req, res) => {
  const u = await prisma.user.update({ where: { id: req.member.id }, data: { photoUrl: null }, include: withPeople });
  if (req.member.photoUrl) {
    removePublicFile(req.member.photoUrl);
    await logActivity(req, { module: 'Members', action: 'Removed member photo', detail: label(u) });
  }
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

/**
 * Add an existing member directly (already a DBA member — no approval queue). President only.
 * The Add member form (frontend admin/Members.jsx, checkNewMember) checks the same rules first.
 * sendEmail: also email the member the sign-in page, their enrolment no. and the temporary password.
 */
const createSchema = editSchema.required({ name: true, enrolmentNo: true, mobile: true }).extend({
  name: zText(120).transform(plainName).refine(Boolean, 'Enter the name without “Adv” — the site adds it after the name.'),
  memberSince: z.string().trim().min(1, { error: 'This field is required.', abort: true }).refine(isDateString, 'Enter a valid date.'),
  sendEmail: zBool.optional(),
}).superRefine((b, ctx) => {
  // Checks across fields — each only when the fields it uses are valid on their own.
  const issue = (path, message) => ctx.addIssue({ code: 'custom', path: [path], message });
  const thisYear = Number(today().slice(0, 4));
  const year = Number.isInteger(b.enrolmentYear) && b.enrolmentYear >= 1950 ? b.enrolmentYear : null;
  const yearOk = year !== null && year <= thisYear;
  if (year !== null && !yearOk) issue('enrolmentYear', `Enter a year between 1950 and ${thisYear}.`);
  const badNumber = typeof b.enrolmentNo === 'string' && b.enrolmentNo ? enrolmentProblem(b.enrolmentNo, yearOk ? year : null) : null; // P/… before 2021, PH/… from 2021
  if (badNumber) issue('enrolmentNo', badNumber);
  const inNumber = typeof b.enrolmentNo === 'string' ? b.enrolmentNo.match(/\/(\d{4})$/)?.[1] : undefined; // P/1234/2015 → 2015
  if (yearOk && inNumber && Number(inNumber) !== year) issue('enrolmentYear', `Doesn’t match the year in the enrolment number (${inNumber}).`);
  if (typeof b.memberSince === 'string' && isDateString(b.memberSince)) {
    if (b.memberSince > today()) issue('memberSince', 'Can’t be in the future.');
    else if (yearOk && b.memberSince < `${year}-01-01`) issue('memberSince', `Can’t be before the year of enrolment (${year}).`);
  }
  if (b.sendEmail && !b.email) issue('email', 'Enter the member’s email to send the sign-in details.');
});

router.post('/', requirePermission('members.import'), async (req, res) => {
  const { sendEmail, ...b } = parse(createSchema, req.body);

  // Already registered? Say which field(s), so the form can mark them.
  const clashes = await prisma.user.findMany({
    where: { OR: [{ enrolmentNo: b.enrolmentNo }, { mobile: b.mobile }, ...(b.email ? [{ email: b.email }] : [])] },
    select: { enrolmentNo: true, mobile: true, email: true },
  });
  const taken = [
    ['enrolmentNo', 'enrolment number', clashes.some((u) => u.enrolmentNo === b.enrolmentNo)],
    ['mobile', 'mobile number', clashes.some((u) => u.mobile === b.mobile)],
    ['email', 'email', Boolean(b.email) && clashes.some((u) => u.email === b.email)],
  ].filter(([, , hit]) => hit);
  if (taken.length) {
    throw new HttpError(409, `This ${taken[0][1]} is already registered.`, taken.map(([field, what]) => ({ field, message: `This ${what} is already registered.` })));
  }

  const temp = crypto.randomBytes(6).toString('base64url');
  const u = await createMember({
    data: {
      ...b, memberSince: toDate(b.memberSince), passwordHash: await bcrypt.hash(temp, 10),
      role: 'ADVOCATE', status: 'APPROVED', approvedById: req.user.id, approvedAt: new Date(),
    },
    include: withPeople,
  });

  // The member is added either way; the office still sees the password if the email fails.
  let email = null;
  if (sendEmail) {
    try {
      const office = await officeDetails();
      await sendMail({ to: u.email, ...memberSignInEmail({ name: u.name, enrolmentNo: u.enrolmentNo, password: temp, office }) });
      email = { sent: true, to: u.email };
    } catch (err) {
      console.error(`[mail] Sign-in details for ${label(u)} not sent:`, err.message);
      email = { sent: false, to: u.email, error: mailEnabled() ? 'The email could not be sent.' : 'Email is not set up on the server.' };
    }
  }
  const emailNote = email ? (email.sent ? ` — sign-in details emailed to ${email.to}` : ' — sign-in email not sent') : '';
  await logActivity(req, { module: 'Members', action: 'Added member', detail: `${label(u)}${emailNote}` });
  res.status(201).json({ member: adminMember(u), temporaryPassword: temp, email });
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
    const u = await createMember({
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
