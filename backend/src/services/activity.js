// Activity log — "which user did what, with date and time" (client brief).
import { ROLE_LABEL } from '../config/permissions.js';
import { prisma } from '../lib/prisma.js';

/**
 * logActivity(req, { module: 'Members', action: 'Final approval', detail: '…' })
 * Never throws: a logging failure must not break the action itself.
 */
export async function logActivity(req, { module, action, detail = null, meta = null, user = req?.user }) {
  try {
    await prisma.activityLog.create({
      data: {
        userId: user?.id ?? null,
        userName: user?.name ?? 'Visitor',
        role: user ? ROLE_LABEL[user.role] ?? user.role : 'Visitor',
        module,
        action,
        detail,
        meta: meta ?? undefined,
        ip: req?.ip ?? null,
      },
    });
  } catch (err) {
    console.error('Activity log failed', err);
  }
}
