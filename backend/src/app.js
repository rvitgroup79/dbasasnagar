import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { config } from './config/env.js';
import { prisma } from './lib/prisma.js';
import { loadUser } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { PUBLIC_DIR } from './middleware/upload.js';
import accounts from './routes/accounts.js';
import admin from './routes/admin/index.js';
import auth from './routes/auth.js';
import diary from './routes/diary.js';
import directory from './routes/directory.js';
import judges from './routes/judges.js';
import legalLinks from './routes/legalLinks.js';
import me from './routes/me.js';
import notices from './routes/notices.js';
import payments, { razorpayWebhook } from './routes/payments.js';
import push from './routes/push.js';
import registration from './routes/registration.js';
import renewals from './routes/renewals.js';
import shop from './routes/shop.js';
import site from './routes/site.js';

export function createApp() {
  const app = express();
  if (config.trustProxy) app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
  // Only needed when the frontend is served from a different domain than the API.
  if (config.corsOrigins.length) app.use(cors({ origin: config.corsOrigins, credentials: true }));

  // Razorpay needs the raw body to check its signature — register before express.json().
  app.post('/api/payments/webhook', express.raw({ type: 'application/json', limit: '1mb' }), razorpayWebhook);

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());

  // Uploaded public files: forms, notice PDFs, photos.
  app.use('/uploads', express.static(PUBLIC_DIR, { maxAge: '7d', fallthrough: false }));

  app.get('/api/health', async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true, time: new Date().toISOString() });
  });

  app.use('/api', loadUser);
  app.use('/api/auth', auth);
  app.use('/api/me', me);
  app.use('/api/directory', directory);
  app.use('/api/diary', diary);
  app.use('/api/notices', notices);
  app.use('/api/judges', judges);
  app.use('/api/legal-links', legalLinks); // the Legal Resources page links (Admin → Legal Links)
  app.use('/api/payments', payments);
  app.use('/api/accounts', accounts); // e-Diary: the Association's income and expenses, view only
  app.use('/api/push', push); // push notifications: turning them on and off
  app.use('/api/registration', registration); // a new member's own page: status, payment, slip upload
  app.use('/api/shop', shop); // Donation & Tickets page: donate or buy tickets without signing in
  app.use('/api/renewals', renewals); // Online Payment page: renew an expired membership without signing in
  app.use('/api/admin', admin);
  app.use('/api', site); // events, gallery, holidays, lok-adalat, forms, content, settings, contact

  app.use('/api', notFoundHandler);
  app.use(errorHandler);
  return app;
}
