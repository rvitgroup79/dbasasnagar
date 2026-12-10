// Admin → Send to WhatsApp: messages from the Bar office's own WhatsApp number, linked by QR code like any
// other "Linked device". It uses whatsapp-web.js, which is NOT an official WhatsApp product: WhatsApp may
// block a number that sends many messages this way. Nothing else in the project depends on this file.
//
// The connection runs in its own process (workers/whatsappWeb.js), started when someone opens the page and
// closed when it has not been used for a while. The link is kept in uploads/private/whatsapp-web, so the QR
// code is scanned only once. One API process only: with several, each would open its own connection.
import { fork } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config/env.js';
import { HttpError } from '../lib/http.js';
import { istDateTime } from '../lib/dates.js';
import { advName, prettyPhone } from '../lib/members.js';
import { prisma } from '../lib/prisma.js';
import { PRIVATE_DIR } from '../middleware/upload.js';
import { AUDIENCES, audienceFilter } from './whatsapp.js';

const WORKER = fileURLToPath(new URL('../workers/whatsappWeb.js', import.meta.url));
const SESSION_DIR = path.join(PRIVATE_DIR, 'whatsapp-web');
const LINKED_FILE = path.join(SESSION_DIR, 'linked.json'); // { number, name } — there is a saved link

const MINUTE = 60_000;
const START_LIMIT = 3 * MINUTE; // Chrome and WhatsApp Web up to the QR code, or to the saved link
const LOAD_LIMIT = 5 * MINUTE; // after the scan: WhatsApp loads its chats; counted again at each step forward
const ANSWER_LIMIT = 1.5 * MINUTE; // sending one message, or the list of groups
const QR_IDLE = 2 * MINUTE; // nobody looks at the QR code any more
const IDLE = 15 * MINUTE; // connected, nothing sent and the page closed
const MAX_FAILS = 3; // in a row: something is wrong with the connection, so stop instead of trying everyone

const PROBLEM = {
  'not-installed': 'The WhatsApp package is not installed on the server. Run “npm install” in the backend folder and restart the API.',
  'no-chrome': 'Google Chrome is not installed on the server. Install it (or set WHATSAPP_WEB_CHROME) and try again.',
  sandbox: 'Chrome could not start its sandbox on this server. See WHATSAPP_WEB_NO_SANDBOX in the backend README.',
  offline: 'Could not reach WhatsApp. Check the server’s internet connection and try again.',
  timeout: 'WhatsApp took too long to answer. Please try again.',
  crashed: 'The WhatsApp connection closed unexpectedly. Please connect again.',
  start: 'WhatsApp could not be started. Please try again.',
  unlinked: 'The phone has unlinked this device. Connect again by scanning the QR code.',
};
const SEND_PROBLEM = {
  refused: 'WhatsApp did not accept the message.',
  unconfirmed: 'WhatsApp did not confirm it. Check on the phone before sending it again.',
  timeout: 'No answer from WhatsApp. Check on the phone before sending it again.',
  error: 'WhatsApp could not send it.',
};

// ── The connection ───────────────────────────────────────────
// OFF → STARTING → QR (nothing saved) → CONNECTING → READY; ERROR when it failed.
const off = (error = null) => ({ state: error ? 'ERROR' : 'OFF', error, qr: null, percent: null, number: null, name: null });
let conn = off();
let child = null;
let limit = null; // time limit of the current step
let closingDown = Promise.resolve(); // an earlier connection still closing: a new one waits for it
let job = null; // the message going out: { id, stop }
let lastSeen = 0; // the page was open, or something was sent
let nextId = 1;
const waiting = new Map(); // question to the worker: id → { resolve, reject, timer }
let groupList = null; // the number's WhatsApp groups, once asked for

const readLink = () => { try { return JSON.parse(fs.readFileSync(LINKED_FILE, 'utf8')); } catch { return null; } };

function setLimit(ms) {
  clearTimeout(limit);
  limit = ms ? setTimeout(() => stop(PROBLEM.timeout), ms).unref() : null;
}

/** Closes the connection; the saved link stays. Resolves when its process has ended. */
function stop(error = null) {
  const c = child;
  child = null;
  groupList = null;
  setLimit(null);
  conn = off(error);
  for (const w of waiting.values()) { clearTimeout(w.timer); w.reject(new Error('timeout')); }
  waiting.clear();
  if (c && c.exitCode === null && !c.signalCode) {
    const ended = new Promise((resolve) => {
      const force = setTimeout(() => c.kill('SIGKILL'), 12_000).unref();
      c.once('exit', () => { clearTimeout(force); resolve(); });
      c.kill('SIGTERM');
    });
    closingDown = closingDown.then(() => ended);
  }
  return closingDown;
}

