// Push notifications: short messages on the phones and computers of people who turned them on (the e-Diary's or
// the admin panel's Home page, My Profile, My Account). Each browser that did is a PushDevice, with the device token
// Firebase gave it; Firebase Cloud Messaging (firebase.js) delivers the message. Without its keys nothing is sent.
//   registrations   services/registration.js: the office bearers who need to know about the step, by role
//   notices, news   once, when they are first on the website: every approved member, the Bar office included
// Sent in the background, after the change itself is saved; a message that can't be sent never undoes or delays it.
import { dayLabel, ymd } from '../lib/dates.js';
import { HttpError } from '../lib/http.js';
import { prisma } from '../lib/prisma.js';
import { logActivity } from './activity.js';
import { firebaseReady, sendToDevice } from './firebase.js';

const AT_ONCE = 20;
const DEVICES_EACH = 10; // per person; the ones not used for longest make room

/** Send to these devices. → how many Firebase accepted. Devices that are gone are forgotten. */
async function deliver(devices, message) {
  const queue = [...devices];
  const gone = [];
  let sent = 0;
  let lastError = null;
  const worker = async () => {
    while (queue.length) {
      const d = queue.shift();
      try {
        await sendToDevice(d.token, message);
        sent += 1;
      } catch (err) {
        if (err.gone) gone.push(d.id);
        else lastError = err.message;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, devices.length) }, worker));
  if (gone.length) await prisma.pushDevice.deleteMany({ where: { id: { in: gone } } });
  if (lastError) console.error(`[push] “${message.title}”: ${devices.length - sent - gone.length} of ${devices.length} not sent. Last error: ${lastError}`);
  return sent;
}

/** roles: ['PRESIDENT', …], or nothing for every approved member. */
async function sendTo(req, { roles, module, user, ...message }) {
  if (!firebaseReady()) return;
  const devices = await prisma.pushDevice.findMany({ where: { user: { status: 'APPROVED', ...(roles && { role: { in: roles } }) } } });
  if (!devices.length) return;
  const sent = await deliver(devices, message);
  if (sent) await logActivity(req, { user: user ?? req.user, module, action: 'Sent notification', detail: `${message.title} — ${message.body} (${sent} ${sent === 1 ? 'device' : 'devices'})` });
}

const background = (work) => { work().catch((err) => console.error('[push] Not sent:', err)); };

/** Doesn't wait, never throws. message: { title, body, url, tag }; user: who did it, when nobody is signed in. */
export const pushLater = (req, message) => background(() => sendTo(req, message));

const clip = (s, max = 160) => {
  const text = String(s ?? '').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
};

/** True only the first time: the row is marked in the same step, so an edit, or two clicks, can't send it again. */
const firstTime = async (table, where) => (await table.updateMany({ where: { ...where, pushedAt: null }, data: { pushedAt: new Date() } })).count === 1;

/** After a notice is added or edited: tells everyone, if it is on the website and they have not been told yet. */
export const pushNotice = (req, n) => background(async () => {
  if (!(await firstTime(prisma.notice, { id: n.id, onWebsite: true }))) return;
  await sendTo(req, {
    module: 'Notices', title: `${n.tag === 'Resolution' ? 'New resolution' : 'New notice'}: ${clip(n.title, 90)}`, body: clip(n.body), url: `/notices/${n.id}`, tag: `notice-${n.id}`,
  });
});

/** The same for a news item or event. */
export const pushEvent = (req, e) => background(async () => {
  if (!(await firstTime(prisma.event, { id: e.id, published: true }))) return;
  await sendTo(req, {
    module: 'Events', title: `News & events: ${clip(e.title, 90)}`, body: clip([dayLabel(ymd(e.date)), e.place, e.summary].filter(Boolean).join(' · ')), url: `/events/${e.id}`, tag: `event-${e.id}`,
  });
});

/** A browser that turned notifications on, for the person signed in there now. `welcome`: show that it works. */
export async function saveDevice(userId, token, { welcome }) {
  const data = { userId, seenAt: new Date() };
  const device = await prisma.pushDevice.upsert({ where: { token }, update: data, create: { token, ...data } });
  const old = await prisma.pushDevice.findMany({ where: { userId }, orderBy: { seenAt: 'desc' }, skip: DEVICES_EACH, select: { id: true } });
  if (old.length) await prisma.pushDevice.deleteMany({ where: { id: { in: old.map((d) => d.id) } } });
  if (!welcome) return;
  const sent = await deliver([device], { title: 'Notifications are on', body: 'New messages from the Bar Association will appear here.', url: '/', tag: 'welcome' });
  if (sent) return;
  await removeDevice(userId, token);
  throw new HttpError(502, 'Notifications could not be turned on: Firebase did not accept the message. Please tell the Bar office.'); // the reason is in the server's log
}

export const removeDevice = (userId, token) => prisma.pushDevice.deleteMany({ where: { userId, token } });
