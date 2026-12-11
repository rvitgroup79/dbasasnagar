// The public Online Payment page (/online-payment on the website): an existing member whose membership has
// expired finds their record, pays, and sends the payment details to the Treasurer (services/renewal.js).
import fs from 'node:fs/promises';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { HttpError, parse } from '../lib/http.js';
import { upload } from '../middleware/upload.js';
import { verifyRecaptcha } from '../services/recaptcha.js';
import { zMonth } from '../services/payments.js';
import { findMemberToRenew, readRenewalToken, renewalPage, submitRenewal } from '../services/renewal.js';

const router = Router();

// Members at the courts share one internet address, so the limits leave room for several at a time.
const limiter = (limit) => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait 15 minutes and try again.' },
});

router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

/** { q: enrolment no., Bar member ID or mobile } → the member and the plans they can renew with. */
router.post('/search', limiter(40), async (req, res) => {
  const b = parse(z.object({
    q: z.string().trim().min(3, 'Enter your BAR ID, enrolment number or mobile number.').max(40),
    recaptchaToken: z.string().optional(),
  }), req.body);
  await verifyRecaptcha(b.recaptchaToken, req.ip, 'renewal');
  const u = await findMemberToRenew(b.q);
  res.json(await renewalPage(u.id));
});

const paymentSchema = z.object({
  planId: z.string().trim().min(1, 'Choose a plan.').max(40),
  // Monthly plan: the months to pay for, "2026-10" to "2027-02".
  from: zMonth,
  to: zMonth,
  method: z.enum(['UPI', 'BANK_TRANSFER'], 'Choose how you paid.'),
  reference: z.string().trim().transform((s) => s.replace(/\s+/g, '').toUpperCase())
    .refine((s) => /^[A-Z0-9]{8,30}$/.test(s), 'Enter the UTR / reference number shown for your payment.'),
});

/** Multipart: planId, from and to (monthly plan), method, reference, "slip" (the payment receipt: PDF, JPG or PNG). */
router.post('/:token/payment', limiter(30), async (req, _res, next) => {
  req.renewUserId = readRenewalToken(req.params.token); // before the upload, so nothing is stored for a bad link
  next();
}, upload({ folder: 'payment-slips', kind: 'document', isPrivate: true }).single('slip'), async (req, res) => {
  try {
    const b = parse(paymentSchema, req.body ?? {});
    if (!req.file) throw new HttpError(400, 'Please upload your payment receipt.', [{ field: 'slip', message: 'Upload your payment receipt.' }]);
    await submitRenewal(req, req.renewUserId, { ...b, slipPath: req.file.path });
  } catch (err) {
    if (req.file) await fs.unlink(req.file.path).catch(() => {}); // not used: don't keep the file
    throw err;
  }
  res.status(201).json(await renewalPage(req.renewUserId));
});

export default router;
