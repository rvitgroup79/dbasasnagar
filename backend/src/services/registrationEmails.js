// Emails to a new member, one for each step of the registration workflow (services/registration.js):
//   welcomeEmail            registered: sign in as an applicant and fill in the membership form
//   formReceivedEmail       membership form submitted, under review (no office bearer is named in emails to the member)
//   paymentEmail            President approved: how to pay, with the fee and the UPI QR code
//   slipReceivedEmail       payment slip received, waiting for the Treasurer
//   paymentRejectedEmail    Treasurer rejected the payment: the reason, and how to send it again
//   confirmationEmail       Treasurer confirmed the payment: the account is active
//   rejectedEmail           the registration was rejected, with the reason
//   paymentVerifiedEmail    only those who paid before the President's approval (the old order): waiting for the President
// and one to the President, the Secretary and the Bar office: newRegistrationEmail, when the membership form is submitted.
// Each takes { name, memberId, referenceNo, enrolmentNo, url, office, plan, fee, presidentApproved, … } and returns { subject, text, html, attachments? }.
// url is the member's own registration page (status, payment, slip upload).
import QRCode from 'qrcode';
import { config } from '../config/env.js';
import { advName } from '../lib/members.js';
import { C, MONO, ORG, SANS, SERIF, button, layout, lines, row } from './emailTemplates.js';
import { escapeHtml as esc } from './mail.js';

const WHY = `You are receiving this email because you registered as a member of the ${ORG}.`;
export const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

/**
 * One description → the HTML and the plain-text email.
 *   intro: paragraphs · done: ticked lines · rows: [label, value, 'mono'?] · steps: numbered lines
 *   why: the footer line saying why they get this email (default: they registered)
 *   toOffice: to the Bar office itself, so without "Dear …" and "With regards, Bar office"
 *   image: { cid, alt, caption } · cta: { href, label } · callout: { title, text } · outro: paragraphs
 *   rowsTitle / stepsTitle: an optional small heading above the rows / the steps
 *   list: { title, intro, items }: a bulleted list after the button (e.g. documents to bring)
 */
