// Sign in / out, registration, "who am I", change password.
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { isAdminRole, permissionsFor, ROLE_LABEL } from '../config/permissions.js';
import { HttpError, parse, zOptText, zText } from '../lib/http.js';
import { adminMember, barMemberId, enrolmentProblem, isRegistering, normaliseEnrolment, normaliseMobile, plainName, referenceNo } from '../lib/members.js';
import { isDateString, toDate, today } from '../lib/dates.js';
import { prisma } from '../lib/prisma.js';
import { clearSession, requireAuth, setSession } from '../middleware/auth.js';
import { discardUploads, fileUrl, uploadFields } from '../middleware/upload.js';
import { logActivity } from '../services/activity.js';
import { createRegistration, nextBarMemberNo } from '../services/barMemberNo.js';
import { verifyRecaptcha } from '../services/recaptcha.js';
import { NEW_MEMBER_CATEGORIES, emailLater, emailOfficeLater, registrationPath } from '../services/registration.js';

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
  await verifyRecaptcha(body.recaptchaToken, req.ip, 'login');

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

  // Only approved members get in: a new one after the President's final approval (services/registration.js).
  const blocked = {
    PENDING: 'Your registration is waiting for the Secretary’s approval. You can sign in after the President’s final approval.',
    AWAITING_PAYMENT: 'Your membership fee is due. You can sign in after the payment is verified and the President gives the final approval.',
    PAYMENT_SUBMITTED: 'Your payment is waiting for the Treasurer to verify it. You can sign in after the President’s final approval.',
    PAYMENT_VERIFIED: 'Your payment is verified. Your registration is waiting for the President’s final approval.',
    REJECTED: `Your registration was not approved${user.rejectionReason ? `: ${user.rejectionReason}` : '.'} Please contact the Bar office.`,
    SUSPENDED: 'Your account is suspended. Please contact the Bar office.',
    ARCHIVED: 'This account has been removed. Please contact the Bar office.',
  }[user.status];
  if (user.status !== 'APPROVED') {
    // The password was right, so they may have the link to their own registration page (status, payment).
    throw new HttpError(403, blocked ?? 'Your account is not active. Please contact the Bar office.', isRegistering(user) ? { registration: registrationPath(user.id) } : undefined);
  }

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

// Sign-up rules. The Register page checks the same rules first (frontend Auth.jsx,
// checkRegistration) so people see every message at once; these are the final word.
const required = (s) => s.trim().min(1, { error: 'This field is required.', abort: true }); // one message for an empty field
const YEAR_RE = /^\d{4}$/;
const yearInNumber = (enrolmentNo) => enrolmentNo.match(/\/(\d{4})$/)?.[1]; // P/1234/2015 → '2015'

const registerSchema = z.object({
  name: required(z.string()).max(120).transform(plainName).refine(Boolean, 'Enter your name without “Adv” — the site adds it after your name.'),
  enrolmentNo: required(z.string()).max(40).transform(normaliseEnrolment),
  enrolmentYear: required(z.string()).regex(YEAR_RE, 'Enter the year as 4 digits, e.g. 2015.').transform(Number),
  memberSince: required(z.string()).refine(isDateString, 'Enter a valid date.'),
  mobile: required(z.string()).max(20).transform(normaliseMobile).refine(Boolean, 'Enter a 10-digit mobile number.'),
  email: required(z.string()).max(120).pipe(z.email()).transform((s) => s.toLowerCase()),
  password: z.string().min(1, { error: 'This field is required.', abort: true }).min(8, 'Use at least 8 characters.').max(200),
  chamber: zOptText(20),
  planId: zOptText(40), // the subscription plan chosen: the membership fee to pay
  recaptchaToken: z.string().optional(),
}).superRefine((b, ctx) => {
  // Checks across fields — each only when the fields it uses are valid on their own.
  const issue = (path, message) => ctx.addIssue({ code: 'custom', path: [path], message });
  const thisYear = Number(today().slice(0, 4));
  const year = Number.isInteger(b.enrolmentYear) ? b.enrolmentYear : null;
  const yearOk = year !== null && year >= 1950 && year <= thisYear;
  if (year !== null && !yearOk) issue('enrolmentYear', `Enter a year between 1950 and ${thisYear}.`);
  const badNumber = typeof b.enrolmentNo === 'string' && b.enrolmentNo ? enrolmentProblem(b.enrolmentNo) : null;
  if (badNumber) issue('enrolmentNo', badNumber);
  const inNumber = typeof b.enrolmentNo === 'string' ? yearInNumber(b.enrolmentNo) : undefined;
  if (yearOk && inNumber && Number(inNumber) !== year) issue('enrolmentYear', `Doesn't match the year in your enrolment number (${inNumber}).`);
  if (typeof b.memberSince === 'string' && isDateString(b.memberSince)) {
    if (b.memberSince > today()) issue('memberSince', 'Can’t be in the future.');
    else if (yearOk && b.memberSince < `${year}-01-01`) issue('memberSince', `Can’t be before your year of enrolment (${year}).`);
  }
});

