// Outgoing email over SMTP (settings: MAIL_* in .env, see .env.example).
//   mailEnabled()                      — is email set up?
//   sendMail({ to, subject, text, html }) — throws if it cannot be sent
import nodemailer from 'nodemailer';
import { config } from '../config/env.js';

const { mail } = config;
let transport = null;

export const mailEnabled = () => Boolean(mail.host && mail.fromAddress);

function getTransport() {
  transport ??= nodemailer.createTransport({
    host: mail.host,
    port: mail.port,
    secure: mail.encryption === 'ssl' || mail.port === 465, // 465: TLS from the start
    requireTLS: mail.encryption === 'tls', // 587: upgrade with STARTTLS, never send in the clear
    auth: mail.user ? { user: mail.user, pass: mail.password } : undefined,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
  return transport;
}

export async function sendMail({ to, subject, text, html }) {
  if (!mailEnabled()) throw new Error('Email is not set up on the server (MAIL_HOST in backend/.env).');
  return getTransport().sendMail({ from: { name: mail.fromName, address: mail.fromAddress }, to, subject, text, html });
}

/** Text for HTML email bodies. */
export const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
