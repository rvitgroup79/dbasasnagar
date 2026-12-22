// Admin → Members: approval of new registrations (Secretary → President → payment → Treasurer, services/registration.js),
// member records, password reset and bulk import of the existing register.
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { HttpError, ilike, notFound, paging, parse, zBool, zInt, zOptDate, zOptText, zText } from '../../lib/http.js';
import { MEMBER_DOCUMENTS, PH_FROM_YEAR, REGISTRATION_STATUSES, adminMember, advName, enrolmentProblem, enrolmentWhere, sameEnrolment, membershipFilter, normaliseEnrolment, normaliseMobile, paidUpFilter, parseBarMemberId, parseReferenceNo, plainName } from '../../lib/members.js';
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
import { PhotoError, driveFileId, eachLimited, fetchDrivePhoto, saveDrivePhoto } from '../../services/drivePhotos.js';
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
    else if (/^PH?\s*\/\s*\d{1,6}(\s*\/\s*\d{4})?$/i.test(q.trim())) and.push(enrolmentWhere(q));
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

// The blank sheet: the same columns as the Bar's Google Form (its responses sheet imports as it is). Member Since,
// Practice Area and Blood Group columns are still read when a sheet has them. Header names are what parseMemberRows (services/excel.js) looks for.
const TEMPLATE_COLUMNS = [
  { header: 'Name of Advocate', width: 26, example: 'Jasbir Singh', help: 'Required. Without “Adv” — the site adds it.' },
  { header: 'Email', width: 28, example: 'jasbir.singh@example.com', help: 'Optional.' },
  { header: 'Phone Number', width: 16, example: '9876543210', help: 'Optional. Used when Mobile (WhatsApp) is empty.' },
  { header: 'Mobile (WhatsApp)', width: 18, example: '9876543210', help: '10 digits. A row needs a mobile number or an enrolment no.' },
  { header: 'Enrolment No. (e.g., P/12345/yyyy or PH/12345/yyyy)', width: 26, example: 'P/00872/2015', help: 'P/ (enrolled before 2021) or PH/ (from 2021), number, year — P/872/2015 is saved as P/00872/2015.' },
  { header: 'Residential Address', width: 34, example: '#2559-FF, Sector 65A, SAS Nagar', help: 'Optional.' },
  { header: 'Office address (Required)', width: 34, example: 'Same as above', help: '“Same as above” copies the residential address.' },
  { header: 'Chamber no. of the advocate', width: 18, example: '92 Temp. Chambers', help: 'Optional. Up to 20 characters.' },
  { header: 'Upload Your Photo', width: 40, example: 'https://drive.google.com/open?id=…', help: 'Optional. A Google Drive link, shared as “Anyone with the link”. JPG, PNG or WebP.' },
];

