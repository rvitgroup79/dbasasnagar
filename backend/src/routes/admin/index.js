// /api/admin — everything here needs an admin role (President, Secretary,
// Treasurer, Office staff); each route then checks its own permission.
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../../config/env.js';
import { ADMIN_ROLES, PERMISSIONS, PERMISSION_INFO, ROLE_LABEL, ROLE_NOTE, can, defaultCan, permissionsFor } from '../../config/permissions.js';
import { HttpError, ilike, notFound, paging, parse, zText } from '../../lib/http.js';
import { addDays, financialYear, istDateTime, monthEnd, monthStart, toDate, today, ymd } from '../../lib/dates.js';
import { membershipFilter, normaliseMobile, paidUpFilter, titleAfter } from '../../lib/members.js';
import { prisma } from '../../lib/prisma.js';
import { requireAdmin, requirePermission } from '../../middleware/auth.js';
import { logActivity } from '../../services/activity.js';
import { mailEnabled } from '../../services/mail.js';
import { loadPermissions, syncRolesAndPermissions } from '../../services/permissions.js';
import { razorpayConfigured } from '../../services/payments.js';
import { channelLink } from '../../services/channel.js';
import { whatsappConfigured } from '../../services/whatsapp.js';
import accounts from './accounts.js';
import courts from './courts.js';
import etickets from './etickets.js';
import members from './members.js';
import onlineOrders from './onlineOrders.js';
import subscriptions from './subscriptions.js';
import whatsapp from './whatsapp.js';

const router = Router();
router.use(requireAdmin);

router.use('/members', members);
router.use('/subscriptions', subscriptions);
router.use('/accounts', accounts);
router.use('/etickets', etickets);
router.use('/online-orders', onlineOrders); // Donations & Tickets sent from the website
router.use('/courts', courts); // Website Content → Courts: the list in the e-Diary case form
router.use('/whatsapp', whatsapp); // Send to WhatsApp: the office's own number

const activityOut = (a) => ({ id: a.id, at: istDateTime(a.at), userId: a.userId, user: a.userName, role: a.role, type: a.module, action: a.action, detail: a.detail });

