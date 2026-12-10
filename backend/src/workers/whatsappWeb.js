// The WhatsApp Web connection, in its own process (started by services/whatsappWeb.js, never directly).
// whatsapp-web.js drives WhatsApp Web in a hidden Chrome. Both can crash or hang: here that can't take
// the website down. This process gets none of the server's secrets (database, mail, sign-in keys), and it
// only sends: messages that arrive on the number are not read or saved.
//
// From the service: { id, to, text, file } or { id, groups: true } → answered with { id, result } or { id, error };
// { logout: true }
// To the service:   { event: 'qr' | 'authenticated' | 'loading' | 'ready' | 'disconnected' | 'failed', … }
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SESSION_DIR = process.env.WA_SESSION_DIR;
const PROFILE = path.join(SESSION_DIR, 'session'); // Chrome's folder, named by the library's LocalAuth
const LINKED = process.env.WA_LINKED === 'true'; // a phone was linked before: PROFILE holds the link
const ACK_WAIT_MS = 20_000;
const OPEN_TRIES = 3; // WhatsApp's page sometimes gets stuck while opening: start Chrome again
const OPEN_WAIT_MS = 45_000; // for one try; normally 5 to 20 seconds
const CHROME_PLACES = ['/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];

const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
const tell = (msg) => { if (process.connected) process.send(msg, () => {}); };

let client = null;
let closing = false;

async function close(code = 0) {
  if (closing) return;
  closing = true;
  setTimeout(() => process.exit(code), 8_000); // Chrome didn't close in time
  try { await client?.destroy(); } catch { /* already gone */ }
  process.exit(code);
}

/** Takes this device off the phone's list of linked devices, and removes the saved session. */
async function logout() {
  if (closing) return;
  closing = true;
  setTimeout(() => process.exit(0), 12_000);
  try { await client.logout(); } catch (err) { console.error('WhatsApp Web:', err?.message ?? err); }
  try { await client.destroy(); } catch { /* already closed */ }
  process.exit(0);
}

async function fail(reason) {
  if (closing) return;
  tell({ event: 'failed', reason });
  await close(1);
}

process.on('disconnect', () => close()); // the API stopped or restarted
process.on('SIGTERM', () => close());
process.on('SIGINT', () => close());
// The library lets some errors go unhandled (e.g. when WhatsApp reloads its page). They are not fatal:
// the service has its own time limits for connecting and for each message.
process.on('unhandledRejection', (err) => console.error('WhatsApp Web:', err?.message ?? err));
process.on('uncaughtException', (err) => { console.error('WhatsApp Web:', err); fail('crashed'); });

/** A Chrome left running by an earlier process (killed, not closed) keeps the saved session locked: close it. */
async function closeLeftoverChrome() {
  const lock = path.join(PROFILE, 'SingletonLock'); // a link named "<host>-<pid>"
  const holder = () => {
    try {
      const [, host, pid] = /^(.*)-(\d+)$/.exec(fs.readlinkSync(lock)) ?? [];
      if (host !== os.hostname()) return null;
      return fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes(PROFILE) ? Number(pid) : null;
    } catch { return null; }
  };
  let pid = holder();
  if (pid) process.kill(pid, 'SIGTERM');
  for (let i = 0; pid && i < 40; i += 1) { await sleep(250); pid = holder(); }
}

const stuck = (err) => /timeout|Waiting failed/i.test(String(err?.message ?? err));

/** Why Chrome or the library didn't start, as a code the service explains. */
function startProblem(err) {
  const text = String(err?.message ?? err);
  if (/ERR_MODULE_NOT_FOUND|Cannot find (package|module)/.test(`${err?.code} ${text}`)) return 'not-installed';
  if (/Could not find Chrome|Browser was not found|ENOENT/i.test(text)) return 'no-chrome';
  if (/No usable sandbox|setuid sandbox/i.test(text)) return 'sandbox';
  if (/ERR_(INTERNET_DISCONNECTED|NAME_NOT_RESOLVED|CONNECTION|ADDRESS|NETWORK|TIMED_OUT)/.test(text)) return 'offline';
  if (stuck(err)) return 'timeout';
  return 'start';
}

let MessageMedia;
const acks = new Map(); // message key → what WhatsApp last said about it (1: reached the server, -1: refused)

async function start() {
  let lib; // loaded here, not at the top: it is an optional package
  try { lib = (await import('whatsapp-web.js')).default; } catch (err) { console.error('WhatsApp Web:', err.message); return fail(startProblem(err)); }
  MessageMedia = lib.MessageMedia;
  await closeLeftoverChrome();

  for (let attempt = 1; !closing; attempt += 1) {
    // A browser that WhatsApp has seen but that was never linked can get a lighter sign-in page, without the
    // parts the library needs for the QR code. A clean folder gets the full page.
    if (!LINKED) fs.rmSync(PROFILE, { recursive: true, force: true, maxRetries: 4 });
    client = newClient(lib);
    try {
      await client.initialize();
      client.pupBrowser.on('disconnected', () => fail('crashed'));
      if (!client.pupBrowser.isConnected()) fail('crashed');
      return;
    } catch (err) {
      if (closing) return;
      console.error(`WhatsApp Web (try ${attempt}):`, err?.message ?? err);
      if (!stuck(err) || attempt === OPEN_TRIES) { fail(startProblem(err)); return; }
      await client.destroy().catch(() => {});
    }
  }
}

function newClient(lib) {
  const c = new lib.Client({
    authStrategy: new lib.LocalAuth({ dataPath: SESSION_DIR }),
    webVersionCache: { type: 'none' }, // always the current WhatsApp Web
    authTimeoutMs: OPEN_WAIT_MS,
    puppeteer: {
      executablePath: process.env.WA_CHROME || CHROME_PLACES.find((p) => fs.existsSync(p)),
      handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false, // close() above ends Chrome properly, so the session is saved
      args: process.env.WA_NO_SANDBOX === 'true' ? ['--no-sandbox', '--disable-setuid-sandbox'] : [],
    },
  });
  c.on('qr', (qr) => tell({ event: 'qr', qr }));
  c.on('authenticated', () => tell({ event: 'authenticated' }));
  c.on('loading_screen', (percent) => tell({ event: 'loading', percent: Number(percent) || 0 }));
  c.on('auth_failure', () => fail('start'));
  c.on('ready', () => {
    const { wid, pushname } = c.info ?? {};
    tell({ event: 'ready', number: wid?.server === 'c.us' ? wid.user : null, name: pushname || null });
  });
  c.on('message_ack', (m, ack) => {
    acks.set(m.id.id, ack);
    if (acks.size > 200) acks.delete(acks.keys().next().value);
  });
  c.on('disconnected', (reason) => {
    if (closing) return;
    tell({ event: 'disconnected', reason: String(reason) });
    close();
  });
  return c;
}

let lastFile = { path: null, media: null }; // the same attachment goes to everyone: read it once
function mediaOf(file) {
  if (lastFile.path !== file.path) {
    const media = MessageMedia.fromFilePath(file.path);
    media.filename = file.name;
    lastFile = { path: file.path, media };
  }
  return lastFile.media;
}

/** The WhatsApp groups of this number: name, how many people, and whether it may post there. No messages or members. */
async function groups() {
  const list = await client.pupPage.evaluate(async () => {
    const all = window.require('WAWebCollections');
    const details = all.GroupMetadata || all.WAWebGroupMetadataCollection;
    const { createWid } = window.require('WAWebWidFactory');
    const chats = all.Chat.getModelsArray().filter((c) => c.groupMetadata);
    const yes = (ask) => { try { return ask() === true; } catch { return false; } };
    return Promise.all(chats.map(async (chat) => {
      const id = chat.id._serialized || chat.id.$1;
      // The newest details from WhatsApp; if that fails or takes over 10 seconds, what this device knows already.
      const update = async () => details.update(createWid(id));
      await Promise.race([update(), new Promise((r) => { setTimeout(r, 10_000); })]).catch(() => {});
      const { participants, announce, isParentGroup } = chat.groupMetadata;
      return {
        id, name: chat.formattedTitle || chat.name || '', people: participants?.length ?? 0,
        left: yes(() => participants.iAmMember() === false), // this number is no longer in the group
        community: isParentGroup === true, // a community's own entry, not a group to write in
        canSend: !announce || yes(() => chat.iAmAdmin()) || yes(() => participants.iAmAdmin()), // "only admins can send messages"
      };
    }));
  });
  return list.filter((g) => !g.left && !g.community).map(({ id, name, people, canSend }) => ({ id, name, people, canSend }));
}

/** Sends one message, to a mobile number or a group, and waits until WhatsApp's server has it. */
async function send({ to, text, file }) {
  const wid = to.endsWith('@g.us') ? { _serialized: to } : await client.getNumberId(to);
  if (!wid) return 'NO_WHATSAPP';
  const options = { sendSeen: false, waitUntilMsgSent: true };
  const msg = file
    ? await client.sendMessage(wid._serialized, mediaOf(file), { ...options, caption: text || undefined })
    : await client.sendMessage(wid._serialized, text, options);
  if (!msg) throw new Error('refused');
  const ack = () => Math.max(msg.ack ?? 0, acks.get(msg.id.id) ?? 0);
  const refused = () => msg.ack === -1 || acks.get(msg.id.id) === -1;
  for (const until = Date.now() + ACK_WAIT_MS; ack() < 1; await sleep(250)) {
    if (refused()) throw new Error('refused');
    if (Date.now() > until) throw new Error('unconfirmed');
  }
  return 'SENT';
}

process.on('message', async (m) => {
  if (m?.logout) { logout(); return; }
  if (!m?.id) return;
  try {
    tell({ id: m.id, result: m.groups ? await groups() : await send(m) });
  } catch (err) {
    const known = ['refused', 'unconfirmed'].includes(err?.message);
    if (!known) console.error('WhatsApp Web:', err?.message ?? err);
    tell({ id: m.id, error: known ? err.message : 'error' });
  }
});

start();
