// A new member's own registration page (/registration/:token on the website), opened from the link in
// their emails: where the registration is, how to pay the membership fee, and uploading the payment slip.
// They can't sign in yet, so the link's signature is checked instead of a session (services/registration.js).
import fs from 'node:fs/promises';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { HttpError, parse } from '../lib/http.js';
import { upload } from '../middleware/upload.js';
import { readRegistrationToken, registrationPage, submitPayment } from '../services/registration.js';

const router = Router();

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait 15 minutes and try again.' },
});

/** The registration the link is for. Runs before the upload, so nothing is stored for a bad link. */
async function loadRegistration(req, _res, next) {
  const userId = readRegistrationToken(req.params.token);
  const page = userId && (await registrationPage(userId));
  if (!page) throw new HttpError(404, 'This registration link is not valid. Please open the link in our latest email, or contact the Bar office.');
  req.registration = { userId, page };
  next();
}

router.get('/:token', loadRegistration, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(req.registration.page);
});

const paymentSchema = z.object({
  utr: z.string().trim().optional().transform((s) => s?.replace(/\s+/g, '') || null)
    .refine((s) => s === null || /^[A-Za-z0-9]{8,30}$/.test(s), 'Enter the UPI reference / UTR number as shown in your UPI app, or leave it empty.'),
});

/** Multipart: "slip" (the payment receipt: PDF, JPG or PNG) + utr (optional). */
router.post('/:token/payment', limiter, loadRegistration, (req, _res, next) => {
  if (req.registration.page.status !== 'AWAITING_PAYMENT') throw new HttpError(409, 'No payment is due for this registration right now. Please refresh the page.');
  next();
}, upload({ folder: 'payment-slips', kind: 'document', isPrivate: true }).single('slip'), async (req, res) => {
  try {
    const { utr } = parse(paymentSchema, req.body ?? {});
    if (!req.file) throw new HttpError(400, 'Please upload your payment receipt.', [{ field: 'slip', message: 'Upload your payment receipt.' }]);
    await submitPayment(req, req.registration.userId, { slipPath: req.file.path, utr });
  } catch (err) {
    if (req.file) await fs.unlink(req.file.path).catch(() => {}); // not used: don't keep the file
    throw err;
  }
  res.status(201).json(await registrationPage(req.registration.userId));
});

export default router;
