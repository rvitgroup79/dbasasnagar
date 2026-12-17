// All configuration comes from environment variables (see .env.example).
import dotenv from 'dotenv';

dotenv.config({ quiet: true });

const env = process.env;
const isProd = env.NODE_ENV === 'production';

function required(name) {
  const v = env[name];
  if (!v) throw new Error(`Missing environment variable ${name} — copy .env.example to .env and fill it in.`);
  return v;
}

const jwtSecret = required('JWT_SECRET');
if (isProd && jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters in production.');

export const config = {
  isProd,
  port: Number(env.PORT || 8000),
  databaseUrl: required('DATABASE_URL'),
  jwtSecret,
  sessionDays: Number(env.SESSION_DAYS || 7),
  /** Public website address — used in WhatsApp messages and payment links. */
  siteUrl: (env.SITE_URL || 'http://localhost:5173').replace(/\/$/, ''),
  /** Extra origins allowed to call the API (only needed if the frontend is on another domain). */
  corsOrigins: (env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
  /** Set to "true" when the app sits behind Nginx / a load balancer. */
  trustProxy: env.TRUST_PROXY === 'true',
  uploadDir: env.UPLOAD_DIR || 'uploads',

  /** Google reCAPTCHA v3 (services/recaptcha.js). Off while the secret is empty. */
  recaptcha: {
    secret: env.RECAPTCHA_V3_SECRET || '',
    /** 0 to 1: visits with a lower score are refused. */
    minScore: Number(env.RECAPTCHA_MIN_SCORE || 0.5),
  },

  razorpay: {
    keyId: env.RAZORPAY_KEY_ID || '',
    keySecret: env.RAZORPAY_KEY_SECRET || '',
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET || '',
  },

  /** Push notifications (services/firebase.js): the service account file from the Firebase console. Off while empty. */
  firebase: {
    serviceAccount: env.FIREBASE_SERVICE_ACCOUNT || '',
  },

  /** Outgoing email (SMTP), e.g. a Gmail account with an app password. Off while MAIL_HOST is empty. */
  mail: {
    host: env.MAIL_HOST || '',
    port: Number(env.MAIL_PORT || 587),
    /** tls = STARTTLS (port 587), ssl = TLS from the start (port 465). */
    encryption: (env.MAIL_ENCRYPTION || 'tls').toLowerCase(),
    user: env.MAIL_USERNAME || '',
    password: env.MAIL_PASSWORD || '',
    fromAddress: env.MAIL_FROM_ADDRESS || env.MAIL_USERNAME || '',
    fromName: env.MAIL_FROM_NAME || 'District Bar Association, SAS Nagar, Mohali',
  },

  whatsapp: {
    token: env.WHATSAPP_TOKEN || '',
    phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID || '',
    apiVersion: env.WHATSAPP_API_VERSION || 'v21.0',
    /** Pre-approved template with two body variables: {{1}} title, {{2}} link. */
    template: env.WHATSAPP_TEMPLATE || 'dba_notice',
    lang: env.WHATSAPP_TEMPLATE_LANG || 'en',
  },

  /** Admin → Send to WhatsApp: the office's own WhatsApp, linked by QR code (services/whatsappWeb.js). */
  whatsappWeb: {
    /** Google Chrome or Chromium; empty = look in the usual places. */
    chromePath: env.WHATSAPP_WEB_CHROME || '',
    /** Only where Chrome can't use its sandbox (some containers, or running as root). */
    noSandbox: env.WHATSAPP_WEB_NO_SANDBOX === 'true',
    /** Pause between two messages. */
    gapSeconds: Math.max(1, Number(env.WHATSAPP_WEB_GAP_SECONDS) || 6),
  },
};
