// The signed-in member's own profile (e-Diary → My Profile).
import { Router } from 'express';
import { z } from 'zod';
import { HttpError, parse, zBool, zOptText } from '../lib/http.js';
import { adminMember, normaliseMobile } from '../lib/members.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { fileUrl, removePublicFile, upload } from '../middleware/upload.js';
import { paidUntil } from '../services/payments.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  res.json({ ...adminMember(req.user), paidUntil: await paidUntil(req.user.id) });
});

const profileSchema = z.object({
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
  // Name, enrolment no. and "member since" are changed only by the Bar office.
  const user = await prisma.user.update({ where: { id: req.user.id }, data });
  res.json(adminMember(user));
});

router.post('/photo', upload({ folder: 'photos', kind: 'image' }).single('photo'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Choose a photo to upload.');
  removePublicFile(req.user.photoUrl);
  const user = await prisma.user.update({ where: { id: req.user.id }, data: { photoUrl: fileUrl(req.file, 'photos') } });
  res.json(adminMember(user));
});

export default router;
