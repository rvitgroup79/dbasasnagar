// WhatsApp notices via the Meta WhatsApp Cloud API.
// Bulk messages must use a template pre-approved by Meta. The default template
// (WHATSAPP_TEMPLATE, e.g. "dba_notice") has two body variables:
//   {{1}} notice title   {{2}} link to the notice on the website
// Without WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID the broadcast is recorded
// as DRY_RUN — handy for the demo and for development.
import { config } from '../config/env.js';
import { membershipFilter, paidUpFilter } from '../lib/members.js';
import { prisma } from '../lib/prisma.js';

export const AUDIENCES = {
  all: 'All approved members',
  regular: 'Regular members',
  provisional: 'Provisional members',
  'dues-pending': 'Members with dues pending',
  office: 'Office bearers & staff',
};

export const whatsappConfigured = () => Boolean(config.whatsapp.token && config.whatsapp.phoneNumberId);

/** The people of an audience who can be reached: `contact` is 'mobile' (WhatsApp) or 'email'. */
export function audienceFilter(audience, contact = 'mobile') {
  const base = { status: 'APPROVED', [contact]: { not: null } };
  switch (audience) {
    case 'regular': return { ...base, role: 'ADVOCATE', ...membershipFilter('Regular') };
    case 'provisional': return { ...base, role: 'ADVOCATE', ...membershipFilter('Provisional') };
    case 'dues-pending': return { ...base, role: 'ADVOCATE', NOT: paidUpFilter() };
    case 'office': return { ...base, role: { not: 'ADVOCATE' } };
    default: return base;
  }
}

export const countAudience = (audience, contact) => prisma.user.count({ where: audienceFilter(audience, contact) });

async function sendTemplate(to, params) {
  const { apiVersion, phoneNumberId, token, template, lang } = config.whatsapp;
  const r = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: to.replace(/\D/g, ''),
      type: 'template',
      template: {
        name: template,
        language: { code: lang },
        components: [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }],
      },
    }),
  });
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw new Error(body?.error?.message || `WhatsApp API ${r.status}`);
  }
}

/**
 * Starts a broadcast and returns its record immediately; messages are sent in
 * the background and the record's sent/failed counts update as they go.
 */
export async function startBroadcast({ notice = null, audience = 'all', message }) {
  const recipients = await prisma.user.findMany({ where: audienceFilter(audience), select: { mobile: true } });
  const live = whatsappConfigured();
  const broadcast = await prisma.whatsAppBroadcast.create({
    data: {
      noticeId: notice?.id ?? null,
      audience,
      message,
      recipients: recipients.length,
      status: live ? 'SENDING' : 'DRY_RUN',
    },
  });
  if (!live || recipients.length === 0) {
    if (live) await prisma.whatsAppBroadcast.update({ where: { id: broadcast.id }, data: { status: 'SENT' } });
    return broadcast;
  }

  const link = notice ? `${config.siteUrl}/notices/${notice.id}` : config.siteUrl;
  const params = [message.slice(0, 900), link];
  queueMicrotask(async () => {
    let sent = 0;
    let failed = 0;
    let lastError = null;
    const queue = recipients.map((r) => r.mobile);
    const worker = async () => {
      while (queue.length) {
        const to = queue.shift();
        try {
          await sendTemplate(to, params);
          sent += 1;
        } catch (err) {
          failed += 1;
          lastError = err.message;
        }
      }
    };
    await Promise.all(Array.from({ length: 8 }, worker)); // ~8 parallel requests, well within Meta's limits
    await prisma.whatsAppBroadcast.update({
      where: { id: broadcast.id },
      data: { sent, failed, error: lastError, status: failed === 0 ? 'SENT' : sent === 0 ? 'FAILED' : 'PARTIAL' },
    }).catch((err) => console.error('WhatsApp broadcast update failed', err));
  });
  return broadcast;
}
