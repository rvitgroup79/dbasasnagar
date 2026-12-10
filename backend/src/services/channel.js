// The Association's free WhatsApp Channel. WhatsApp has no way for a website to post on a channel, so
// nothing is sent from here: the Secretary copies the ready message from Send WhatsApp / Notice, pastes
// it in the channel and marks the notice as posted (POST /api/notices/:id/channel). The channel's link
// is saved in Site Settings (setting "channel": { channelUrl }).
import { prisma } from '../lib/prisma.js';

/** The channel link in what was pasted (WhatsApp's own share text has words around it), or null. */
export function channelLink(text) {
  const id = /(?:^|[/\s.])whatsapp\.com\/channel\/([\w-]{10,64})/i.exec(String(text ?? ''))?.[1];
  return id ? `https://whatsapp.com/channel/${id}` : null;
}

/** The saved link, or null when there is none yet. */
export const channelUrl = async () => (await prisma.setting.findUnique({ where: { key: 'channel' } }))?.value?.channelUrl || null;
