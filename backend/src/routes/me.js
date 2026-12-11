// The signed-in member's own profile (e-Diary → My Profile).
import { Router } from 'express';
import { z } from 'zod';
import { isAdminRole } from '../config/permissions.js';
import { HttpError, notFound, parse, zBool, zOptText, zText } from '../lib/http.js';
import { adminMember, normaliseMobile, titleAfter } from '../lib/members.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { fileUrl, removePublicFile, upload } from '../middleware/upload.js';
import { logActivity } from '../services/activity.js';
import { paidUntil } from '../services/payments.js';
import { registrationOut, withRegistration } from '../services/registration.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  res.json({ ...adminMember(req.user), paidUntil: await paidUntil(req.user.id) });
});

/** My BAR membership form (frontend components/MembershipForm.jsx): my record, who approved it, and the membership fee I paid. */
router.get('/membership-form', async (req, res) => {
  if (!req.user.enrolmentNo) throw notFound('Membership form'); // a Bar office login, not a member
  const u = await prisma.user.findUnique({ where: { id: req.user.id }, include: { ...withRegistration, recommendedBy: { select: { name: true } }, approvedBy: { select: { name: true } } } });
  res.json({ ...adminMember(u), registration: registrationOut(u) });
});

const profileSchema = z.object({
  name: zText(120).transform(titleAfter), // Bar office users only — see below. "Adv. X" is saved as "X Adv".
  mobile: z.string().optional().transform((v) => (v === undefined ? undefined : normaliseMobile(v))),
  email: z.email().max(120).optional().transform((s) => s?.toLowerCase()),
  chamber: zOptText(20),
  practiceArea: zOptText(60),
  focus: zOptText(160),
  address: zOptText(200),
  residence: zOptText(120),
  bloodGroup: zOptText(5),
  languages: z.array(z.string().trim().max(30)).max(10).optional(),
  showInDirectory: zBool.optional(),
}).partial();

router.patch('/', async (req, res) => {
  const data = parse(profileSchema, req.body);
  if ('mobile' in req.body && !data.mobile) throw new HttpError(400, 'Enter a 10-digit mobile number');
  // An advocate's name must match the enrolment certificate, so only the Bar office changes it
  // (Members page). Bar office users may correct their own name here. Enrolment no. and
  // "member since" are never changed here.
  if (data.name !== undefined && !isAdminRole(req.user.role)) throw new HttpError(403, 'Contact the Bar office to change your name.');
  const user = await prisma.user.update({ where: { id: req.user.id }, data });
  if (data.name !== undefined && data.name !== req.user.name) {
    await logActivity(req, { user, module: 'Admin users', action: 'Changed own name', detail: `${req.user.name} → ${user.name}` });
  }
  res.json(adminMember(user));
});

router.post('/photo', upload({ folder: 'photos', kind: 'image' }).single('photo'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Choose a photo to upload.');
  removePublicFile(req.user.photoUrl);
  const user = await prisma.user.update({ where: { id: req.user.id }, data: { photoUrl: fileUrl(req.file, 'photos') } });
  res.json(adminMember(user));
});

export default router;
