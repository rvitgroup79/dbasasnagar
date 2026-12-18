// Sessions: a signed JWT in an httpOnly cookie. The user is re-read from the
// database on every request, so role changes and suspensions apply at once.
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { can, isAdminRole } from '../config/permissions.js';
import { HttpError } from '../lib/http.js';
import { prisma } from '../lib/prisma.js';

export const COOKIE = 'dba_session';

export function setSession(res, user) {
  const token = jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: `${config.sessionDays}d` });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'lax',
    maxAge: config.sessionDays * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export const clearSession = (res) => res.clearCookie(COOKIE, { path: '/' });

/** Runs on every request: sets req.user when a valid session cookie is present. */
export async function loadUser(req, _res, next) {
  const token = req.cookies?.[COOKIE];
  if (!token) return next();
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    return next();
  }
  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (user && user.status === 'APPROVED') req.user = user;
  next();
}

/** Signed in with a temporary password: nothing but choosing a new password (POST /api/auth/change-password). */
function tempPasswordBlock(req) {
  if (req.user.mustChangePassword && req.originalUrl.split('?')[0] !== '/api/auth/change-password') {
    throw new HttpError(403, 'Please choose your own password first.', { mustChangePassword: true });
  }
}

export function requireAuth(req, _res, next) {
  if (!req.user) throw new HttpError(401, 'Please sign in to continue.');
  tempPasswordBlock(req);
  next();
}

export function requireAdmin(req, _res, next) {
  if (!req.user) throw new HttpError(401, 'Please sign in to continue.');
  tempPasswordBlock(req);
  if (!isAdminRole(req.user.role)) throw new HttpError(403, 'This page is only for the Bar office.');
  next();
}

/** requirePermission('accounts.manage') — see config/permissions.js */
export const requirePermission = (permission) => (req, _res, next) => {
  if (!req.user) throw new HttpError(401, 'Please sign in to continue.');
  tempPasswordBlock(req);
  if (!can(req.user.role, permission)) throw new HttpError(403, 'Your role does not allow this action.');
  next();
};
