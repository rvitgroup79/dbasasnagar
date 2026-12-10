// Notices by email: one email to each member of the chosen audience, with the full text of the notice.
// Sent in the background over the site's own mail account (services/mail.js); the record's sent/failed
// counts update as it goes. Mail accounts limit how many emails they send a day (Gmail: about 500).
import { config } from '../config/env.js';
import { advName } from '../lib/members.js';
import { prisma } from '../lib/prisma.js';
import { noticeEmail } from './emailTemplates.js';
import { bulkMailer } from './mail.js';
import { officeDetails } from './memberMail.js';
import { audienceFilter } from './whatsapp.js';

const AT_ONCE = 3; // connections to the mail server
const GIVE_UP = 5; // failures in a row: the mail server is refusing us, so don't go on trying every member
const niceDate = (d) => d.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' }); // 19 December 2026

/** Starts sending and returns the record at once. Call only when mailEnabled(). */
export async function startEmailBroadcast({ notice, audience = 'all' }) {
  const [people, office] = await Promise.all([
    prisma.user.findMany({ where: audienceFilter(audience, 'email'), select: { name: true, role: true, email: true }, orderBy: { name: 'asc' } }),
    officeDetails(),
  ]);
  const broadcast = await prisma.whatsAppBroadcast.create({
    data: { channel: 'EMAIL', noticeId: notice.id, audience, message: notice.title, recipients: people.length, status: people.length ? 'SENDING' : 'SENT' },
  });
  if (people.length) {
    sendAll(broadcast, people, {
      number: notice.number, tag: notice.tag, title: notice.title, text: notice.body, date: niceDate(notice.date), office,
      pdfUrl: notice.attachmentUrl ? `${config.siteUrl}${notice.attachmentUrl}` : null,
      url: notice.onWebsite ? `${config.siteUrl}/notices/${notice.id}` : null,
    }).catch((err) => console.error('[mail] Notice email broadcast stopped:', err));
  }
  return broadcast;
}

async function sendAll(broadcast, people, message) {
  const save = (data) => prisma.whatsAppBroadcast.update({ where: { id: broadcast.id }, data });
  const mailer = bulkMailer(AT_ONCE);
  const queue = [...people];
  let sent = 0;
  let failed = 0;
  let inARow = 0;
  let lastError = null;
  const worker = async () => {
    while (queue.length) {
      const p = queue.shift();
      try {
        await mailer.send({ to: p.email, ...noticeEmail({ ...message, name: p.role === 'OFFICE_STAFF' ? p.name : advName(p.name) }) });
        sent += 1;
        inARow = 0;
      } catch (err) {
        failed += 1;
        inARow += 1;
        lastError = err.message;
        if (inARow >= GIVE_UP) failed += queue.splice(0).length; // the rest count as not sent
      }
      if ((sent + failed) % 20 === 0) await save({ sent, failed }).catch(() => {});
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  mailer.close();
  if (failed) console.error(`[mail] Notice ${message.number}: ${failed} of ${people.length} emails not sent. Last error: ${lastError}`);
  await save({ sent, failed, error: lastError, status: failed === 0 ? 'SENT' : sent === 0 ? 'FAILED' : 'PARTIAL' });
}
