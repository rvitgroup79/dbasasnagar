// A new member's own registration page (/registration/:token on the website), opened from the link in
// their emails: where the registration is, how to pay the membership fee, and uploading the payment slip.
// They can't sign in yet, so the link's signature is checked instead of a session (services/registration.js).
import fs from 'node:fs/promises';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { HttpError, parse, zDate, zOptText } from '../lib/http.js';
import { toDate, today } from '../lib/dates.js';
import { MEMBER_DOCUMENTS } from '../lib/members.js';
import { discardUploads, fileUrl, upload, uploadFields } from '../middleware/upload.js';
import { readRegistrationToken, registrationPage, submitMembershipForm, submitPayment } from '../services/registration.js';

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

// ── The membership form (status FORM_PENDING) ──────────────────

const formSchema = z.object({
  fatherName: z.string().trim().min(1, 'Enter your father’s or husband’s name.').max(120),
  residence: z.string().trim().min(1, 'Enter your permanent address.').max(200),
  address: zOptText(200), // correspondence address
  // No chamber no. here: a new member's own chamber is not asked (only the advocate's at mentorChamber).
  bloodGroup: zOptText(5),
  // Membership type: the fee they will be asked to pay (Subscription Fees: New member, or After retirement by the year).
  feeCategory: z.enum(['NEW_MEMBER', 'RETIRED'], { error: 'Choose New member or After retirement.' }),
  // Items 8 and 10–13 of the DBA's paper application form (item 9, the enrolment date, is asked when registering).
  enrolmentDate: zDate.refine((d) => d <= today(), 'The date can’t be in the future.').refine((d) => d >= '1950-01-01', 'Check the date.'), // as on the Bar Council licence
  placeOfPractice: z.string().trim().min(1, 'Enter your place of practice.').max(120),
  otherBarMembership: z.string().trim().min(1, 'Choose No, or give the particulars.').max(300), // "No" or the particulars
  votePlace: z.string().trim().min(1, 'Say where you would like to cast your vote.').max(120),
  mentorName: z.string().trim().min(1, 'Enter the name of the advocate.').max(120),
  mentorChamber: zOptText(20),
  pastService: z.string().trim().min(1, 'Choose No, or give the particulars.').max(300), // "No" or the particulars
  undertaking: z.literal('true', { error: 'Please accept the undertaking.' }),
});

/**
 * Multipart: the fields above, "photo" (JPG, PNG or WebP) and one file for each document, named by its kind:
 * "aadhaar", "law-degree", "enrolment", "cop" (PDF, JPG or PNG, up to 5 MB). A document already uploaded may be left out.
 */
const formFiles = uploadFields({
  photo: { folder: 'photos', kind: 'image' },
  ...Object.fromEntries(MEMBER_DOCUMENTS.map((d) => [d.kind, { folder: 'member-documents', kind: 'document', isPrivate: true }])),
});
router.post('/:token/form', limiter, loadRegistration, (req, _res, next) => {
  if (req.registration.page.status !== 'FORM_PENDING') throw new HttpError(409, 'Your membership form has already been submitted. Please refresh the page.');
  next();
}, formFiles, async (req, res) => {
  try {
    const { undertaking: _accepted, ...data } = parse(formSchema, req.body ?? {});
    const file = (name) => req.files?.[name]?.[0];
    const files = {
      ...(file('photo') ? { photoUrl: fileUrl(file('photo'), 'photos') } : {}),
      ...Object.fromEntries(MEMBER_DOCUMENTS.filter((d) => file(d.kind)).map((d) => [d.column, file(d.kind).path])),
    };
    await submitMembershipForm(req, req.registration.userId, { data, files });
  } catch (err) {
    await discardUploads(req); // not used: don't keep the files
    throw err;
  }
  res.status(201).json(await registrationPage(req.registration.userId));
});

export default router;
