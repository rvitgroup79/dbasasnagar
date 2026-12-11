// Firebase Cloud Messaging (FCM): hands a push notification to Google for one device, over its HTTP v1 API.
//   firebaseReady()               is it set up? (FIREBASE_SERVICE_ACCOUNT in .env, see .env.example)
//   sendToDevice(token, message)  message: { title, body, url, tag }. Throws if Firebase refuses it;
//                                 err.gone: the device no longer takes notifications, its token can be forgotten
import { readFileSync } from 'node:fs';
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const KEEP_SECONDS = 3 * 24 * 60 * 60; // how long a phone that is off can still get it

/** The service account file from the Firebase console. A missing or wrong file turns notifications off, not the API. */
function readAccount() {
  if (!config.firebase.serviceAccount) return null;
  try {
    const a = JSON.parse(readFileSync(config.firebase.serviceAccount, 'utf8'));
    if (a.project_id && a.client_email && a.private_key) return a;
    console.error('[push] FIREBASE_SERVICE_ACCOUNT is not a service account file. Use the one from Firebase console → Project settings → Service accounts → Generate new private key.');
  } catch (err) {
    console.error(`[push] The file in FIREBASE_SERVICE_ACCOUNT can’t be used, so notifications are off: ${err.code ?? 'it is not valid JSON'}`);
  }
  return null;
}
const account = readAccount();

export const firebaseReady = () => Boolean(account);

async function requestAccess() {
  const assertion = jwt.sign({ scope: SCOPE }, account.private_key, { algorithm: 'RS256', keyid: account.private_key_id, issuer: account.client_email, audience: TOKEN_URL, expiresIn: '1h' });
  const r = await fetch(TOKEN_URL, {
    method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }), signal: AbortSignal.timeout(15_000),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Firebase sign-in failed: ${data.error_description || data.error || r.status}`);
  return data.access_token;
}

let access = null; // Google's pass for this server: valid for an hour, used for 55 minutes
function accessToken() {
  if (!access || Date.now() > access.until) {
    const mine = { until: Date.now() + 55 * 60 * 1000, token: requestAccess() };
    mine.token.catch(() => { if (access === mine) access = null; }); // ask again next time
    access = mine;
  }
  return access.token;
}

export async function sendToDevice(token, { title, body, url, tag }) {
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
    // Only "data": the site's service worker shows it (frontend/public/sw.js), so it looks and opens the same in every browser.
    body: JSON.stringify({ message: { token, data: { title, body, url, tag }, webpush: { headers: { TTL: String(KEEP_SECONDS) } } } }),
    signal: AbortSignal.timeout(15_000),
  });
  if (r.ok) return;
  const { error = {} } = await r.json().catch(() => ({}));
  if (r.status === 401) access = null;
  const details = error.details ?? [];
  const err = new Error(`${r.status} ${error.message ?? ''}`.trim());
  err.gone = details.some((d) => d.errorCode === 'UNREGISTERED' || d.fieldViolations?.some((v) => v.field === 'message.token'));
  throw err;
}
