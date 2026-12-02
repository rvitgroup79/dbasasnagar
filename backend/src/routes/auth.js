// Sign in / out, registration, "who am I", change password.
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { isAdminRole, permissionsFor, ROLE_LABEL } from '../config/permissions.js';
import { HttpError, parse, zDate, zInt, zOptText, zText } from '../lib/http.js';
import { adminMember, normaliseMobile } from '../lib/members.js';
import { toDate, today } from '../lib/dates.js';
import { prisma } from '../lib/prisma.js';
import { clearSession, requireAuth, setSession } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import { logActivity } from '../services/activity.js';
import { verifyRecaptcha } from '../services/recaptcha.js';

const router = Router();

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait 15 minutes and try again.' },
});

export const sessionUser = (u) => ({
  ...adminMember(u),
  isAdmin: isAdminRole(u.role),
  permissions: permissionsFor(u.role),
});

/** Find a user by enrolment no., mobile, email or admin username. */
function findByIdentifier(identifier) {
  const id = identifier.trim();
  const or = [{ username: id.toLowerCase() }, { enrolmentNo: id.toUpperCase() }, { email: id.toLowerCase() }];
  const mobile = normaliseMobile(id);
  if (mobile && /^[+\d\s-]+$/.test(id)) or.push({ mobile });
  return prisma.user.findFirst({ where: { OR: or } });
}

// A fixed hash so a login for an unknown user takes as long as a real one.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

router.post('/login', limiter, async (req, res) => {
  const body = parse(z.object({
    identifier: zText(120),
    password: z.string().min(1).max(200),
    recaptchaToken: z.string().optional(),
    // The sign-in page's tab: "Bar office (admin)" or "Advocate".
    as: z.enum(['admin', 'advocate']).optional(),
  }), req.body);
  await verifyRecaptcha(body.recaptchaToken, req.ip);

  const user = await findByIdentifier(body.identifier);
  const ok = await bcrypt.compare(body.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw new HttpError(401, 'Wrong enrolment number / mobile or password.');

  // Each tab is for its own kind of account (checked only after the password, so it
  // reveals nothing to someone who doesn't have it). Office-bearers who are also
  // members (they have an enrolment no.) may use the Advocate tab to open their diary.
  const admin = isAdminRole(user.role);
  if (body.as === 'admin' && !admin) {
    throw new HttpError(403, 'This is an advocate account. Please sign in on the Advocate tab.');
  }
  if (body.as === 'advocate' && admin && !user.enrolmentNo) {
    throw new HttpError(403, 'This is a Bar office account. Please sign in on the Bar office (admin) tab.');
  }

  const blocked = {
    PENDING: 'Your registration is waiting for the Secretary’s approval.',
    RECOMMENDED: 'Your registration is waiting for the President’s final approval.',
    REJECTED: `Your registration was not approved${user.rejectionReason ? `: ${user.rejectionReason}` : '.'} Please contact the Bar office.`,
    SUSPENDED: 'Your account is suspended. Please contact the Bar office.',
  }[user.status];
  if (blocked) throw new HttpError(403, blocked);

  const updated = await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  setSession(res, updated);
  await logActivity(req, { user: updated, module: 'Sign-in', action: 'Signed in', detail: req.get('user-agent')?.slice(0, 120) ?? null });
  res.json({ user: sessionUser(updated), redirect: admin && body.as !== 'advocate' ? '/admin' : '/diary' });
});

router.post('/logout', (req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  res.json({ user: req.user ? sessionUser(req.user) : null });
});

const registerSchema = z.object({
  name: zText(120),
  enrolmentNo: zText(40).transform((s) => s.toUpperCase()),
  enrolmentYear: zInt.min(1950).max(Number(today().slice(0, 4))),
  memberSince: zDate.refine((d) => d <= today(), 'Cannot be in the future'),
  mobile: zText(20).transform(normaliseMobile).refine(Boolean, 'Enter a 10-digit mobile number'),
  email: z.email().max(120).transform((s) => s.toLowerCase()),
  password: z.string().min(8, 'Use at least 8 characters').max(200),
  chamber: zOptText(20),
  practiceArea: zOptText(60),
  recaptchaToken: z.string().optional(),
});

/** Multipart: fields above + "document" (enrolment certificate / Bar Council ID). */
router.post('/register', limiter, upload({ folder: 'enrolment', kind: 'document', isPrivate: true }).single('document'), async (req, res) => {
  const body = parse(registerSchema, req.body);
  await verifyRecaptcha(body.recaptchaToken, req.ip);
  if (!req.file) throw new HttpError(400, 'Please upload your enrolment certificate or Bar Council ID.');

  const clash = await prisma.user.findFirst({
    where: { OR: [{ enrolmentNo: body.enrolmentNo }, { mobile: body.mobile }, { email: body.email }] },
    select: { enrolmentNo: true, mobile: true, email: true },
  });
  if (clash) {
    const what = clash.enrolmentNo === body.enrolmentNo ? 'enrolment number' : clash.mobile === body.mobile ? 'mobile number' : 'email';
    throw new HttpError(409, `This ${what} is already registered. Please sign in, or contact the Bar office.`);
  }

  const user = await prisma.user.create({
    data: {
      name: body.name,
      enrolmentNo: body.enrolmentNo,
      enrolmentYear: body.enrolmentYear,
      memberSince: toDate(body.memberSince),
      mobile: body.mobile,
      email: body.email,
      passwordHash: await bcrypt.hash(body.password, 10),
      chamber: body.chamber,
      practiceArea: body.practiceArea,
      enrolmentDoc: req.file.path,
      status: 'PENDING',
      role: 'ADVOCATE',
    },
  });
  await logActivity(req, {
    user: { id: user.id, name: user.name, role: 'ADVOCATE' },
    module: 'Members',
    action: 'Registered',
    detail: `${user.name} (${user.enrolmentNo}) — waiting for Secretary`,
  });
  res.status(201).json({ ok: true, message: 'Registration received. The Bar office will verify and activate your account.' });
});

router.post('/change-password', requireAuth, async (req, res) => {
  const body = parse(z.object({ current: z.string().min(1), next: z.string().min(8, 'Use at least 8 characters').max(200) }), req.body);
  if (!(await bcrypt.compare(body.current, req.user.passwordHash))) throw new HttpError(400, 'Current password is wrong.');
  await prisma.user.update({ where: { id: req.user.id }, data: { passwordHash: await bcrypt.hash(body.next, 10) } });
  await logActivity(req, { module: 'Sign-in', action: 'Changed password' });
  res.json({ ok: true });
});

export { ROLE_LABEL };
export default router;