/** Closes the connection and removes the saved link. */
function forgetLink(error = null) {
  stop(error);
  closingDown = closingDown.then(() => fs.promises.rm(SESSION_DIR, { recursive: true, force: true, maxRetries: 4 })).catch((err) => console.error('WhatsApp Web:', err.message));
  return closingDown;
}

function onEvent(m) {
  if (m.event === 'qr') {
    fs.rmSync(LINKED_FILE, { force: true }); // a saved link is no longer valid
    setLimit(null);
    conn = { ...off(), state: 'QR', qr: m.qr };
  } else if (m.event === 'authenticated' || m.event === 'loading') {
    if (conn.state === 'READY') return;
    setLimit(LOAD_LIMIT);
    conn = { ...off(), state: 'CONNECTING', percent: m.percent ?? conn.percent };
  } else if (m.event === 'ready') {
    setLimit(null);
    conn = { ...off(), state: 'READY', number: m.number, name: m.name };
    fs.writeFileSync(LINKED_FILE, JSON.stringify({ number: m.number, name: m.name }), { mode: 0o600 });
  } else if (m.event === 'disconnected') {
    if (['LOGOUT', 'UNPAIRED', 'UNPAIRED_IDLE'].includes(m.reason)) forgetLink(PROBLEM.unlinked);
    else stop(PROBLEM.crashed);
  } else if (m.event === 'failed') {
    stop(PROBLEM[m.reason] ?? PROBLEM.start);
  }
}

/** Starts the connection, if it isn't already on. */
export async function connect() {
  lastSeen = Date.now();
  if (child || conn.state === 'STARTING') return;
  conn = { ...off(), state: 'STARTING' };
  await closingDown;
  if (child || conn.state !== 'STARTING') return;
  fs.mkdirSync(SESSION_DIR, { recursive: true, mode: 0o700 });
  // Only what Chrome needs: none of the server's passwords and keys go to this process.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => /^(PATH|HOME|USER|LOGNAME|LANG|LC_\w+|TZ|TMPDIR|XDG_\w+|LD_LIBRARY_PATH)$/.test(k)));
  const c = fork(WORKER, [], {
    env: { ...env, WA_SESSION_DIR: SESSION_DIR, WA_LINKED: String(Boolean(readLink())), WA_CHROME: config.whatsappWeb.chromePath, WA_NO_SANDBOX: String(config.whatsappWeb.noSandbox) },
    execArgv: [],
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
  });
  child = c;
  setLimit(START_LIMIT);
  c.on('error', (err) => { console.error('WhatsApp Web:', err.message); if (child === c) stop(PROBLEM.start); });
  c.on('exit', () => { if (child === c) { child = null; stop(PROBLEM.crashed); } });
  c.on('message', (m) => {
    if (child !== c) return;
    if (m?.event) { onEvent(m); return; }
    const w = waiting.get(m?.id);
    if (!w) return;
    clearTimeout(w.timer);
    waiting.delete(m.id);
    if (m.error) w.reject(new Error(m.error)); else w.resolve(m.result);
  });
}

/** Closes the connection and removes the saved link: the QR code has to be scanned again. */
export async function unlink() {
  if (job) throw new HttpError(409, 'A message is being sent. Stop it first.');
  if (child && conn.state === 'READY') {
    // WhatsApp also takes it off the phone's list of linked devices.
    const c = child;
    c.send({ logout: true });
    await Promise.race([new Promise((r) => { c.once('exit', r); }), new Promise((r) => { setTimeout(r, 15_000); })]);
  }
  await forgetLink();
}

// Nobody is using it: close Chrome, to give the server its memory back.
setInterval(() => {
  if (!child || job) return;
  if (Date.now() - lastSeen > (conn.state === 'READY' ? IDLE : QR_IDLE)) stop();
}, 30_000).unref();

