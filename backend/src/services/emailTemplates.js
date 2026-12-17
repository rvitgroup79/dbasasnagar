// Emails the site sends, in the Association's style. Built with tables and inline
// styles so they look the same in Gmail, Outlook and phone mail apps (the one <style>
// only narrows the margins on phones; the one image, the seal, is in mail.js). Each has a plain-text version for mail apps that don't show HTML.
//   memberSignInEmail({ name, enrolmentNo, password, office }) → { subject, text, html }
//   contactReplyEmail({ subject, reply, original, office })     → { subject, text, html }
//   noticeEmail({ name, number, tag, date, title, text, url, pdfUrl, office }) → { subject, text, html }
// The emails of the new member workflow are in registrationEmails.js, built from the same parts.
// `office` is the Bar office's details from Site Settings ({ address, phone, email, channelUrl });
// fields not saved there are left out.
import { config } from '../config/env.js';
import { LOGO_CID, escapeHtml as esc } from './mail.js';
import { advName } from '../lib/members.js';

export const C = { ink: '#1A1E23', ink2: '#3B4149', muted: '#6A6F76', line: '#E4DBCC', paper: '#F4EFE6', panel: '#FAF7F2', brand: '#A2452D', brandDark: '#6E2C1C', tint: '#FBF2EE', night: '#16202A', goldLight: '#D9C08A' };
export const SANS = "Arial,'Helvetica Neue',Helvetica,sans-serif";
export const SERIF = "Georgia,'Times New Roman',serif";
export const MONO = "'Courier New',Courier,monospace";

