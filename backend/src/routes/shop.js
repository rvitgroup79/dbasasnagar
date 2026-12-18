// The public Donation & Tickets page (/donation-tickets on the website): no sign-in (services/onlineOrders.js).
import fs from 'node:fs/promises';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { HttpError, parse } from '../lib/http.js';
import { normaliseMobile } from '../lib/members.js';
import { prisma } from '../lib/prisma.js';
import { upload } from '../middleware/upload.js';
import { verifyRecaptcha } from '../services/recaptcha.js';
import { orderOut, readSlipToken, shopPage, submitOrder } from '../services/onlineOrders.js';

const router = Router();

const limiter = (limit) => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait 15 minutes and try again.' },
});

router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

/** The tickets on sale and the ways to pay: { tickets: [{ id, name, short, price }], methods: { upi, bank } }. */
router.get('/', async (_req, res) => {
  res.json(await shopPage());
});

const zMobile = z.string().trim().transform((s) => normaliseMobile(s)).refine(Boolean, 'Enter a 10-digit mobile number.');
const orderSchema = z.object({
  kind: z.enum(['DONATION', 'TICKETS'], 'Choose donation or tickets.'),
  name: z.string().trim().min(2, 'Enter your name.').max(120, 'Use at most 120 characters.'),
  mobile: zMobile,
  email: z.string({ error: 'Enter your email address.' }).trim().min(1, { error: 'Enter your email address.', abort: true }).pipe(z.email('Enter a valid email address.').max(120)),
  purpose: z.string().trim().max(200, 'Use at most 200 characters.').optional().transform((v) => v || null),
  amount: z.coerce.number().int('Enter the amount in whole rupees.').min(1, 'Enter the amount you are donating.').max(10_00_000, 'For more than ₹10,00,000, please contact the Bar office.').optional(),
  // Multipart sends the tickets as JSON text: [{ type: 'vak', quantity: 2 }].
  items: z.string().optional().transform((s, ctx) => {
    if (!s) return undefined;
    try { return JSON.parse(s); } catch { ctx.addIssue({ code: 'custom', message: 'Choose your tickets again.' }); return z.NEVER; }
  }).pipe(z.array(z.object({ type: z.string().trim().min(1).max(20), quantity: z.coerce.number().int().min(0).max(500, 'At most 500 of one ticket.') })).max(20).optional()),
  method: z.enum(['UPI', 'BANK_TRANSFER'], 'Choose how you paid.'),
  reference: z.string().trim().transform((s) => s.replace(/\s+/g, '').toUpperCase())
    .refine((s) => /^[A-Z0-9]{8,30}$/.test(s), 'Enter the UTR / reference number shown for your payment.'),
  recaptchaToken: z.string().optional(),
});

/** Multipart: the fields above and "slip" (the payment receipt: PDF, JPG or PNG). → { refNo, … } */
router.post('/orders', limiter(20), upload({ folder: 'payment-slips', kind: 'document', isPrivate: true }).single('slip'), async (req, res) => {
  try {
    const b = parse(orderSchema, req.body ?? {});
    await verifyRecaptcha(b.recaptchaToken, req.ip, 'donation');
    if (b.kind === 'DONATION' && !b.amount) throw new HttpError(400, 'Enter the amount you are donating.', [{ field: 'amount', message: 'Enter the amount you are donating.' }]);
    if (!req.file) throw new HttpError(400, 'Please upload your payment receipt.', [{ field: 'slip', message: 'Upload your payment receipt.' }]);
    const order = await submitOrder(req, b, req.file.path);
    res.status(201).json(orderOut(order));
  } catch (err) {
    if (req.file) await fs.unlink(req.file.path).catch(() => {}); // not used: don't keep the file
    throw err;
  }
});

/** The e-ticket / donation receipt, from the link in the "verified" email. → the order, without the payer's contact details. */
router.get('/slip/:token', limiter(60), async (req, res) => {
  const id = readSlipToken(req.params.token);
  const o = id && await prisma.onlineOrder.findUnique({ where: { id } });
  if (!o) throw new HttpError(404, 'This link is not valid. Please use the link in your email.');
  res.json(orderOut(o));
});

export default router;