// ── Super Admin dashboard ────────────────────────────────────
// Each block is included only if the signed-in role may see it.
router.get('/dashboard', requirePermission('dashboard.view'), async (req, res) => {
  const role = req.user.role;
  const t = today();
  const T = toDate(t);
  const out = { role: ROLE_LABEL[role], permissions: permissionsFor(role) };
  const jobs = [];

  if (can(role, 'members.view')) {
    jobs.push((async () => {
      const adv = { role: 'ADVOCATE', status: 'APPROVED' };
      const [total, regular, provisional, pendingSecretary, awaitingPayment, pendingTreasurer, pendingPresident, paidUp, newThisMonth] = await Promise.all([
        prisma.user.count({ where: adv }),
        prisma.user.count({ where: { ...adv, ...membershipFilter('Regular') } }),
        prisma.user.count({ where: { ...adv, ...membershipFilter('Provisional') } }),
        prisma.user.count({ where: { role: 'ADVOCATE', status: 'PENDING' } }),
        prisma.user.count({ where: { role: 'ADVOCATE', status: 'AWAITING_PAYMENT' } }),
        prisma.user.count({ where: { role: 'ADVOCATE', status: 'PAYMENT_SUBMITTED' } }),
        prisma.user.count({ where: { role: 'ADVOCATE', status: { in: ['RECOMMENDED', 'PAYMENT_VERIFIED'] } } }),
        prisma.user.count({ where: { ...adv, ...paidUpFilter() } }),
        prisma.user.count({ where: { ...adv, approvedAt: { gte: toDate(monthStart(t)) } } }),
      ]);
      out.members = { total, regular, provisional, pendingSecretary, awaitingPayment, pendingTreasurer, pendingPresident, paidUp, duesPending: total - paidUp, newThisMonth };
    })());
  }
  if (can(role, 'subscriptions.view')) {
    jobs.push((async () => {
      const [month, verify] = await Promise.all([
        prisma.payment.aggregate({ where: { status: 'PAID', paidAt: { gte: toDate(monthStart(t)) } }, _sum: { amount: true }, _count: true }),
        prisma.payment.count({ where: { status: 'SUBMITTED' } }),
      ]);
      out.subscriptions = { collectedThisMonth: month._sum.amount ?? 0, paymentsThisMonth: month._count, awaitingVerification: verify };
    })());
  }
  if (can(role, 'accounts.view')) {
    jobs.push((async () => {
      const fy = financialYear(t);
      const sums = await prisma.ledgerEntry.groupBy({ by: ['kind'], where: { date: { gte: toDate(fy.start), lte: toDate(fy.end) } }, _sum: { amount: true } });
      const income = sums.find((s) => s.kind === 'income')?._sum.amount ?? 0;
      const expense = sums.find((s) => s.kind === 'expense')?._sum.amount ?? 0;
      out.accounts = { fy: fy.label, income, expense, balance: income - expense };
    })());
  }
  if (can(role, 'etickets.view')) {
    jobs.push((async () => {
      const [d, m] = await Promise.all([
        prisma.ticketSale.aggregate({ where: { date: T }, _sum: { quantity: true, amount: true } }),
        prisma.ticketSale.aggregate({ where: { date: { gte: toDate(monthStart(t)) } }, _sum: { quantity: true, amount: true } }),
      ]);
      out.etickets = { today: d._sum.quantity ?? 0, todayAmount: d._sum.amount ?? 0, thisMonth: m._sum.quantity ?? 0, thisMonthAmount: m._sum.amount ?? 0 };
    })());
  }
  if (can(role, 'activity.view')) {
    jobs.push(prisma.activityLog.findMany({ orderBy: { at: 'desc' }, take: 10 }).then((rows) => { out.recentActivity = rows.map(activityOut); }));
  }
  if (can(role, 'contact.view')) {
    jobs.push(prisma.contactMessage.count({ where: { handled: false } }).then((n) => { out.unreadMessages = n; }));
  }
  jobs.push(
    prisma.judgeLeave.findMany({ where: { from: { lte: T }, to: { gte: T } }, include: { officer: true } })
      .then((rows) => { out.judgesOnLeave = rows.map((l) => ({ name: l.officer.name, designation: l.officer.designation, room: l.officer.room, to: ymd(l.to), note: l.note })); }),
    prisma.event.findMany({ where: { date: { gte: T } }, orderBy: { date: 'asc' }, take: 3 })
      .then((rows) => { out.upcomingEvents = rows.map((e) => ({ id: e.id, date: ymd(e.date), title: e.title, place: e.place })); }),
    prisma.holiday.findMany({ where: { date: { gte: T, lte: toDate(addDays(t, 60)) } }, orderBy: { date: 'asc' }, take: 3 })
      .then((rows) => { out.upcomingHolidays = rows.map((h) => ({ date: ymd(h.date), name: h.name, type: h.type })); }),
    prisma.notice.findMany({ orderBy: { date: 'desc' }, take: 3 })
      .then((rows) => { out.latestNotices = rows.map((n) => ({ id: n.id, no: n.number, date: ymd(n.date), title: n.title, tag: n.tag, reach: n.reach })); }),
  );
  await Promise.all(jobs);
  out.integrations = { whatsapp: whatsappConfigured(), razorpay: razorpayConfigured() };
  res.json(out);
});

