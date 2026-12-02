// Google reCAPTCHA v2 check for login, registration and the contact form.
// Skipped when RECAPTCHA_SECRET is not set (local development).
import { config } from '../config/env.js';
import { HttpError } from '../lib/http.js';

export async function verifyRecaptcha(token, ip) {
  if (!config.recaptchaSecret) return;
  if (!token) throw new HttpError(400, 'Please tick “I’m not a robot”.');
  const body = new URLSearchParams({ secret: config.recaptchaSecret, response: token });
  if (ip) body.set('remoteip', ip);
  const r = await fetch('https://www.google.com/recaptcha/api/siteverify', { method: 'POST', body });
  const data = await r.json().catch(() => ({}));
  if (!data.success) throw new HttpError(400, 'Captcha check failed. Please tick “I’m not a robot” again.');
}
