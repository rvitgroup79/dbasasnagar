// Emails to a member who renews an expired membership on the Online Payment page (services/renewal.js):
//   renewalReceivedEmail   payment details received, waiting for the Treasurer
//   renewalConfirmedEmail  Treasurer confirmed: renewed, with the new expiry date
//   renewalRejectedEmail   Treasurer rejected the payment: the reason, and how to send it again
// Each takes { name, memberId, enrolmentNo, office, url, plan, amount, period, … } and returns { subject, text, html }.
import { ORG } from './emailTemplates.js';
import { build, ids, rupees } from './registrationEmails.js';

const WHY = `You are receiving this email because a membership renewal payment was sent for you on the website of the ${ORG}.`;
const paymentRows = (m) => [
  ['Membership plan', m.plan], ['Amount', rupees(m.amount)], ['Paid by', m.method], ['UTR / reference no.', m.reference, 'mono'],
];

export function renewalReceivedEmail(m) {
  return build({
    ...m, why: WHY,
    subject: 'Renewal payment submitted — waiting for the Treasurer to verify it',
    preheader: `We have your payment details for ${rupees(m.amount)}. The Treasurer will verify the payment.`,
    heading: 'We have received your renewal payment details',
    intro: ['Thank you. The Treasurer will now check your payment. Your membership is renewed once it is confirmed, and we will email you the result.'],
    rows: [...ids(m), ...paymentRows(m), ['Status', 'Payment submitted, pending verification']],
    outro: ['If you did not send this payment, please tell the Bar office.'],
  });
}

/** `expired`: the months paid for are already over (months that were due, confirmed only in the next month). */
export function renewalConfirmedEmail(m) {
  return build({
    ...m, why: WHY,
    subject: m.expired ? `Your subscription is paid until ${m.validUntil}` : `Your membership is renewed until ${m.validUntil}`,
    preheader: `The Treasurer has confirmed your payment of ${rupees(m.amount)}. Receipt no. ${m.receiptNo}.`,
    heading: m.expired ? 'Your payment is confirmed' : 'Your membership is renewed',
    intro: m.expired
      ? [`The Treasurer has confirmed your payment for ${m.period}. Thank you.`, 'These months are now over, so please also pay for the months after that to keep your membership active.']
      : ['The Treasurer has confirmed your payment, and your membership is renewed. Thank you.'],
    rows: [...ids(m), ['Membership plan', m.plan], ['Period', m.period], ['Valid until', m.validUntil], ['Amount paid', rupees(m.amount)], ['Receipt no.', m.receiptNo, 'mono']],
    outro: ['You can download the receipt in your Advocate e-Diary, under Pay Subscription.'],
  });
}

export function renewalRejectedEmail(m) {
  return build({
    ...m, why: WHY,
    subject: 'Your renewal payment could not be verified',
    preheader: `Reason: ${m.reason}`,
    heading: 'Your renewal payment could not be verified',
    intro: ['The Treasurer checked your payment and could not confirm it, so your membership is not renewed yet.'],
    rows: [['Reason', m.reason], ...ids(m), ...paymentRows(m)],
    steps: [
      'If you have already paid, open the Online Payment page and send a clear receipt that shows the UTR number, amount and date.',
      'If the payment did not go through, pay again on the same page and send the new receipt.',
    ],
    cta: { href: m.url, label: 'Open the Online Payment page' },
    outro: ['If you think this is a mistake, please contact the Bar office.'],
  });
}