// ── Reports (aggregates for the Reports page) ───────────────
router.get('/reports', requirePermission('members.view'), async (req, res) => {
  const role = req.user.role;
  const t = today();
  const adv = { role: 'ADVOCATE', status: 'APPROVED' };
  const out = { whatsappLive: whatsappConfigured() }; // the delivery report is only for Meta's API
  const jobs = [
    (async () => {
      const [byArea, total, regular, paidUp] = await Promise.all([
        prisma.user.groupBy({ by: ['practiceArea'], where: adv, _count: true }),
        prisma.user.count({ where: adv }),
        prisma.user.count({ where: { ...adv, ...membershipFilter('Regular') } }),
        prisma.user.count({ where: { ...adv, ...paidUpFilter() } }),
      ]);
      out.members = {
        total, regular, provisional: total - regular, paidUp, duesPending: total - paidUp,
        byArea: byArea.map((a) => ({ area: a.practiceArea || 'Not given', count: a._count })).sort((a, b) => b.count - a.count),
      };
    })(),
  ];
  if (can(role, 'accounts.view')) {
    jobs.push((async () => {
      const fy = financialYear(t);
      const byHead = await prisma.ledgerEntry.groupBy({ by: ['kind', 'head'], where: { date: { gte: toDate(fy.start), lte: toDate(fy.end) } }, _sum: { amount: true } });
      const heads = byHead.map((h) => ({ kind: h.kind, head: h.head, amount: h._sum.amount ?? 0 })).sort((a, b) => b.amount - a.amount);
      out.accounts = { fy: fy.label, heads };
    })());
  }
  if (can(role, 'subscriptions.view')) {
    jobs.push((async () => {
      const from = monthStart(addDays(monthStart(t), -330)); // first day of the month 11 months back
      const rows = await prisma.payment.findMany({ where: { status: 'PAID', paidAt: { gte: toDate(from) } }, select: { paidAt: true, amount: true } });
      const months = new Map();
      for (let d = from; d <= t; d = addDays(monthEnd(d), 1)) months.set(d.slice(0, 7), { month: d.slice(0, 7), amount: 0, count: 0 });
      for (const r of rows) {
        const m = months.get(istDateTime(r.paidAt).slice(0, 7));
        if (m) { m.amount += r.amount; m.count += 1; }
      }
      out.collections = [...months.values()];
    })());
  }
  await Promise.all(jobs);
  res.json(out);
});

// ── Activity log ─────────────────────────────────────────────

/** ?type= (module) &user= (userId) &from= &to= &q= &page= */
function activityWhere({ type, user, from, to, q }) {
  const where = {};
  if (type) where.module = type;
  if (user) where.userId = user;
  if (from || to) where.at = { ...(from && { gte: new Date(`${from}T00:00:00+05:30`) }), ...(to && { lte: new Date(`${to}T23:59:59.999+05:30`) }) };
  if (q) where.OR = [{ detail: ilike(q) }, { action: ilike(q) }, { userName: ilike(q) }];
  return where;
}