export const ORG = 'District Bar Association, SAS Nagar, Mohali';
export const lines = (s) => String(s ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

const PLACE = 'S.A.S. Nagar (Mohali), Punjab';
// Keeps a mail app's preview line to the preheader: without it, a short one is followed by the header's text.
const FILLER = '&#8199;&#65279;&#847; '.repeat(60);

/** The page around every email: header with the seal, white card, the office's details and links. */
export function layout({ title, preheader, body, office, why }) {
  const address = lines(office?.address).join(', ');
  const quiet = (href, label) => `<a href="${esc(href)}" style="color:${C.ink2};text-decoration:underline;">${esc(label)}</a>`;
  const contact = [office?.phone?.trim() && `Phone ${esc(office.phone.trim())}`, office?.email?.trim() && quiet(`mailto:${office.email.trim()}`, office.email.trim())].filter(Boolean).join(' &nbsp;·&nbsp; ');
  const links = [['Website', config.siteUrl], ['Notices', `${config.siteUrl}/notices`], ['Advocate e-Diary', `${config.siteUrl}/login`], office?.channelUrl && ['WhatsApp Channel', office.channelUrl]]
    .filter(Boolean).map(([label, href]) => quiet(href, label)).join(' &nbsp;·&nbsp; ');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(title)}</title>
<style>@media (max-width:480px){.pad{padding-left:22px!important;padding-right:22px!important}.outer{padding:0!important}.card{border-radius:0!important;border-left:0!important;border-right:0!important}}</style></head>
<body style="margin:0;padding:0;background:${C.paper};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(preheader)}${FILLER}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.paper};">
<tr><td class="outer" align="center" style="padding:32px 12px;">
  <table class="card" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#FFFFFF;border:1px solid ${C.line};border-radius:12px;border-collapse:separate;overflow:hidden;">
    <tr><td class="pad" style="background:${C.night};padding:22px 36px;border-bottom:4px solid ${C.brand};">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="width:72px;padding-right:16px;vertical-align:middle;"><img src="cid:${LOGO_CID}" width="72" height="72" alt="" style="display:block;width:72px;height:72px;border:0;"></td>
        <td style="vertical-align:middle;">
          <div style="font:600 22px/1.25 ${SERIF};color:#FFFFFF;">District Bar Association</div>
          <div style="font:13px/1.5 ${SANS};color:${C.goldLight};margin-top:3px;">${PLACE}</div>
        </td>
      </tr></table>
    </td></tr>
    <tr><td class="pad" style="padding:34px 36px 32px;font:16px/1.65 ${SANS};color:${C.ink};">${body}</td></tr>
    <tr><td class="pad" style="padding:20px 36px 22px;background:${C.panel};border-top:1px solid ${C.line};font:13px/1.7 ${SANS};color:${C.muted};">
      ${address || contact ? `<div style="font-weight:bold;color:${C.ink2};">Bar office</div>` : ''}
      ${address ? `<div>${esc(address)}</div>` : ''}
      ${contact ? `<div>${contact}</div>` : ''}
      <div${address || contact ? ' style="margin-top:10px;"' : ''}>${links}</div>
    </td></tr>
  </table>
  ${why ? `<div class="pad" style="max-width:600px;padding:16px 8px 20px;font:12px/1.6 ${SANS};color:${C.muted};">${esc(why)}</div>` : ''}
</td></tr>
</table>
</body></html>`;
}

/** A button that works in every mail app (a padded link in a coloured cell). */
export const button = (href, label) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 10px;"><tr>
<td style="background:${C.brand};border-radius:6px;"><a href="${esc(href)}" style="display:inline-block;padding:13px 26px;font:bold 15px/1.2 ${SANS};color:#FFFFFF;text-decoration:none;border-radius:6px;">${esc(label)}</a></td>
</tr></table>`;

/** A labelled row in a details box. */
export const row = (label, value, last = false) => `<tr>
<td style="padding:14px 18px 12px;${last ? '' : `border-bottom:1px solid ${C.line};`}font:13px/1.4 ${SANS};color:${C.muted};width:40%;vertical-align:top;">${label}</td>
<td style="padding:12px 18px;${last ? '' : `border-bottom:1px solid ${C.line};`}font:15px/1.4 ${SANS};color:${C.ink};vertical-align:top;">${value}</td>
</tr>`;

/** To a member added by the Bar office: how to sign in, with their temporary password. */
export function memberSignInEmail({ name, enrolmentNo, password, office }) {
  const loginUrl = `${config.siteUrl}/login`;
  const who = advName(name);
  const subject = 'Welcome to the Advocate e-Diary — your sign-in details';
  const why = 'You are receiving this email because the Bar office added you as a member of the District Bar Association, SAS Nagar, Mohali.';

  const body = `
<h1 style="margin:0 0 18px;font:600 24px/1.3 ${SERIF};color:${C.ink};">Welcome to the Advocate <span style="white-space:nowrap;">e-Diary</span></h1>
<p style="margin:0 0 14px;">Dear ${esc(who)},</p>
<p style="margin:0 0 22px;">You have been added as a member of the ${ORG}. Your Advocate e-Diary account is ready — sign in with the details below to keep your case diary, see the Bar's notices and court holidays, and pay your subscription.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.panel};border:1px solid ${C.line};border-radius:8px;border-collapse:separate;">
${row('Sign in on', '<b>Advocate</b> tab')}
${row('Enrolment no.', `<b style="font-family:${MONO};font-size:16px;">${esc(enrolmentNo)}</b><div style="font-size:12px;color:${C.muted};margin-top:3px;">or your registered mobile number</div>`)}
${row('Temporary password', `<span style="display:inline-block;font:bold 18px/1.2 ${MONO};letter-spacing:0.08em;color:${C.ink};background:#FFFFFF;border:1px dashed ${C.brand};border-radius:6px;padding:7px 12px;">${esc(password)}</span>`, true)}
</table>
${button(loginUrl, 'Sign in to the Advocate e-Diary')}
<p style="margin:0 0 24px;font-size:13px;color:${C.muted};">Or open <a href="${esc(loginUrl)}" style="color:${C.brand};">${esc(loginUrl)}</a></p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="border-left:3px solid ${C.brand};background:#FBF2EE;padding:12px 16px;font:13px/1.6 ${SANS};color:${C.ink2};border-radius:0 6px 6px 0;">
<b style="color:${C.brandDark};">Keep your account safe.</b> This password is temporary — please change it after you sign in (<b>My Profile → Change password</b>). Don't share it with anyone; the Bar office will never ask you for your password.
</td></tr></table>
<p style="margin:26px 0 0;">With regards,<br><b>Bar office</b><br>${ORG}</p>`;

  const text = [
    `Dear ${who},`,
    '',
    `You have been added as a member of the ${ORG}. Your Advocate e-Diary account is ready.`,
    '',
    `Sign in at:          ${loginUrl}  (Advocate tab)`,
    `Enrolment no.:       ${enrolmentNo}  (or your registered mobile number)`,
    `Temporary password:  ${password}`,
    '',
    'This password is temporary — please change it after you sign in (My Profile → Change password).',
    "Don't share it with anyone; the Bar office will never ask you for your password.",
    '',
    'With regards,',
    'Bar office',
    ORG,
    ...lines(office?.address).length ? [lines(office.address).join(', ')] : [],
    ...[office?.phone?.trim() && `Phone: ${office.phone.trim()}`, office?.email?.trim() && `Email: ${office.email.trim()}`].filter(Boolean),
    '',
    why,
  ].join('\n');

  return { subject, text, html: layout({ title: subject, preheader: `Your sign-in details: enrolment no. ${enrolmentNo} and a temporary password.`, body, office, why }) };
}

const paras = (s) => String(s ?? '').split(/\r?\n\s*\r?\n/).map((p) => p.trim()).filter(Boolean);
const withBreaks = (s) => esc(s).replace(/\r?\n/g, '<br>');

/**
 * A notice of the Association, in full. `text` is the notice as typed (blank lines make paragraphs);
 * url: the notice on the website, pdfUrl: its attached PDF — either can be null.
 */
export function noticeEmail({ name, number, tag, date, title, text: notice, url, pdfUrl, office }) {
  const kind = tag === 'Resolution' ? 'Resolution' : 'Notice';
  const label = tag === 'Resolution' || tag === 'General' ? kind : `${tag} notice`; // "Holiday notice"
  const subject = `${kind}: ${title}`;
  const why = `You are receiving this email because your email address is registered with the ${ORG}.`;
  const links = [pdfUrl && ['Open the attached PDF', pdfUrl], url && ['Read it on the website', url]].filter(Boolean);

  const body = `
<div style="margin:0 0 12px;"><span style="display:inline-block;background:${C.tint};border:1px solid #EBCFC4;border-radius:20px;padding:4px 13px;font:bold 12px/1.4 ${SANS};color:${C.brandDark};">${esc(label)}</span></div>
<h1 style="margin:0 0 20px;font:600 28px/1.25 ${SERIF};color:${C.ink};">${esc(title)}</h1>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 26px;border-top:1px solid ${C.line};border-bottom:1px solid ${C.line};"><tr>
${[[`${kind} no.`, number], ['Date', date]].map(([k, v]) => `<td width="50%" style="padding:12px 12px 12px 0;vertical-align:top;"><div style="font:12px/1.5 ${SANS};color:${C.muted};">${k}</div><div style="font:bold 15px/1.45 ${SANS};color:${C.ink};">${esc(v)}</div></td>`).join('\n')}
</tr></table>
<p style="margin:0 0 16px;">Dear ${esc(name)},</p>
${paras(notice).map((p) => `<p style="margin:0 0 16px;">${withBreaks(p)}</p>`).join('\n')}
${links.length ? `${button(links[0][1], links[0][0])}${links[1] ? `\n<p style="margin:0 0 14px;"><a href="${esc(links[1][1])}" style="color:${C.brand};">${links[1][0]}</a></p>` : ''}` : ''}
<p style="margin:26px 0 0;">With regards,<br><b>Bar office</b><br>${ORG}</p>`;

  const text = [
    [`${kind} no. ${number}`, date].join(' · '),
    title,
    '',
    `Dear ${name},`,
    '',
    String(notice ?? '').trim(),
    '',
    ...links.map(([what, href]) => `${what}: ${href}`),
    ...links.length ? [''] : [],
    'With regards,',
    'Bar office',
    ORG,
    ...lines(office?.address).length ? [lines(office.address).join(', ')] : [],
    ...[office?.phone?.trim() && `Phone: ${office.phone.trim()}`, office?.email?.trim() && `Email: ${office.email.trim()}`, office?.channelUrl && `WhatsApp Channel: ${office.channelUrl}`].filter(Boolean),
    '',
    why,
  ].join('\n');

  return { subject, text, html: layout({ title: subject, preheader: lines(notice).join(' ').slice(0, 140), body, office, why }) };
}

/**
 * The Bar office's reply to a message sent from the website's Contact page. `reply` is the
 * text exactly as the office wrote it (greeting and sign-off included); the person's own
 * message is quoted under it. original: { subject, message, sentOn } (sentOn e.g. "04 Dec 2026 at 14:49").
 */
export function contactReplyEmail({ subject, reply, original, office }) {
  const why = `You are receiving this email because you sent a message to the ${ORG} from the Contact page of its website.`;

  const body = `
${paras(reply).map((p) => `<p style="margin:0 0 14px;">${withBreaks(p)}</p>`).join('\n')}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:26px;"><tr>
<td style="border-left:3px solid ${C.line};padding:4px 0 4px 16px;font:13px/1.6 ${SANS};color:${C.muted};">
<div style="font-weight:bold;color:${C.ink2};margin-bottom:6px;">Your message of ${esc(original.sentOn)}</div>
${original.subject ? `<div style="margin-bottom:6px;color:${C.ink2};">${esc(original.subject)}</div>` : ''}
<div>${withBreaks(String(original.message ?? '').trim())}</div>
</td></tr></table>`;

  const text = [
    String(reply ?? '').trim(),
    '',
    `----- Your message of ${original.sentOn} -----`,
    ...original.subject ? [original.subject] : [],
    String(original.message ?? '').trim(),
    '',
    '--',
    `Bar office, ${ORG}`,
    ...lines(office?.address).length ? [lines(office.address).join(', ')] : [],
    ...[office?.phone?.trim() && `Phone: ${office.phone.trim()}`, office?.email?.trim() && `Email: ${office.email.trim()}`].filter(Boolean),
    '',
    why,
  ].join('\n');

  const preheader = `Reply from the Bar office${original.subject ? ` to “${original.subject}”` : ' to your message'}.`;
  return { subject, text, html: layout({ title: subject, preheader, body, office, why }) };
}
