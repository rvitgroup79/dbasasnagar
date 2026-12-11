// Google reCAPTCHA v3: nothing to tick. Each form asks for a token when it is sent, and the API checks the
// token and its score (backend services/recaptcha.js). Off while VITE_RECAPTCHA_V3_SITE_KEY is not set.
import { site } from '../config/site';

const KEY = site.recaptchaSiteKey;
export const captchaOn = Boolean(KEY);
const WAIT_MS = 10_000; // Google's script blocked or very slow: send the form anyway, the API decides

let loader;
/** Google's script, loaded once. Forms call this when they open, so the token is ready quickly. */
export function loadCaptcha() {
  if (!loader) {
    loader = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(KEY)}`;
      s.async = true;
      s.onload = () => window.grecaptcha.ready(() => resolve(window.grecaptcha));
      s.onerror = () => { loader = undefined; s.remove(); reject(new Error('reCAPTCHA did not load')); }; // the next try loads it again
      document.head.appendChild(s);
    });
  }
  return loader;
}

/**
 * A new token (each one works once, for two minutes). action: what is being done, e.g. 'login'; the API expects the
 * same word. undefined when the check is off or could not run.
 */
export async function captchaToken(action) {
  if (!captchaOn) return undefined;
  const token = loadCaptcha().then((g) => g.execute(KEY, { action })).catch((err) => { console.warn('[recaptcha]', err?.message ?? err); });
  return Promise.race([token, new Promise((r) => { setTimeout(r, WAIT_MS); })]);
}
