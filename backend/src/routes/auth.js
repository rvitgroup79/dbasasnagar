// Sign in / out, registration, "who am I", change password.
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { isAdminRole, permissionsFor, ROLE_LABEL } from '../config/permissions.js';
import { HttpError, parse, zOptText, zText } from '../lib/http.js';
import { adminMember, barMemberId, enrolmentProblem, enrolmentWhere, sameEnrolment, isRegistering, normaliseEnrolment, normaliseMobile, parseBarMemberId, parseReferenceNo, plainName, referenceNo } from '../lib/members.js';
import { addYears, isDateString, today, toDate } from '../lib/dates.js';
import { prisma } from '../lib/prisma.js';
import { clearSession, requireAuth, setSession } from '../middleware/auth.js';
import { discardUploads, fileUrl, uploadFields } from '../middleware/upload.js';
import { logActivity } from '../services/activity.js';
import { createRegistration, nextBarMemberNo } from '../services/barMemberNo.js';
import { verifyRecaptcha } from '../services/recaptcha.js';
import { emailLater, joiningPlans, registrationPath } from '../services/registration.js';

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

/** Find a user by BAR ID (BAM/0001), enrolment no., reference no. (REF/0001), mobile, email or admin username. */
function findByIdentifier(identifier) {
  const id = identifier.trim();
  const or = [{ username: id.toLowerCase() }, enrolmentWhere(id), { email: id.toLowerCase() }];
  const barMemberNo = parseBarMemberId(id);
  if (barMemberNo) or.push({ barMemberNo });
  const registrationNo = parseReferenceNo(id);
  if (registrationNo) or.push({ registrationNo });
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
  // Says when the ID is not registered at all, so a new advocate knows to register (this tells anyone whether an ID exists).
  if (!user) throw new HttpError(401, 'This ID is not registered yet.', { notRegistered: true });
  if (!ok) throw new HttpError(401, 'Wrong password. Please check it and try again.');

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

  // Only members get in: a new one once the Treasurer has confirmed the membership fee (services/registration.js).
  const blocked = {
    FORM_PENDING: 'Your membership form is not submitted yet. Please use Applicant login on the Membership Fees page to fill it in.',
    PENDING: 'Your registration is under review. You can sign in once you are a member: we email you at every step.',
    RECOMMENDED: 'Your registration is under review. You can sign in once you are a member: we email you at every step.',
    AWAITING_PAYMENT: 'Your membership fee is due. You can sign in once it is paid and your membership is confirmed.',
    PAYMENT_SUBMITTED: 'Your payment is being verified. You can sign in once your membership is confirmed.',
    PAYMENT_VERIFIED: 'Your payment is verified. Your registration is waiting for final approval.',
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
  // A temporary password (a new member's first sign-in): choose their own before anything else.
  res.json({ user: sessionUser(updated), redirect: updated.mustChangePassword ? '/change-password' : admin && body.as !== 'advocate' ? '/admin' : '/diary' });
});

/**
 * Applicant login: someone who has registered but is not a member yet. The right password gives them the link to their
 * own registration page (/registration/:token), where they fill the membership form, see where it is and pay the fee.
 * No session: that page works with its signed link, as in the emails.
 */
