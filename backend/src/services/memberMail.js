// Emailing a member about their registration or renewal. The step that led to the email stands even if
// the email fails: the office sees that, and the activity log keeps every email as sent or not sent.
import { HttpError } from '../lib/http.js';
import { advName } from '../lib/members.js';
import { prisma } from '../lib/prisma.js';
import { logActivity } from './activity.js';
import { channelUrl } from './channel.js';
import { mailEnabled, sendMail } from './mail.js';

/** "Simran Kaur Adv (PH/2020/2025)", for the activity log. */
export const memberLabel = (u) => `${advName(u.name)}${u.enrolmentNo ? ` (${u.enrolmentNo})` : ''}`;

/** The Bar office's contact details and WhatsApp Channel link (Site Settings), for the email footer. */
export async function officeDetails() {
  const [office, channel] = await Promise.all([prisma.setting.findUnique({ where: { key: 'office' } }), channelUrl()]);
  return { ...office?.value, channelUrl: channel };
}

/**
 * makeMessage(): → { subject, text, html, attachments? }. Never throws:
 * → { sent: true, to, subject } or { sent: false, to, error }.
 */
export async function emailMemberLogged(req, u, makeMessage, { module = 'Members', action = 'Emailed member' } = {}) {
  let email;
  try {
    if (!u.email) throw new HttpError(400, 'The member has no email address.');
    const message = await makeMessage();
    await sendMail({ to: u.email, ...message });
    email = { sent: true, to: u.email, subject: message.subject };
  } catch (err) {
    if (!(err instanceof HttpError)) console.error(`[mail] Email to ${memberLabel(u)} not sent:`, err.message);
    email = { sent: false, to: u.email, error: err instanceof HttpError ? err.message : mailEnabled() ? 'The email could not be sent.' : 'Email is not set up on the server.' };
  }
  await logActivity(req, {
    user: req.user ?? u, module, action: email.sent ? action : 'Email not sent',
    detail: `${memberLabel(u)} — ${email.sent ? `“${email.subject}” to ${email.to}` : email.error}`,
  });
  return email;
}