router.get('/import/template', requirePermission('members.import'), async (_req, res) => {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Members');
  ws.columns = TEMPLATE_COLUMNS.map(({ header, width }) => ({ header, width, style: { numFmt: '@' } })); // text: keeps 0s and slashes as typed
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF16202A' } };
  head.alignment = { vertical: 'middle', wrapText: true };
  head.height = 32;
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  // No example row here: it would be imported as a member. The examples are on the How to fill sheet.

  const help = wb.addWorksheet('How to fill');
  help.columns = [{ header: 'Column', key: 'c', width: 52 }, { header: 'Example', key: 'e', width: 34 }, { header: 'How to fill (this sheet is not imported)', key: 'h', width: 90 }];
  help.getRow(1).font = { bold: true };
  TEMPLATE_COLUMNS.forEach(({ header, example: e, help: h }) => help.addRow({ c: header, e, h }));
  help.addRow({});
  [
    'One row per member. The Google Form responses sheet (File → Download → .xlsx or .csv) can be imported as it is.',
    'Admin → Members → Import → Check sheet lists every row and any problem before anything is saved.',
    'Members already registered (same enrolment no., mobile or email) are not added again: only their empty details are filled in.',
    'New members get a BAR ID; they sign in after the office gives them a password (Reset password).',
  ].forEach((h) => help.addRow({ c: '', h }));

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
  address: zOptText(300),
  residence: zOptText(300),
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
  // Only the form (P/ or PH/ and up to 5 digits): an existing member's number is saved as written even when P/ or PH/
  // doesn't go with the year (as in the Excel import; the form shows a note). Sign-up still refuses it.
  const badNumber = typeof b.enrolmentNo === 'string' && b.enrolmentNo ? enrolmentProblem(b.enrolmentNo.replace(/\/\d{4}$/, ''), null) : null;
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
    where: { OR: [enrolmentWhere(b.enrolmentNo), { mobile: b.mobile }, ...(b.email ? [{ email: b.email }] : [])] },
    select: { enrolmentNo: true, mobile: true, email: true },
  });
  const taken = [
    ['enrolmentNo', 'enrolment number', clashes.some((u) => sameEnrolment(u.enrolmentNo, b.enrolmentNo))],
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

// ── Bulk import of the existing register (Excel / CSV, or the Bar's Google Form responses sheet) ──

const IMPORT_FILLS = ['enrolmentYear', 'memberSince', 'mobile', 'email', 'chamber', 'practiceArea', 'bloodGroup', 'address', 'residence'];
const IMPORT_FIELD_LABEL = {
  enrolmentYear: 'enrolment year', memberSince: 'member since', mobile: 'mobile', email: 'email', chamber: 'chamber',
  practiceArea: 'practice area', bloodGroup: 'blood group', address: 'office address', residence: 'residential address', photo: 'photo',
};
const BLOOD_GROUP_RE = /^(A|B|AB|O)[+-]$/;
const isEmail = (s) => z.email().safeParse(s).success;

/**
 * One row of the sheet → { value } with the data to save, or { problems } (why the row can't be imported).
 * The same rules as Add member: P/… before 2021, PH/… from 2021, a 10-digit mobile, a valid email.
 * "P/872/1990" → enrolmentNo "P/00872", enrolmentYear 1990 (saved without the year, as at sign-up).
 */
function checkImportRow(m) {
  const problems = [];
  const thisYear = Number(today().slice(0, 4));

  let enrolmentNo = null;
  let year = null;
  let note = null;
  if (m.enrolmentYear) {
    year = /^\d{4}$/.test(m.enrolmentYear) ? Number(m.enrolmentYear) : NaN;
    if (!(year >= 1950 && year <= thisYear)) problems.push(`enrolment year “${m.enrolmentYear}” is not a year from 1950 to ${thisYear}`);
  }
  if (m.enrolmentNo) {
    const parts = normaliseEnrolment(m.enrolmentNo).match(/^(P|PH)\/(\d{5})(?:\/(\d{4}))?$/);
    if (!parts) problems.push(`enrolment no. “${m.enrolmentNo}” should be like P/12345 or PH/12345/2022`);
    else {
      enrolmentNo = `${parts[1]}/${parts[2]}`;
      const inNumber = parts[3] ? Number(parts[3]) : null;
      if (inNumber && (inNumber < 1950 || inNumber > thisYear)) problems.push(`the year in enrolment no. “${m.enrolmentNo}” looks wrong`);
      else if (inNumber && Number.isFinite(year) && year && year !== inNumber) problems.push(`enrolment year ${year} doesn’t match the year in the enrolment no. (${inNumber})`);
      else {
        if (inNumber) year = inNumber;
        // P/ before 2021, PH/ from 2021: the register is imported as the advocates wrote it, with a note to check.
        if (enrolmentProblem(enrolmentNo, Number.isFinite(year) ? year : null)) note = `${parts[1]}/ number with the year ${year} (P/ before ${PH_FROM_YEAR}, PH/ from ${PH_FROM_YEAR}) — imported as written, please check`;
      }
    }
  }

  // Mobile (WhatsApp) first; the Phone column when that is empty or not a mobile number.
  const mobile = normaliseMobile(m.mobile) ?? normaliseMobile(m.phone);
  if (!mobile && (m.mobile || m.phone)) problems.push(`mobile “${m.mobile || m.phone}” is not a 10-digit number`);
  if (m.email && !isEmail(m.email)) problems.push(`email “${m.email}” is not valid`);
  if (m.memberSinceText && !m.memberSince) problems.push(`member since “${m.memberSinceText}” is not a date (use DD-MM-YYYY)`);
  else if (m.memberSince && m.memberSince > today()) problems.push('member since is in the future');
  if (m.bloodGroup && !BLOOD_GROUP_RE.test(m.bloodGroup)) problems.push(`blood group “${m.bloodGroup}” should be like B+ or O-`);
  if (m.name.length > 120) problems.push('the name is longer than 120 characters');
  if (m.chamber && m.chamber.length > 20) problems.push('the chamber is longer than 20 characters');
  if (m.photo && !driveFileId(m.photo)) problems.push('the photo is not a Google Drive link');
  if (!enrolmentNo && !mobile) problems.push('needs an enrolment no. or a mobile number');
  if (problems.length) return { problems };

  return {
    note,
    value: {
      name: m.name, enrolmentNo, enrolmentYear: Number.isFinite(year) ? year : null, memberSince: m.memberSince, mobile, email: m.email,
      chamber: m.chamber, practiceArea: m.practiceArea, bloodGroup: m.bloodGroup, address: m.address?.slice(0, 300) ?? null, residence: m.residence?.slice(0, 300) ?? null,
      photo: m.photo,
    },
  };
}

/** Saved enrolment numbers this one may be under: "P/872" and, with the year known, the old style "P/872/1990". */
const enrolmentForms = (no, year) => (no ? [no, ...(year ? [`${no}/${year}`] : [])] : []);

/**
 * Bulk import of the existing register from Excel / CSV. ?dryRun=1 only checks the sheet (nothing is saved).
 * - New advocates are added as APPROVED members with the next BAR ID and no password yet (the office
 *   gives one with Reset password).
 * - A member already registered (same enrolment no., mobile or email) is not added again: their empty
 *   details are filled in from the sheet (nothing they have is changed).
 * - Photos (Google Drive links) are downloaded after the answer, into uploads/photos.
 */
router.post('/import', requirePermission('members.import'), upload({ kind: 'sheet', memory: true }).single('file'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Choose the Excel file.');
  const { members, errors } = parseMemberRows(await readSheet(req.file.buffer, req.file.originalname));
  const dryRun = req.query.dryRun === '1';
  const created = [];
  const updated = [];
  const skipped = [];
  const notes = []; // imported, but worth a look
  const photoJobs = []; // { userId, link, row, name }
  const seen = new Map(); // "enrolment:P/872" | "mobile:+91…" | "email:…" → the row that had it first

  for (const m of members) {
    const { value: v, problems, note } = checkImportRow(m);
    if (problems) { errors.push({ row: m.row, message: `${m.name}: ${problems.join('; ')}` }); continue; }
    if (note) notes.push({ row: m.row, name: m.name, message: note });

    // The same advocate twice in the sheet: the first row counts.
    const keys = [v.enrolmentNo && `enrolment:${v.enrolmentNo}`, v.mobile && `mobile:${v.mobile}`, v.email && `email:${v.email}`].filter(Boolean);
    const twice = keys.find((k) => seen.has(k));
    if (twice) { skipped.push({ row: m.row, name: m.name, reason: `same ${twice.split(':')[0] === 'enrolment' ? 'enrolment no.' : twice.split(':')[0]} as row ${seen.get(twice).row} (${seen.get(twice).name}) — only the first row is imported` }); continue; }
    keys.forEach((k) => seen.set(k, { row: m.row, name: m.name }));

    const or = [
      ...enrolmentForms(v.enrolmentNo, v.enrolmentYear).map((enrolmentNo) => ({ enrolmentNo })),
      v.mobile && { mobile: v.mobile }, v.email && { email: v.email },
    ].filter(Boolean);
    const found = await prisma.user.findMany({ where: { OR: or }, take: 3 });

    if (found.length > 1) {
      errors.push({ row: m.row, message: `${m.name}: the enrolment no., mobile and email belong to different members (${found.map(label).join(', ')}) — check the row` });
      continue;
    }

    if (found.length === 1) {
      const u = found[0];
      if (u.role !== 'ADVOCATE' || !['APPROVED', 'SUSPENDED'].includes(u.status)) {
        skipped.push({ row: m.row, name: m.name, reason: u.role !== 'ADVOCATE' ? 'an office login' : u.status === 'ARCHIVED' ? 'a deleted member' : 'registration in progress' });
        continue;
      }
      // Fill in only what the member doesn't have. Mobile and email only when no one else has them.
      const fill = {};
      for (const f of IMPORT_FILLS) {
        if (v[f] == null || (u[f] != null && u[f] !== '')) continue;
        if ((f === 'mobile' || f === 'email') && (await prisma.user.findFirst({ where: { [f]: v[f] }, select: { id: true } }))) continue;
        fill[f] = f === 'memberSince' ? toDate(v[f]) : v[f];
      }
      const addPhoto = Boolean(v.photo && !u.photoUrl);
      const what = [...Object.keys(fill), ...(addPhoto ? ['photo'] : [])].map((f) => IMPORT_FIELD_LABEL[f]);
      if (!what.length) { skipped.push({ row: m.row, name: m.name, reason: 'already registered, nothing new' }); continue; }
      if (!dryRun && Object.keys(fill).length) await prisma.user.update({ where: { id: u.id }, data: fill });
      if (addPhoto) photoJobs.push({ userId: u.id, link: v.photo, row: m.row, name: m.name });
      updated.push({ row: m.row, name: m.name, id: u.id, fields: what });
      continue;
    }

    if (dryRun) {
      if (v.photo) photoJobs.push({ link: v.photo, row: m.row, name: m.name });
      created.push({ row: m.row, name: m.name });
      continue;
    }
    const { photo, ...data } = v;
    const u = await createMember({
      data: {
        ...data, memberSince: data.memberSince ? toDate(data.memberSince) : null,
        passwordHash: '!', // no password yet — set with "reset password"
        role: 'ADVOCATE', status: 'APPROVED', approvedById: req.user.id, approvedAt: new Date(),
      },
    });
    if (photo) photoJobs.push({ userId: u.id, link: photo, row: m.row, name: m.name });
    created.push({ row: m.row, name: u.name, id: u.id });
  }

  // Check: can Google Drive give us the photos? One try tells whether the folder is shared.
  let photoWarning = null;
  if (dryRun && photoJobs.length) {
    try { await fetchDrivePhoto(photoJobs[0].link); } catch (err) {
      photoWarning = `Photo of ${photoJobs[0].name} (row ${photoJobs[0].row}): ${err instanceof PhotoError ? err.message : 'could not be downloaded'}.`;
    }
  }

  if (!dryRun) await logActivity(req, { module: 'Members', action: 'Imported members', detail: `${req.file.originalname} — ${created.length} added, ${updated.length} updated, ${skipped.length} skipped, ${errors.length} with problems` });
  res.json({ dryRun, created: created.length, updated, skipped, errors, notes, rows: created, photos: photoJobs.length, photoWarning });

  if (!dryRun && photoJobs.length) savePhotosAfterImport(req, photoJobs);
});

/** After the import has answered: download the photos (a few at a time) and log how it went. */
async function savePhotosAfterImport(req, jobs) {
  const results = await eachLimited(jobs, 4, async (job) => {
    const url = await saveDrivePhoto(job.link);
    // Not if a photo was added meanwhile.
    const { count } = await prisma.user.updateMany({ where: { id: job.userId, photoUrl: null }, data: { photoUrl: url } });
    if (!count) removePublicFile(url);
    return { saved: count > 0 };
  });
  const failed = jobs.map((job, i) => ({ job, err: results[i]?.error })).filter((r) => r.err);
  failed.forEach(({ job, err }) => console.warn(`[import] Photo of ${job.name} (row ${job.row}) not saved: ${err.message}`));
  const saved = results.filter((r) => r?.saved).length;
  const detail = `${saved} saved${failed.length ? `, ${failed.length} not saved — ${failed.slice(0, 10).map(({ job, err }) => `row ${job.row} ${job.name}: ${err instanceof PhotoError ? err.message : 'error'}`).join('; ')}${failed.length > 10 ? '; …' : ''}` : ''}`;
  await logActivity(req, { module: 'Members', action: 'Imported member photos', detail });
}

export default router;
