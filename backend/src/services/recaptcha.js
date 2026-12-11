// Google reCAPTCHA v3 check for sign-in, registration, the contact form and the renewal search. Nothing to tick:
// Google gives each visit a score from 0 (a bot) to 1 (a person), and a low one is refused.
// Skipped when RECAPTCHA_V3_SECRET is not set (local development).
import { config } from '../config/env.js';
import { HttpError } from '../lib/http.js';

/** action: what the visitor is doing, the same word the page used (frontend lib/recaptcha.js). */
export async function verifyRecaptcha(token, ip, action) {
  const { secret, minScore } = config.recaptcha;
  if (!secret) return;
  if (!token) throw new HttpError(400, 'The security check did not load. Please refresh the page and try again.');
  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set('remoteip', ip);
  const r = await fetch('https://www.google.com/recaptcha/api/siteverify', { method: 'POST', body });
  const data = await r.json().catch(() => ({}));
  if (!data.success || data.action !== action) {
    console.warn(`[recaptcha] ${action}: not accepted (${data['error-codes']?.join(', ') || `action ${data.action ?? 'missing: is it a v3 key?'}`})`);
    throw new HttpError(400, 'The security check failed. Please refresh the page and try again.');
  }
  if (data.score < minScore) {
    console.warn(`[recaptcha] ${action}: score ${data.score} is below ${minScore}`);
    throw new HttpError(400, 'The security check could not confirm that you are a person. Please try again in a few minutes, or contact the Bar office.');
  }
}
