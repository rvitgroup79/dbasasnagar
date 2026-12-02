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

  recaptchaSecret: env.RECAPTCHA_SECRET || '',

  razorpay: {
    keyId: env.RAZORPAY_KEY_ID || '',
    keySecret: env.RAZORPAY_KEY_SECRET || '',
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET || '',
  },

  whatsapp: {
    token: env.WHATSAPP_TOKEN || '',
    phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID || '',
    apiVersion: env.WHATSAPP_API_VERSION || 'v21.0',
    /** Pre-approved template with two body variables: {{1}} title, {{2}} link. */
    template: env.WHATSAPP_TEMPLATE || 'dba_notice',
    lang: env.WHATSAPP_TEMPLATE_LANG || 'en',
  },
};