/** The connection as the page shows it. Asking also says that the page is open. */
export function connection() {
  lastSeen = Date.now();
  const link = ['OFF', 'ERROR'].includes(conn.state) ? readLink() : null;
  const number = conn.number ?? link?.number;
  return { state: conn.state, error: conn.error, qr: conn.qr, percent: conn.percent, saved: Boolean(link), number: number ? `+${number}`.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2') : null, name: conn.name ?? link?.name ?? null };
}

/** Asks the worker to send one message, or for the groups. */
function ask(message) {
  return new Promise((resolve, reject) => {
    if (!child || conn.state !== 'READY') { reject(new Error('timeout')); return; }
    const id = nextId++;
    const timer = setTimeout(() => { waiting.delete(id); reject(new Error('timeout')); }, ANSWER_LIMIT);
    waiting.set(id, { resolve, reject, timer });
    child.send({ id, ...message });
  });
}

/** The WhatsApp groups the linked number is in: [{ id, name, people, canSend }]. `refresh`: ask WhatsApp again. */
export async function groups({ refresh = false } = {}) {
  if (conn.state !== 'READY') throw new HttpError(409, 'WhatsApp is not connected. Connect it first.');
  if (!groupList || refresh) {
    const list = await ask({ groups: true }).catch(() => { throw new HttpError(502, 'Could not get the groups from WhatsApp. Please try again.'); });
    groupList = list.map((g) => ({ ...g, name: g.name || 'Group without a name' })).sort((a, b) => a.name.localeCompare(b.name));
  }
  return groupList;
}

// ── Sending ──────────────────────────────────────────────────
// One message at a time goes out, to one person after the other.
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

/** A message that was going out when the server stopped: the rest can be sent again from the page. */
let recovered = null;
const recover = () => {
  recovered ??= prisma.whatsAppSend.updateMany({ where: { status: 'SENDING' }, data: { status: 'STOPPED', error: 'The server restarted while it was being sent.', finishedAt: new Date() } })
    .catch((err) => { recovered = null; throw err; });
  return recovered;
};

const who = { id: true, name: true, mobile: true, enrolmentNo: true };
const person = (u) => ({ userId: u.id, name: u.enrolmentNo ? advName(u.name) : u.name, mobile: u.mobile });

/** Who { audience, members, mobiles, groupIds } is, as { userId, name, mobile } or, for a WhatsApp group, { name, groupId }. */
async function peopleFor({ audience, members, mobiles, groupIds }) {
  if (audience === 'number') return mobiles.map((mobile) => ({ name: 'Typed number', mobile }));
  if (audience === 'groups') {
    const chosen = (await groups()).filter((g) => groupIds.includes(g.id));
    if (chosen.length !== new Set(groupIds).size) throw new HttpError(409, 'A chosen group is no longer there. Refresh the list of groups and choose again.');
    const closed = chosen.find((g) => !g.canSend);
    if (closed) throw new HttpError(400, `Only admins can send messages in “${closed.name}”.`);
    return chosen.map((g) => ({ name: g.name, groupId: g.id }));
  }
  const where = audience === 'selected' ? { id: { in: members }, status: 'APPROVED', mobile: { not: null } } : audienceFilter(audience);
  return (await prisma.user.findMany({ where, select: who, orderBy: { name: 'asc' } })).map(person);
}

/** Takes the only sending place, or says why not. */
function takePlace() {
  if (job) throw new HttpError(409, 'Another message is still being sent. Wait until it has finished.');
  if (conn.state !== 'READY') throw new HttpError(409, 'WhatsApp is not connected. Connect it first.');
  job = { id: null, stop: false };
  return job;
}

export async function startSend({ text, file, createdById, ...to }) {
  const mine = takePlace();
  try {
    await recover();
    const people = await peopleFor(to);
    if (!people.length) throw new HttpError(400, 'There is nobody to send to. Only approved members with a mobile number are counted.');
    const send = await prisma.whatsAppSend.create({
      data: {
        text, audience: to.audience, createdById, fileName: file?.name ?? null, filePath: file?.path ?? null,
        people: { createMany: { data: people.map((p, position) => ({ ...p, position })) } },
      },
    });
    mine.id = send.id;
    run(mine);
    return { id: send.id, recipients: people.length };
  } catch (err) {
    job = null;
    throw err;
  }
}

/** Sends to everyone who has not got it yet: those still waiting, and those where it failed. */
export async function resumeSend(id) {
  const mine = takePlace();
  try {
    await recover();
    const { count } = await prisma.whatsAppSendRecipient.updateMany({ where: { sendId: id, status: { in: ['WAITING', 'FAILED'] } }, data: { status: 'WAITING', error: null } });
    if (!count) throw new HttpError(409, 'Nobody is left to send this message to.');
    await prisma.whatsAppSend.update({ where: { id }, data: { status: 'SENDING', error: null, finishedAt: null } });
    mine.id = id;
    run(mine);
    return { id, recipients: count };
  } catch (err) {
    job = null;
    throw err;
  }
}

export function stopSend(id) {
  if (job?.id !== id) throw new HttpError(409, 'This message is not being sent any more.');
  job.stop = true;
}

async function run(mine) {
  let reason = null;
  try {
    const send = await prisma.whatsAppSend.findUnique({ where: { id: mine.id }, include: { people: { where: { status: 'WAITING' }, orderBy: { position: 'asc' } } } });
    const file = send.filePath ? { path: path.join(PRIVATE_DIR, send.filePath), name: send.fileName } : undefined;
    let fails = 0;
    for (const [i, p] of send.people.entries()) {
      if (i) await sleep(config.whatsappWeb.gapSeconds * 1000);
      if (mine.stop) { reason = 'Stopped by the office.'; break; }
      if (conn.state !== 'READY') { reason = 'WhatsApp was disconnected.'; break; }
      lastSeen = Date.now();
      let data;
      try {
        const status = await ask({ to: p.groupId ?? p.mobile.replace(/\D/g, ''), text: send.text, file });
        data = { status, sentAt: status === 'SENT' ? new Date() : null };
        fails = 0;
      } catch (err) {
        data = { status: 'FAILED', error: SEND_PROBLEM[err.message] ?? SEND_PROBLEM.error };
        fails += 1;
      }
      await prisma.whatsAppSendRecipient.update({ where: { id: p.id }, data });
      if (fails >= MAX_FAILS && i < send.people.length - 1) { reason = `Stopped after ${MAX_FAILS} messages in a row failed.`; break; }
    }
  } catch (err) {
    console.error('WhatsApp send failed', err);
    reason = 'Something went wrong on the server.';
  }
  await finish(mine.id, reason).catch((err) => console.error('WhatsApp send update failed', err));
  job = null;
}

async function finish(id, reason) {
  const n = await countsOf([id]).then((m) => m.get(id));
  const status = n.waiting ? 'STOPPED' : !n.failed && !n.noWhatsapp ? 'SENT' : n.sent ? 'PARTIAL' : 'FAILED';
  const send = await prisma.whatsAppSend.update({ where: { id }, data: { status, error: n.waiting ? reason : null, finishedAt: new Date() } });
  if (send.filePath && !n.waiting && !n.failed) {
    await prisma.whatsAppSend.update({ where: { id }, data: { filePath: null } });
    await fs.promises.unlink(path.join(PRIVATE_DIR, send.filePath)).catch(() => {});
  }
}

// ── What was sent ────────────────────────────────────────────
const COUNT_KEY = { WAITING: 'waiting', SENT: 'sent', NO_WHATSAPP: 'noWhatsapp', FAILED: 'failed' };

/** Map(send id → { waiting, sent, noWhatsapp, failed }). */
async function countsOf(ids) {
  const out = new Map(ids.map((id) => [id, { waiting: 0, sent: 0, noWhatsapp: 0, failed: 0 }]));
  const rows = ids.length ? await prisma.whatsAppSendRecipient.groupBy({ by: ['sendId', 'status'], where: { sendId: { in: ids } }, _count: true }) : [];
  rows.forEach((r) => { out.get(r.sendId)[COUNT_KEY[r.status]] = r._count; });
  return out;
}

export const audienceLabel = (a) => ({ ...AUDIENCES, selected: 'Chosen members', groups: 'WhatsApp groups', number: 'Mobile numbers' })[a] ?? a;

const sendOut = (s, counts) => ({
  id: s.id, text: s.text, fileName: s.fileName, audience: audienceLabel(s.audience), status: s.status, error: s.error, at: istDateTime(s.createdAt), by: s.createdBy?.name ?? null,
  recipients: counts.waiting + counts.sent + counts.noWhatsapp + counts.failed, ...counts,
});
const withSender = { createdBy: { select: { name: true } } };

export async function listSends({ skip, take }) {
  await recover();
  const [rows, total] = await Promise.all([
    prisma.whatsAppSend.findMany({ orderBy: { createdAt: 'desc' }, skip, take, include: withSender }),
    prisma.whatsAppSend.count(),
  ]);
  const counts = await countsOf(rows.map((r) => r.id));
  return { items: rows.map((r) => sendOut(r, counts.get(r.id))), total };
}

/** One message with everyone it went to; null when it doesn't exist. */
export async function getSend(id) {
  await recover();
  const s = await prisma.whatsAppSend.findUnique({ where: { id }, include: { ...withSender, people: { orderBy: { position: 'asc' } } } });
  if (!s) return null;
  const counts = await countsOf([id]);
  return {
    ...sendOut(s, counts.get(id)),
    people: s.people.map((p) => ({ id: p.id, name: p.name, mobile: prettyPhone(p.mobile), group: Boolean(p.groupId), status: p.status, error: p.error, at: p.sentAt && istDateTime(p.sentAt) })),
  };
}
