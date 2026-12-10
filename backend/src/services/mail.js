// Outgoing email over SMTP (settings: MAIL_* in .env, see .env.example).
//   mailEnabled()                      — is email set up?
//   sendMail({ to, subject, text, html, attachments }) — throws if it cannot be sent
//   bulkMailer(connections)            — the same email to many people: { send(message), close() }
import { readFileSync } from 'node:fs';
import nodemailer from 'nodemailer';
import { config } from '../config/env.js';

const { mail } = config;
let transport = null;
const from = { name: mail.fromName, address: mail.fromAddress };

// The Association's seal in the header of every email (layout() in emailTemplates.js). It travels inside
// the email, so it shows without the mail app downloading anything. Made from frontend/public/logo.svg.
export const LOGO_CID = 'dba-logo';
const logo = { cid: LOGO_CID, filename: 'logo.png', contentType: 'image/png', contentDisposition: 'inline', content: readFileSync(new URL('../assets/email-logo.png', import.meta.url)) };
const withLogo = ({ html, attachments = [] }) => (html?.includes(`cid:${LOGO_CID}`) ? [logo, ...attachments] : attachments);

export const mailEnabled = () => Boolean(mail.host && mail.fromAddress);

const server = () => ({
  host: mail.host,
  port: mail.port,
  secure: mail.encryption === 'ssl' || mail.port === 465, // 465: TLS from the start
  requireTLS: mail.encryption === 'tls', // 587: upgrade with STARTTLS, never send in the clear
  auth: mail.user ? { user: mail.user, pass: mail.password } : undefined,
  connectionTimeout: 15_000,
  greetingTimeout: 15_000,
  socketTimeout: 30_000,
});

function getTransport() {
  transport ??= nodemailer.createTransport(server());
  return transport;
}

export async function sendMail({ to, subject, text, html, attachments }) {
  if (!mailEnabled()) throw new Error('Email is not set up on the server (MAIL_HOST in backend/.env).');
  return getTransport().sendMail({ from, to, subject, text, html, attachments: withLogo({ html, attachments }) });
}

/** Keeps a few connections open and reuses them, instead of signing in to the mail server for every email. */
export function bulkMailer(connections = 3) {
  const pool = nodemailer.createTransport({ ...server(), pool: true, maxConnections: connections });
  return { send: (message) => pool.sendMail({ from, ...message, attachments: withLogo(message) }), close: () => pool.close() };
}

/** Text for HTML email bodies. */
export const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
