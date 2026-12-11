// Push notifications on this browser, through Firebase Cloud Messaging: new notices, news and events, and for office
// bearers the steps of new registrations. The server sends them (backend services/push.js) to this browser's device
// token; public/sw.js shows them, also when the site is closed. Off until the VITE_FIREBASE_* keys are set (.env.example).
import { api } from './api';

const env = import.meta.env;
const APP = {
  apiKey: env.VITE_FIREBASE_API_KEY, projectId: env.VITE_FIREBASE_PROJECT_ID,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID, appId: env.VITE_FIREBASE_APP_ID,
};
const VAPID_KEY = env.VITE_FIREBASE_VAPID_KEY;
const configured = Boolean(VAPID_KEY) && Object.values(APP).every(Boolean);

const SAVED = 'dba:push'; // this browser's device token, once the person has turned notifications on here
// The dev server gets the notifications only: no saved copies of pages and files (see sw.js).
const WORKER = env.PROD ? '/sw.js' : '/sw.js?dev';

const saved = () => { try { return localStorage.getItem(SAVED); } catch { return null; } };
const save = (token) => { try { if (token) localStorage.setItem(SAVED, token); else localStorage.removeItem(SAVED); } catch { /* private window */ } };

const supported = () => configured && window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const subscription = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();

/** on · off · blocked (in the browser's settings) · install (iPhone: only the app on the Home Screen can) · unsupported · none (no Firebase keys) */
export async function pushState() {
  if (!configured) return 'none';
  if (!supported()) return isApple() && !isInstalled() ? 'install' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return saved() && (await subscription()) ? 'on' : 'off';
}

/** Was this browser's subscription made with our key? Firebase would use any other one as it is, and nothing would ever arrive. */
function madeWithOurKey(sub) {
  const ours = Uint8Array.from(atob(VAPID_KEY.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const its = new Uint8Array(sub.options?.applicationServerKey ?? []);
  return its.length === ours.length && its.every((b, i) => b === ours[i]);
}

/** Gets this browser's device token from Firebase (the same one while it is valid) and tells the server whose it is. */
async function register(welcome = false) {
  // Loaded only where notifications are used: the rest of the site doesn't need it.
  const [{ getApps, initializeApp }, { getMessaging, getToken }] = await Promise.all([import('firebase/app'), import('firebase/messaging')]);
  await navigator.serviceWorker.register(WORKER);
  const worker = await navigator.serviceWorker.ready;
  const old = await worker.pushManager.getSubscription();
  if (old && !madeWithOurKey(old)) await old.unsubscribe();
  const token = await getToken(getMessaging(getApps()[0] ?? initializeApp(APP)), { vapidKey: VAPID_KEY, serviceWorkerRegistration: worker });
  await api.post('/push', { token, welcome });
  save(token);
}

/** Asks the browser's permission first, while it still counts as an answer to the tap. → the new state */
export async function turnOnPush() {
  if ((await Notification.requestPermission()) === 'granted') await register(true);
  return pushState();
}

export async function turnOffPush() {
  await forgetOnServer();
  await (await subscription())?.unsubscribe();
  save(null);
  return pushState();
}
const forgetOnServer = async () => { if (saved()?.length > 2) await api.post('/push/off', { token: saved() }); }; // "on": from before Firebase, there is no token yet

let synced = {}; // once per page load for each person signed in
/** After signing in on a browser where notifications are on: they are for this person now. Never throws. */
export function syncPush(userId) {
  if (synced.userId !== userId) {
    const on = supported() && saved() && Notification.permission === 'granted';
    synced = { userId, done: on ? register().catch(() => {}) : Promise.resolve() };
  }
  return synced.done;
}

/** Signing out: nothing more for this person here. Comes back when they sign in again. Never throws. */
export async function detachPush() {
  synced = {};
  try { await forgetOnServer(); } catch { /* offline: signing out goes on */ }
}