/** The Bar member ID the next approved member gets. The website no longer uses this. */
router.get('/next-member-id', async (_req, res) => {
  res.json({ barMemberId: barMemberId(await nextBarMemberNo()) });
});

/** Checks a registration and saves it, with its reference no. Throws if anything is wrong. */
async function register(req) {
  const document = req.files?.document?.[0];
  const photo = req.files?.photo?.[0];
  const body = parse(registerSchema, req.body);
  await verifyRecaptcha(body.recaptchaToken, req.ip, 'register');
  if (!document) {
    throw new HttpError(400, 'Please upload your enrolment certificate or Bar Council ID.', [{ field: 'document', message: 'Upload your enrolment certificate or Bar Council ID.' }]);
  }

  // The plans a new member can choose (none, if all are switched off: the form then shows no plans).
  const plans = await prisma.subscriptionPlan.findMany({ where: { active: true, category: { in: NEW_MEMBER_CATEGORIES } } });
  const plan = plans.find((p) => p.id === body.planId) ?? null;
  if (plans.length && !plan) {
    throw new HttpError(400, 'Please choose a subscription plan.', [{ field: 'planId', message: body.planId ? 'This plan is no longer available. Please choose another.' : 'Choose a subscription plan.' }]);
  }

  // Already registered? Say which field(s), so the form can mark them.
  const clashes = await prisma.user.findMany({
    where: { OR: [{ enrolmentNo: body.enrolmentNo }, { mobile: body.mobile }, { email: body.email }] },
    select: { enrolmentNo: true, mobile: true, email: true },
  });
  const taken = [
    ['enrolmentNo', 'enrolment number', clashes.some((u) => u.enrolmentNo === body.enrolmentNo)],
    ['mobile', 'mobile number', clashes.some((u) => u.mobile === body.mobile)],
    ['email', 'email', clashes.some((u) => u.email === body.email)],
  ].filter(([, , hit]) => hit);
  if (taken.length) {
    throw new HttpError(
      409,
      `This ${taken[0][1]} is already registered. Please sign in, or contact the Bar office.`,
      taken.map(([field, what]) => ({ field, message: `This ${what} is already registered. Please sign in, or contact the Bar office.` })),
    );
  }

  return createRegistration({
    data: {
      name: body.name,
      enrolmentNo: body.enrolmentNo,
      enrolmentYear: body.enrolmentYear,
      memberSince: toDate(body.memberSince),
      mobile: body.mobile,
      email: body.email,
      passwordHash: await bcrypt.hash(body.password, 10),
      chamber: body.chamber,
      registrationPlanId: plan?.id ?? null,
      afterRetirement: plan?.category === 'RETIRED', // chose the "After retirement" fees
      enrolmentDoc: document.path,
      photoUrl: photo ? fileUrl(photo, 'photos') : null,
      status: 'PENDING',
      role: 'ADVOCATE',
    },
  });
}

/** Multipart: fields above + "document" (enrolment certificate / Bar Council ID) + "photo" (optional, for the e-Directory and ID card). */
const registrationFiles = uploadFields({ document: { folder: 'enrolment', kind: 'document', isPrivate: true }, photo: { folder: 'photos', kind: 'image' } });
router.post('/register', limiter, registrationFiles, async (req, res) => {
  let user;
  try {
    user = await register(req);
  } catch (err) {
    await discardUploads(req);
    throw err;
  }
  const ref = referenceNo(user.registrationNo);
  await logActivity(req, {
    user: { id: user.id, name: user.name, role: 'ADVOCATE' },
    module: 'Members',
    action: 'Registered',
    detail: `${user.name} (${user.enrolmentNo}, ${ref}) — waiting for Secretary`,
  });
  emailLater(req, user.id); // the welcome email
  emailOfficeLater(req, user.id); // tells the Bar office
  res.status(201).json({
    ok: true,
    referenceNo: ref,
    registration: registrationPath(user.id), // the member's own registration page
    message: `Registration received. Your reference number is ${ref}. It is now waiting for the Secretary’s approval.`,
  });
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