router.post('/applicant-login', limiter, async (req, res) => {
  const body = parse(z.object({ identifier: zText(120), password: z.string().min(1).max(200), recaptchaToken: z.string().optional() }), req.body);
  await verifyRecaptcha(body.recaptchaToken, req.ip, 'login');
  const user = await findByIdentifier(body.identifier);
  const ok = await bcrypt.compare(body.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw new HttpError(401, 'Wrong reference number, email, mobile number or password.');
  if (user.status === 'APPROVED') throw new HttpError(403, 'You are already a member. Please sign in with Advocate e-Diary Login.');
  if (!isRegistering(user) && user.status !== 'REJECTED') throw new HttpError(403, 'There is no registration in progress for this account. Please contact the Bar office.');
  await logActivity(req, { user, module: 'Sign-in', action: 'Applicant signed in', detail: `${user.name} (${referenceNo(user.registrationNo) ?? user.enrolmentNo})` });
  res.json({ registration: registrationPath(user.id) });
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
  dateOfBirth: required(z.string()).refine(isDateString, 'Enter a valid date.'),
  // The new member form (Online membership forms) asks the enrolment date in place of the year; the year is sent from it too.
  enrolmentDate: z.union([z.string().refine(isDateString, 'Enter a valid date.'), z.literal('')]).optional().transform((v) => v || null),
  mobile: required(z.string()).max(20).transform(normaliseMobile).refine(Boolean, 'Enter a 10-digit mobile number.'),
  email: required(z.string()).max(120).pipe(z.email()).transform((s) => s.toLowerCase()),
  password: z.string().min(1, { error: 'This field is required.', abort: true }).min(8, 'Use at least 8 characters.').max(200),
  chamber: zOptText(20),
  planId: zOptText(40), // the membership fee: the new member fee (also when not sent), or After retirement
  recaptchaToken: z.string().optional(),
}).superRefine((b, ctx) => {
  // Checks across fields — each only when the fields it uses are valid on their own.
  const issue = (path, message) => ctx.addIssue({ code: 'custom', path: [path], message });
  const thisYear = Number(today().slice(0, 4));
  const year = Number.isInteger(b.enrolmentYear) ? b.enrolmentYear : null;
  const yearOk = year !== null && year >= 1950 && year <= thisYear;
  if (year !== null && !yearOk) issue('enrolmentYear', `Enter a year between 1950 and ${thisYear}.`);
  const badNumber = typeof b.enrolmentNo === 'string' && b.enrolmentNo ? enrolmentProblem(b.enrolmentNo, yearOk ? year : null) : null;
  if (badNumber) issue('enrolmentNo', badNumber);
  if (typeof b.dateOfBirth === 'string' && isDateString(b.dateOfBirth)) {
    if (b.dateOfBirth < '1920-01-01') issue('dateOfBirth', 'Enter a valid date of birth.');
    else if (b.dateOfBirth > addYears(today(), -18)) issue('dateOfBirth', 'You must be at least 18 years old.');
    else if (yearOk && Number(b.dateOfBirth.slice(0, 4)) >= year) issue('dateOfBirth', `Must be before the year of enrolment (${year}).`);
  }
  const inNumber = typeof b.enrolmentNo === 'string' ? yearInNumber(b.enrolmentNo) : undefined;
  if (yearOk && inNumber && Number(inNumber) !== year) issue('enrolmentYear', `Doesn't match the year in your enrolment number (${inNumber}).`);
  if (b.enrolmentDate) {
    if (b.enrolmentDate > today()) issue('enrolmentDate', 'The date can’t be in the future.');
    else if (year !== null && Number(b.enrolmentDate.slice(0, 4)) !== year) issue('enrolmentDate', 'Doesn’t match the year of enrolment.');
  }
});

/** The Bar member ID the next new member gets. The website no longer uses this. */
router.get('/next-member-id', async (_req, res) => {
  res.json({ barMemberId: barMemberId(await nextBarMemberNo()) });
});

/** Checks a registration and saves it, with its reference no. Throws if anything is wrong. */
async function register(req) {
  const document = req.files?.document?.[0];
  const photo = req.files?.photo?.[0];
  const body = parse(registerSchema, req.body);
  await verifyRecaptcha(body.recaptchaToken, req.ip, 'register');

  // The fee they will be asked to pay. A fee that is not offered (an old page still open) is not changed for another one without saying so.
  const plans = await joiningPlans();
  const plan = plans.find((p) => (body.planId ? p.id === body.planId : p.category === 'NEW_MEMBER')) ?? null; // none: the fee is switched off
  if (body.planId && !plan) {
    throw new HttpError(400, 'The membership fee has changed. Please refresh the page to see it.', [{ field: 'planId', message: 'The membership fee has changed. Please refresh the page to see it.' }]);
  }

  // Already registered? Say which field(s), so the form can mark them.
  const clashes = await prisma.user.findMany({
    where: { OR: [enrolmentWhere(body.enrolmentNo), { mobile: body.mobile }, { email: body.email }] },
    select: { enrolmentNo: true, mobile: true, email: true },
  });
  const taken = [
    ['enrolmentNo', 'enrolment number', clashes.some((u) => sameEnrolment(u.enrolmentNo, body.enrolmentNo))],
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
      enrolmentDate: toDate(body.enrolmentDate),
      dateOfBirth: toDate(body.dateOfBirth),
      mobile: body.mobile,
      email: body.email,
      passwordHash: await bcrypt.hash(body.password, 10),
      chamber: body.chamber,
      registrationPlanId: plan?.id ?? null,
      afterRetirement: plan?.category === 'RETIRED', // chose the "After retirement" fees
      enrolmentDoc: document?.path ?? null, // no longer asked for on the website
      photoUrl: photo ? fileUrl(photo, 'photos') : null,
      status: 'FORM_PENDING', // next: the applicant fills the membership form; the Secretary is told when it is submitted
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
    detail: `${user.name} (${user.enrolmentNo}, ${ref}) — to fill the membership form`,
  });
  emailLater(req, user.id); // the welcome email: how to sign in and fill the membership form
  res.status(201).json({
    ok: true,
    referenceNo: ref,
    registration: registrationPath(user.id), // the member's own registration page
    message: `Registration received. Your reference number is ${ref}. Next, fill in the membership form and upload your documents.`,
  });
});

router.post('/change-password', requireAuth, async (req, res) => {
  const body = parse(z.object({ current: z.string().min(1), next: z.string().min(8, 'Use at least 8 characters').max(200) }), req.body);
  const temp = req.user.mustChangePassword;
  if (!(await bcrypt.compare(body.current, req.user.passwordHash))) throw new HttpError(400, temp ? 'The temporary password is wrong. Use the one in your latest email.' : 'Current password is wrong.');
  if (body.current === body.next) throw new HttpError(400, 'Choose a new password, different from the current one.', [{ field: 'next', message: 'Choose a different password.' }]);
  await prisma.user.update({ where: { id: req.user.id }, data: { passwordHash: await bcrypt.hash(body.next, 10), mustChangePassword: false } });
  await logActivity(req, { module: 'Sign-in', action: temp ? 'Set own password (after temporary password)' : 'Changed password' });
  res.json({ ok: true });
});

export { ROLE_LABEL };
export default router;