export function build({ subject, preheader, heading, name, office, intro, done = [], rows = [], steps = [], image, cta, callout, outro = [], why = WHY, toOffice = false, plainName = false, rowsTitle, stepsTitle, list }) {
  // plainName: the reader may not be an advocate (Donation & Tickets), so no "Adv" after the name.
  const dear = toOffice ? 'Hello,' : `Dear ${plainName ? name : advName(name)},`;
  const para = (t) => `<p style="margin:0 0 14px;">${esc(t)}</p>`;
  const title = (t) => (t ? `<h2 style="margin:22px 0 8px;font:600 16px/1.4 ${SANS};color:${C.ink};">${esc(t)}</h2>` : '');
  const body = `
<h1 style="margin:0 0 18px;font:600 24px/1.3 ${SERIF};color:${C.ink};">${esc(heading)}</h1>
${para(dear)}
${intro.map(para).join('\n')}
${done.length ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 18px;">${done.map((t) => `<tr><td style="padding:5px 12px 5px 0;font:bold 16px/1.4 ${SANS};color:#2E6B4A;vertical-align:top;">&#10003;</td><td style="padding:5px 0;font:15px/1.5 ${SANS};color:${C.ink};">${esc(t)}</td></tr>`).join('')}</table>` : ''}
${rows.length ? `${title(rowsTitle)}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 22px;background:${C.panel};border:1px solid ${C.line};border-radius:8px;border-collapse:separate;">
${rows.map(([label, value, mono], i) => row(esc(label), mono ? `<b style="font-family:${MONO};font-size:16px;">${esc(value)}</b>` : `<b>${esc(value)}</b>`, i === rows.length - 1)).join('\n')}
</table>` : ''}
${image ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;"><tr><td align="center" style="padding:18px;border:1px dashed ${C.line};border-radius:8px;">
<img src="cid:${image.cid}" width="200" height="200" alt="${esc(image.alt)}" style="display:block;width:200px;height:200px;border:0;">
<div style="font:13px/1.6 ${SANS};color:${C.muted};margin-top:10px;">${esc(image.caption)}</div>
</td></tr></table>` : ''}
${steps.length ? `${title(stepsTitle)}<ol style="margin:0 0 18px;padding-left:22px;">${steps.map((t) => `<li style="margin:0 0 8px;">${esc(t)}</li>`).join('')}</ol>` : ''}
${cta ? `${button(cta.href, cta.label)}\n<p style="margin:0 0 24px;font-size:13px;color:${C.muted};word-break:break-all;">Or open <a href="${esc(cta.href)}" style="color:${C.brand};">${esc(cta.href)}</a></p>` : ''}
${list ? `${title(list.title)}${list.intro ? para(list.intro) : ''}<ul style="margin:0 0 18px;padding-left:22px;">${list.items.map((t) => `<li style="margin:0 0 6px;">${esc(t)}</li>`).join('')}</ul>` : ''}
${callout ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;"><tr>
<td style="border-left:3px solid ${C.brand};background:#FBF2EE;padding:12px 16px;font:14px/1.6 ${SANS};color:${C.ink2};border-radius:0 6px 6px 0;"><b style="color:${C.brandDark};">${esc(callout.title)}</b> ${esc(callout.text)}</td></tr></table>` : ''}
${outro.map(para).join('\n')}
${toOffice ? '' : `<p style="margin:26px 0 0;">With regards,<br><b>Bar office</b><br>${ORG}</p>`}`;

  const gap = (arr) => (arr.length ? [...arr, ''] : []);
  const text = [
    dear, '',
    ...intro.flatMap((t) => [t, '']),
    ...gap(done.map((t) => `[x] ${t}`)),
    ...(rows.length && rowsTitle ? [rowsTitle.toUpperCase()] : []),
    ...gap(rows.map(([label, value]) => `${label}: ${value}`)),
    ...(steps.length && stepsTitle ? [stepsTitle.toUpperCase()] : []),
    ...gap(steps.map((t, i) => `${i + 1}. ${t}`)),
    ...(cta ? [`${cta.label}: ${cta.href}`, ''] : []),
    ...(list ? [list.title.toUpperCase(), ...(list.intro ? [list.intro] : []), ...list.items.map((t) => `- ${t}`), ''] : []),
    ...(callout ? [`${callout.title} ${callout.text}`, ''] : []),
    ...outro.flatMap((t) => [t, '']),
    ...(toOffice ? [] : [
      'With regards,', 'Bar office', ORG,
      ...(lines(office?.address).length ? [lines(office.address).join(', ')] : []),
      ...[office?.phone?.trim() && `Phone: ${office.phone.trim()}`, office?.email?.trim() && `Email: ${office.email.trim()}`].filter(Boolean),
      '',
    ]),
    why,
  ].join('\n');

  return { subject, text, html: layout({ title: subject, preheader, body, office, why }) };
}

/** The member's own numbers, shown in every email: the reference no. until they are a member and have a BAR ID. */
export const ids = ({ memberId, referenceNo, enrolmentNo }) => [memberId || !referenceNo ? ['BAR ID', memberId, 'mono'] : ['Reference no.', referenceNo, 'mono'], ['Enrolment no.', enrolmentNo, 'mono']];
/** The fee, as one total: the security deposit / fund inside it is shown to the Bar office only. */
const feeRows = ({ plan, fee }) => [['Membership plan', plan], ['Total payment', rupees(fee)]];
const statusLink = (url) => ({ href: url, label: 'See your registration' });

/** Registered: how to sign in as an applicant and fill the membership form. loginUrl: the Applicant login page. */
export function welcomeEmail(m) {
  return build({
    ...m,
    subject: 'Welcome — please sign in and fill in your membership form',
    preheader: `Your reference number is ${m.referenceNo}. Sign in with it and your password to fill in the membership form.`,
    heading: 'Welcome to the District Bar Association',
    intro: [
      `Thank you for registering with the ${ORG}. We have received your online membership request.`,
      'Your membership is under review by the Executive Body of the Bar Association, SAS Nagar, Mohali.',
      'You can check the status by logging in or using the link below.',
    ],
    rows: [
      ...ids(m),
      ['Sign in with', 'Your reference number, email or mobile number'],
      ['Password', 'The password you chose when registering'],
      ['Status', 'Membership form to be filled in'],
    ],
    steps: [
      `Log in with Applicant login (${m.loginUrl}) using your reference number and password, or open the link below.`,
      'Fill in the membership form and upload your photo, Aadhaar card, law degree, enrolment certificate and Certificate of Practice (COP). Each document: PDF, JPG or PNG, up to 5 MB.',
      'Accept the undertaking, check your form with View form, then submit it.',
      'Once your registration is approved, we email you how to pay the membership fee.',
    ],
    cta: { href: m.url, label: 'Check status and fill in the form' },
    callout: { title: 'Keep this email.', text: 'You need your reference number to sign in. The Bar office never asks for your password.' },
  });
}

/** The membership form is submitted: under review (also while the President's approval is pending). */
export function formReceivedEmail(m) {
  return build({
    ...m,
    subject: 'Membership form received — your registration is under review',
    preheader: `Reference number ${m.referenceNo}. Your registration is under review.`,
    heading: 'We have received your membership form',
    intro: [
      'Thank you. We have received your membership form, photo and documents.',
      'Your membership is under review by the Executive Body of the Bar Association, SAS Nagar, Mohali. There is nothing to pay or do yet.',
      'You can check the status by logging in or using the link below.',
    ],
    rows: [...ids(m), ['Status', 'Under review']], // no fee yet: it comes with the payment email
    steps: [
      'The Bar office reviews and approves your registration.',
      'We email you how to pay the membership fee, and you upload the payment receipt.',
      'We verify the payment: you get your BAR ID and can sign in.',
    ],
    cta: statusLink(m.url),
  });
}

/** To the Bar office: someone has registered on the website. url: their page in the admin panel. */
export function newRegistrationEmail({ enrolmentYear, mobile, email, chamber, photo, ...m }) {
  const who = advName(m.name);
  return build({
    ...m,
    toOffice: true,
    subject: `New registration: ${who} (${m.enrolmentNo})`,
    preheader: `${m.referenceNo} is waiting for the Secretary’s approval.`,
    heading: 'New member registration',
    intro: [`${who} has submitted the membership form on the website, with the photo and documents. The registration is waiting for the Secretary’s approval.`],
    rows: [
      ['Name', who], ...ids(m), ['Year of enrolment', enrolmentYear],
      ['Mobile', mobile], ['Email', email], ...(chamber ? [['Chamber', chamber]] : []), ...(m.plan ? [['Membership fee', `${rupees(m.fee)} (${m.plan})`]] : []),
      ['Uploaded', 'Photo, Aadhaar card, law degree, enrolment certificate, COP'],
    ],
    cta: { href: m.url, label: 'Open the registration' },
    outro: ['Sign in to the admin panel to check the details and the documents, then approve or reject the registration.'],
    why: 'You are receiving this email because new registrations on the website are sent to the President, the Secretary and the address in Admin → Site Settings.',
  });
}

export async function paymentEmail({ upi, ...m }) {
  const png = await QRCode.toBuffer(upi.link, { type: 'png', width: 400, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#16202A', light: '#FFFFFF' } });
  const email = build({
    ...m,
    subject: `Membership form approved — please pay your membership fee of ${rupees(m.fee)}`,
    preheader: `Your online membership form has been approved. Please pay ${rupees(m.fee)} using the link in this email.`,
    heading: 'Your online membership form has been approved',
    intro: ['Your online membership form has been approved and you are requested to make the payment in your login ID by using the link attached below.'],
    rows: [...ids(m), ...feeRows(m), ['Pay to', upi.payeeName], ['UPI ID', upi.upiId, 'mono']],
    image: { cid: 'upi-qr', alt: `UPI QR code to pay ${rupees(m.fee)}`, caption: `Scan with any UPI app (GPay, PhonePe, Paytm, BHIM) to pay ${rupees(m.fee)}` },
    steps: [
      `Scan the QR code with any UPI app and pay ${rupees(m.fee)}.`,
      'Save the payment receipt: a screenshot or PDF from your UPI app.',
      'Open your registration page with the button below and upload the receipt.',
    ],
    cta: { href: m.url, label: 'Make the payment' },
    list: {
      title: 'Required documents',
      intro: `Deposit the following documents in the office of the Association, SAS Nagar, Mohali, for further necessary action.`,
      items: [
        'Printout of the membership form (print it from the same link: Print membership form).',
        'Document – Aadhaar Card / Law Degree / COP Certificate.',
        'Enrolment Certificate.',
        'Receipt of Payment.',
      ],
    },
    callout: { title: 'Pay safely.', text: `Pay only to the UPI ID above. The Bar office never asks for your UPI PIN or an OTP. This link is for you only: please don’t share it.` },
    outro: ['We then verify your payment. After that you get your BAR ID and can sign in.'],
  });
  return { ...email, attachments: [{ filename: 'upi-qr.png', content: png, contentType: 'image/png', cid: 'upi-qr', contentDisposition: 'inline' }] };
}

export function slipReceivedEmail(m) {
  return build({
    ...m,
    subject: 'Payment submitted — waiting for verification',
    preheader: `We have your receipt for ${rupees(m.fee)}. We will verify it.`,
    heading: 'We have received your payment receipt',
    intro: ['Thank you. We will now check your payment. We will email you the result, so there is nothing more to do for now.'],
    rows: [...ids(m), ...feeRows(m), ...(m.reference ? [['UTR / reference no.', m.reference, 'mono']] : []), ['Status', 'Payment submitted, pending verification']],
    cta: statusLink(m.url),
  });
}

export function paymentRejectedEmail(m) {
  return build({
    ...m,
    subject: 'Your membership payment could not be verified',
    preheader: `Reason: ${m.reason}`,
    heading: 'Your payment could not be verified',
    intro: ['We checked your payment and could not confirm it.'],
    rows: [['Reason', m.reason], ...ids(m), ...feeRows(m)],
    steps: [
      'If you have already paid, open your registration page and upload a clear receipt that shows the UTR number, amount and date.',
      'If the payment did not go through, pay again with the QR code on the same page, then upload the new receipt.',
    ],
    cta: { href: m.url, label: 'Send the receipt again' },
    outro: ['If you think this is a mistake, please contact the Bar office.'],
  });
}

export function paymentVerifiedEmail(m) {
  return build({
    ...m,
    subject: 'Payment verified — waiting for final approval',
    preheader: `Your payment of ${rupees(m.fee)} is verified.`,
    heading: 'Your payment is verified',
    intro: ['Your membership payment is verified. Your registration is now waiting for the final approval.'],
    rows: [...ids(m), ...feeRows(m), ...(m.receiptNo ? [['Receipt no.', m.receiptNo, 'mono']] : []), ['Status', 'Payment verified, waiting for final approval']],
    cta: statusLink(m.url),
    outro: ['You can sign in after the final approval. We will email you then.'],
  });
}

export function confirmationEmail(m) {
  return build({
    ...m,
    subject: 'Membership confirmed — your account is now active',
    preheader: `Your BAR ID is ${m.memberId}. Sign in to the Advocate e-Diary${m.tempPassword ? ' with the temporary password in this email' : ''}.`,
    heading: 'Your membership is confirmed',
    intro: [`Congratulations. You are now a member of the ${ORG}. Your BAR ID is ${m.memberId}.`],
    rows: [
      ...ids(m), ...(m.plan && m.fee ? feeRows(m) : []), ...(m.validity ? [['Membership valid', m.validity]] : []), ...(m.receiptNo ? [['Receipt no.', m.receiptNo, 'mono']] : []),
      ...(m.tempPassword ? [['Temporary password', m.tempPassword, 'mono']] : []),
    ],
    ...(m.tempPassword && {
      stepsTitle: 'How to sign in',
      steps: [
        'Open the Advocate e-Diary Login with the button below and choose the Advocate tab.',
        `Enter your BAR ID (${m.memberId}), enrolment number or mobile number, and the temporary password above.`,
        'You are then asked to choose your own password. Use it from then on: the temporary password stops working.',
      ],
      callout: { title: 'Keep it private.', text: 'Don’t share the temporary password with anyone. The Bar office will never ask you for your password.' },
    }),
    cta: { href: `${config.siteUrl}/login`, label: 'Sign in to the Advocate e-Diary' },
    outro: [
      ...(m.tempPassword ? [] : ['Sign in on the Advocate tab with your BAR ID, enrolment number or mobile number, and your password.']),
      'Your BAR membership form is ready, with your details filled in: after signing in, open My Profile and choose Membership form to print it or save it as a PDF.',
    ],
  });
}

/** paid: the membership fee was already verified when the President rejected the registration (the old order). */
export function rejectedEmail({ paid, ...m }) {
  return build({
    ...m,
    subject: 'Your registration was not approved',
    preheader: `Reason: ${m.reason}`,
    heading: 'Your registration was not approved',
    intro: [`The Bar office has reviewed your registration with the ${ORG} and could not approve it.`],
    rows: [['Reason', m.reason], ...ids(m)],
    outro: [
      ...(paid ? [`You have already paid the membership fee of ${rupees(m.fee)}${m.receiptNo ? ` (receipt ${m.receiptNo})` : ''}. Please contact the Bar office about it.`] : []),
      'If you have questions, or want to correct your details, please contact the Bar office.',
    ],
  });
}