/** Activity log as Excel — same filters, up to 10,000 rows. */
router.get('/activity/export', requirePermission('activity.view'), async (req, res) => {
  const rows = await prisma.activityLog.findMany({ where: activityWhere(req.query), orderBy: { at: 'desc' }, take: 10000 });
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Activity');
  ws.columns = [['Date & time', 'at', 18], ['User', 'user', 26], ['Role', 'role', 14], ['Area', 'type', 16], ['Action', 'action', 26], ['Detail', 'detail', 60]]
    .map(([header, key, width]) => ({ header, key, width }));
  ws.getRow(1).font = { bold: true };
  rows.forEach((a) => ws.addRow(activityOut(a)));
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="dba-activity-${today()}.xlsx"`);
  res.send(Buffer.from(await wb.xlsx.writeBuffer()));
});

router.get('/activity', requirePermission('activity.view'), async (req, res) => {
  const where = activityWhere(req.query);
  const { skip, take, wrap } = paging(req.query, { defaultSize: 50 });
  const [rows, total, modules, people] = await Promise.all([
    prisma.activityLog.findMany({ where, orderBy: { at: 'desc' }, skip, take }),
    prisma.activityLog.count({ where }),
    prisma.activityLog.groupBy({ by: ['module'], orderBy: { module: 'asc' } }),
    prisma.activityLog.groupBy({ by: ['userId', 'userName', 'role'], where: { userId: { not: null } }, orderBy: { userName: 'asc' } }),
  ]);
  const users = [...new Map(people.map((p) => [p.userId, { id: p.userId, name: p.userName, role: p.role }])).values()];
  res.json({ ...wrap(rows.map(activityOut), total), types: modules.map((m) => m.module), users });
});

// ── Admin users & roles (President only) ─────────────────────

const userOut = (u) => ({
  id: u.id, name: u.name, photo: u.photoUrl, role: u.role, roleLabel: ROLE_LABEL[u.role], login: u.username ?? u.enrolmentNo ?? u.mobile,
  isMember: Boolean(u.enrolmentNo), // an advocate holding an office (vs. an office-only login)
  status: u.status, last: u.lastLoginAt ? istDateTime(u.lastLoginAt) : 'Never',
});

// What each role can do. The President changes it for the Secretary, Treasurer and Office staff
// (Admin Users → "What each role can do" → Edit permissions); the President always has everything.
// "Admin users and roles" stays President-only: whoever has it can change roles — make someone
// President, too — and so could give themselves every permission.
const EDITABLE_ROLES = ['SECRETARY', 'TREASURER', 'OFFICE_STAFF'];
const LOCKED_PERMISSIONS = ['users.manage'];
const PERMISSION_KEYS = Object.keys(PERMISSIONS);
const rolesOut = () => ADMIN_ROLES.map((r) => ({
  id: r, label: ROLE_LABEL[r], note: ROLE_NOTE[r],
  permissions: PERMISSION_KEYS.filter((p) => can(r, p)), // in force now (the database, else the defaults)
  defaults: PERMISSION_KEYS.filter((p) => defaultCan(r, p)), // src/config/permissions.js, for "Reset to defaults"
  editable: EDITABLE_ROLES.includes(r),
}));

router.get('/users', requirePermission('users.manage'), async (req, res) => {
  const rows = await prisma.user.findMany({ where: { role: { in: ADMIN_ROLES } }, orderBy: [{ role: 'desc' }, { name: 'asc' }] });
  res.json({
    users: rows.map(userOut),
    roles: rolesOut(),
    // Every permission, in config order, for the "What each role can do" table.
    permissions: PERMISSION_KEYS.map((id) => ({ id, ...PERMISSION_INFO[id], locked: LOCKED_PERMISSIONS.includes(id) })),
    canEditPermissions: req.user.role === 'PRESIDENT',
  });
});

/**
 * Save what the Secretary, Treasurer and Office staff can do: { grants: { SECRETARY: [keys], TREASURER: [...], OFFICE_STAFF: [...] } },
 * each role's full list. President only. Takes effect at once (other API processes within a minute);
 * a locked permission keeps its current grants whatever is sent.
 */
router.put('/roles/permissions', requirePermission('users.manage'), async (req, res) => {
  if (req.user.role !== 'PRESIDENT') throw new HttpError(403, 'Only the President can change what each role can do.');
  const keys = z.array(z.enum(PERMISSION_KEYS, { error: 'Unknown permission.' })).max(PERMISSION_KEYS.length);
  const { grants } = parse(z.object({ grants: z.object(Object.fromEntries(EDITABLE_ROLES.map((r) => [r, keys]))) }), req.body);

  // Grants link to the Permission and RoleDefinition rows: if the seeder has not filled them yet
  // (an empty database runs on the defaults), add them first — with the default grants.
  const [permsIn, rolesIn] = await Promise.all([
    prisma.permission.count({ where: { key: { in: PERMISSION_KEYS } } }),
    prisma.roleDefinition.count({ where: { role: { in: ADMIN_ROLES } } }),
  ]);
  if (permsIn < PERMISSION_KEYS.length || rolesIn < ADMIN_ROLES.length) await syncRolesAndPermissions(prisma);

  const current = await prisma.rolePermission.findMany({ where: { role: { in: EDITABLE_ROLES } }, select: { role: true, permissionKey: true } });
  const has = new Set(current.map((g) => `${g.role}|${g.permissionKey}`));
  const add = [];
  const remove = [];
  for (const role of EDITABLE_ROLES) {
    const want = new Set(grants[role]);
    for (const key of PERMISSION_KEYS) {
      if (LOCKED_PERMISSIONS.includes(key)) continue;
      const now = has.has(`${role}|${key}`);
      if (want.has(key) && !now) add.push({ role, permissionKey: key });
      if (!want.has(key) && now) remove.push({ role, permissionKey: key });
    }
  }
  if (add.length || remove.length) {
    await prisma.$transaction([
      ...(remove.length ? [prisma.rolePermission.deleteMany({ where: { OR: remove } })] : []),
      ...(add.length ? [prisma.rolePermission.createMany({ data: add, skipDuplicates: true })] : []),
    ]);
    await loadPermissions(); // in force now in this API process
    // "Secretary: + Post notices, − View income and expenses; Treasurer: …"
    const detail = EDITABLE_ROLES.map((role) => {
      const parts = [
        ...add.filter((g) => g.role === role).map((g) => `+ ${PERMISSION_INFO[g.permissionKey].label}`),
        ...remove.filter((g) => g.role === role).map((g) => `− ${PERMISSION_INFO[g.permissionKey].label}`),
      ];
      return parts.length ? `${ROLE_LABEL[role]}: ${parts.join(', ')}` : null;
    }).filter(Boolean).join('; ');
    await logActivity(req, { module: 'Admin users', action: 'Changed role permissions', detail });
  }
  res.json({ changed: add.length + remove.length, roles: rolesOut() });
});

/** Give an existing member an admin role (e.g. new Secretary after elections), or take it away (role ADVOCATE). */
router.patch('/users/:id/role', requirePermission('users.manage'), async (req, res) => {
  const { role } = parse(z.object({ role: z.enum([...ADMIN_ROLES, 'ADVOCATE']) }), req.body);
  const u = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!u) throw notFound('User');
  if (u.id === req.user.id && role !== 'PRESIDENT') throw new HttpError(400, 'You cannot remove your own President role. Ask the new President to do it.');
  if (role === 'ADVOCATE' && !u.enrolmentNo) throw new HttpError(400, 'Office staff accounts cannot become advocates — disable the account instead.');
  const updated = await prisma.user.update({ where: { id: u.id }, data: { role } });
  await logActivity(req, { module: 'Admin users', action: 'Changed role', detail: `${u.name}: ${ROLE_LABEL[u.role]} → ${ROLE_LABEL[role]}` });
  res.json(userOut(updated));
});

/** Create an office-staff login (no enrolment number). Returns a one-time password. */
router.post('/users', requirePermission('users.manage'), async (req, res) => {
  const b = parse(z.object({
    name: zText(120).transform(titleAfter), // "Adv. X" is saved as "X Adv"
    username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,30}$/, '3–30 letters, numbers, dot, dash or underscore'),
    role: z.enum(ADMIN_ROLES).default('OFFICE_STAFF'),
    mobile: z.string().optional().transform((v) => normaliseMobile(v)),
  }), req.body);
  const temp = crypto.randomBytes(6).toString('base64url');
  const u = await prisma.user.create({
    data: { name: b.name, username: b.username, role: b.role, mobile: b.mobile, status: 'APPROVED', showInDirectory: false, passwordHash: await bcrypt.hash(temp, 10) },
  });
  await logActivity(req, { module: 'Admin users', action: 'Added user', detail: `${u.name} (${u.username}) — ${ROLE_LABEL[u.role]}` });
  res.status(201).json({ user: userOut(u), temporaryPassword: temp });
});

router.post('/users/:id/disable', requirePermission('users.manage'), async (req, res) => {
  const u = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!u) throw notFound('User');
  if (u.id === req.user.id) throw new HttpError(400, 'You cannot disable your own account.');
  const updated = await prisma.user.update({ where: { id: u.id }, data: { status: u.status === 'SUSPENDED' ? 'APPROVED' : 'SUSPENDED' } });
  await logActivity(req, { module: 'Admin users', action: updated.status === 'SUSPENDED' ? 'Disabled user' : 'Enabled user', detail: u.name });
  res.json(userOut(updated));
});

/**
 * A new one-time password for an admin user who has forgotten theirs: shown once to the
 * President, who gives it to them; they change it after signing in (My Account). The old
 * password stops working at once. Your own password: My Account → Change password.
 */
router.post('/users/:id/reset-password', requirePermission('users.manage'), async (req, res) => {
  const u = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!u || !ADMIN_ROLES.includes(u.role)) throw notFound('Admin user');
  if (u.id === req.user.id) throw new HttpError(400, 'To change your own password, use My Account → Change password.');
  const temp = crypto.randomBytes(6).toString('base64url');
  await prisma.user.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(temp, 10) } });
  await logActivity(req, { module: 'Admin users', action: 'Reset password', detail: `${u.name} (${userOut(u).login})` });
  res.json({ user: userOut(u), temporaryPassword: temp });
});

/**
 * Delete an office login for good. Bar members who hold an office are not deleted
 * here (that would erase their member record and diary): change their role to Advocate.
 * The activity log keeps the person's name; notices, payments etc. they recorded stay.
 */
router.delete('/users/:id', requirePermission('users.manage'), async (req, res) => {
  const u = await prisma.user.findUnique({ where: { id: req.params.id }, include: { _count: { select: { payments: true, ticketsHeld: true } } } });
  if (!u || !ADMIN_ROLES.includes(u.role)) throw notFound('Admin user');
  if (u.id === req.user.id) throw new HttpError(400, 'You cannot delete your own account.');
  if (u.role === 'PRESIDENT') throw new HttpError(400, 'The President’s account cannot be deleted.');
  if (u.enrolmentNo) throw new HttpError(400, `${u.name} is a member of the Bar. To take away admin access, change their role to Advocate. Their member account stays.`);
  if (u._count.payments) throw new HttpError(409, `${u.name} has subscription payments on record, so the account cannot be deleted. Disable it instead.`);
  if (u._count.ticketsHeld) throw new HttpError(409, `${u.name} has been given e-tickets, so the account cannot be deleted: their stock and sales are on record. Take back the tickets they have left, then disable the account.`);
  await prisma.user.delete({ where: { id: u.id } });
  await logActivity(req, { module: 'Admin users', action: 'Deleted user', detail: `${u.name} (${u.username ?? u.mobile ?? u.id}) — ${ROLE_LABEL[u.role]}` });
  res.json({ ok: true, name: u.name });
});

/** Find members to promote to a role. */
router.get('/users/search', requirePermission('users.manage'), async (req, res) => {
  const q = String(req.query.q ?? '').trim();
  if (q.length < 2) return res.json([]);
  const rows = await prisma.user.findMany({ where: { status: 'APPROVED', OR: [{ name: ilike(q) }, { enrolmentNo: ilike(q) }] }, take: 10, orderBy: { name: 'asc' } });
  res.json(rows.map(userOut));
});

// ── Settings (President) ─────────────────────────────────────

router.get('/settings', requirePermission('settings.edit'), async (_req, res) => {
  const rows = await prisma.setting.findMany();
  res.json({
    ...Object.fromEntries(rows.map((r) => [r.key, r.value])),
    integrations: { whatsapp: whatsappConfigured(), razorpay: razorpayConfigured(), email: mailEnabled() },
    sendsFrom: config.mail.fromAddress, // gets the alerts while no address is saved for them
  });
});

// The messages match the Site Settings page, which checks the same rules before saving.
const atMost = (n) => ({ error: `Use at most ${n} characters.` });
const hasWords = (s) => /[\p{L}\p{N}]/u.test(s);
const zRequired = (max, msg) => z.string({ error: msg }).trim().min(1, { error: msg, abort: true }).max(max, atMost(max)).refine(hasWords, { error: msg });
/** Optional phone: blank, or digits with spaces, +, -, ( ) and `min`–15 digits. */
const zPhone = (min, msg) => z.string().trim().max(40, atMost(40))
  .refine((s) => s === '' || (/^\+?[\d\s()-]+$/.test(s) && s.replace(/\D/g, '').length >= min && s.replace(/\D/g, '').length <= 15), { error: msg }).optional();

const SETTINGS = {
  payment: z.object({
    upiId: z.string().trim().max(80, atMost(80)).refine((s) => s === '' || /^[\w.-]+@[\w.-]+$/.test(s), { error: 'Enter a UPI ID like name@bank, e.g. dbasasnagar@okaxis.' }),
    payeeName: zRequired(80, 'Enter the payee name.'),
    // Bank transfer, as a second way to pay: either all blank, or number, IFSC and bank.
    accountName: z.string().trim().max(80, atMost(80)).default(''),
    accountNo: z.string().trim().transform((s) => s.replace(/\s+/g, '')).refine((s) => s === '' || /^\d{9,18}$/.test(s), { error: 'Enter the account number: 9 to 18 digits.' }).default(''),
    ifsc: z.string().trim().toUpperCase().refine((s) => s === '' || /^[A-Z]{4}0[A-Z0-9]{6}$/.test(s), { error: 'Enter the 11-character IFSC, e.g. SBIN0001234.' }).default(''),
    bankName: z.string().trim().max(120, atMost(120)).default(''),
  }).superRefine((v, ctx) => {
    if (!v.accountNo && !v.ifsc && !v.bankName && !v.accountName) return;
    for (const [k, message] of [['accountNo', 'Enter the account number.'], ['ifsc', 'Enter the IFSC.'], ['bankName', 'Enter the bank and branch.']]) {
      if (!v[k]) ctx.addIssue({ code: 'custom', path: [k], message });
    }
  }),
  // Shown on the public website. A blank field ("") is saved, so the website hides it;
  // hours: one line per row, "Days: time".
  office: z.object({
    address: zRequired(300, 'Enter the office address.'),
    phone: zPhone(6, 'Enter a phone number, e.g. +91 172 000 0000.'),
    whatsapp: zPhone(10, 'Enter a mobile number with the country code, e.g. +91 98765 43210.'),
    email: z.string().trim().max(120, atMost(120)).refine((s) => s === '' || z.email().safeParse(s).success, { error: 'Enter a valid email address, e.g. office@example.com.' }).optional(),
    hours: z.string().trim().max(300, atMost(300)).optional(),
  }),
  // Who is told when someone registers on the website. Not public. Blank = the address the website's emails come from.
  alerts: z.object({
    registrationEmail: z.string().trim().toLowerCase().max(120, atMost(120)).refine((s) => s === '' || z.email().safeParse(s).success, { error: 'Enter a valid email address, e.g. office@example.com.' }),
  }),
  // The WhatsApp Channel. Blank = no channel: the Follow buttons are hidden. Only the link itself is
  // kept, also when WhatsApp's whole share text was pasted.
  channel: z.object({
    channelUrl: z.string().trim().max(500, atMost(500)).refine((s) => s === '' || channelLink(s), { error: 'Enter the channel’s link, e.g. https://whatsapp.com/channel/…' }).transform((s) => channelLink(s) ?? ''),
  }),
};

router.put('/settings/:key', requirePermission('settings.edit'), async (req, res) => {
  const schema = SETTINGS[req.params.key];
  if (!schema) throw new HttpError(400, `Unknown setting. Use one of: ${Object.keys(SETTINGS).join(', ')}`);
  const value = parse(schema, req.body);
  await prisma.setting.upsert({ where: { key: req.params.key }, update: { value }, create: { key: req.params.key, value } });
  await logActivity(req, { module: 'Settings', action: 'Updated settings', detail: req.params.key });
  res.json(value);
});

export default router;
