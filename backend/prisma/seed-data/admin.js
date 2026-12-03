// ADMIN SAMPLE DATA — activity log, e-ticket sales, judges' leave and the
// registration approval queue. All of it will come from the Python API later.
import { addDays, addMonths, dayMonth, iso, minutesAgo, monYear, today } from './dates.js';
import { officeBearers } from './association.js';
import { officerById } from './judicialOfficers.js';

const pickOfficer = (id) => {
  const o = officerById(id) || {};
  return { name: o.name, designation: o.designation, room: o.room, location: o.location, photo: o.photo };
};

const d = (n) => iso(addDays(today(), n));

// ── Membership type ───────────────────────────────────────────
// A member is "Provisional" for the first two years from the date they
// joined the Association, then "Regular". Shown only to signed-in users
// and the admin panel — never on public pages.
export const PROVISIONAL_YEARS = 2;
export function membershipType(since) {
  if (!since) return { type: 'Provisional', regularFrom: null };
  const s = new Date(`${since}T00:00:00`);
  const regularFrom = new Date(s);
  regularFrom.setFullYear(s.getFullYear() + PROVISIONAL_YEARS);
  return { type: today() >= regularFrom ? 'Regular' : 'Provisional', regularFrom: iso(regularFrom) };
}

// ── Admin roles (client brief) ────────────────────────────────
export const ADMIN_ROLES = {
  President: 'Super admin — everything, and the final approval of new members',
  Secretary: 'Recommends new members, posts judges’ leave and resolutions, views accounts',
  Treasurer: 'Views and manages accounts, uploads income & expenditure Excel sheets, e-tickets',
  'Office staff': 'Day-to-day data entry: notices, holidays, forms',
};

export const adminUsers = [
  { name: officeBearers[0].name, photo: officeBearers[0].photo, role: 'President', login: 'president', last: 'Today, 9:42 am' },
  { name: officeBearers[2].name, role: 'Secretary', login: 'secretary', last: 'Today, 10:15 am' },
  { name: officeBearers[4].name, role: 'Treasurer', login: 'treasurer', last: 'Yesterday' },
  { name: 'Bar office clerk', role: 'Office staff', login: 'office', last: 'Today, 11:02 am' },
];

// ── Registrations: Secretary recommends → President approves ─
export const pendingMembers = [
  { id: 'p1', name: 'Gaurav Bhatia', enrolment: 'P/2291/2026', since: d(-2), mobile: '+91 98••• ••310', submitted: 'Today, 10:42 am', doc: 'enrolment-certificate.pdf', stage: 'secretary' },
  { id: 'p2', name: 'Prabhjot Kaur', enrolment: 'P/2307/2026', since: d(-5), mobile: '+91 97••• ••118', submitted: 'Yesterday', doc: 'bci-id-card.jpg', stage: 'secretary' },
  { id: 'p3', name: 'Nitin Saini', enrolment: 'P/1980/2024', since: '2025-06-01', mobile: '+91 99••• ••642', submitted: '2 days ago', doc: 'enrolment.pdf', stage: 'president', recommendedBy: officeBearers[2].name },
];

// ── Judges' leave (posted by the Secretary) ───────────────────
export const judgeLeaves = [
  { id: 'l1', officer: 'sangam-kaushal', from: d(0), to: d(1), note: 'Cases adjourned; next dates from the Reader.', by: 'Secretary' },
  { id: 'l2', officer: 'tejpartap-singh-randhawa', from: d(0), to: d(0), note: 'Urgent bail matters before the link officer, Sh. Hardip Singh, ASJ (Court Room 4).', by: 'Secretary' },
  { id: 'l3', officer: 'ravneet-singh', from: d(3), to: d(5), note: 'Link officer: Ms. Manpreet Kaur – II, Addl. Civil Judge (Sr. Div.), Court Room 6.', by: 'Secretary' },
].map((l) => ({ ...l, ...pickOfficer(l.officer) }));
export const leaveToday = (l) => l.from <= iso(today()) && l.to >= iso(today());

// ── e-Tickets (vakalatnama / welfare tickets sold by the Bar) ─
// SAMPLE ticket types and prices — confirm with the Treasurer.
export const ticketTypes = [
  { id: 'vak', name: 'Vakalatnama ticket', short: 'Vakalatnama', price: 25 },
  { id: 'wel', name: 'Advocates’ welfare stamp', short: 'Welfare stamp', price: 50 },
  { id: 'aff', name: 'Affidavit / identification ticket', short: 'Affidavit', price: 10 },
];
export const ticketSales = Array.from({ length: 30 }, (_, i) => {
  const day = d(-i);
  const dow = new Date(`${day}T00:00:00`).getDay();
  if (dow === 0) return null; // Sunday — office closed
  const k = (i * 37) % 23;
  return { date: day, vak: 120 + k * 6 - (dow === 6 ? 60 : 0), wel: 40 + (k % 9) * 3 - (dow === 6 ? 20 : 0), aff: 60 + (k % 7) * 5 };
}).filter(Boolean);

// ── Activity log ─────────────────────────────────────────────
// Today's entries count back from the time the seed is run, so none is later
// than now; earlier days keep fixed times.
const at = (n, time) => `${d(n)} ${time}`;
const lastMonth = monYear(addMonths(d(0), -1)); // the Excel sheets uploaded yesterday are last month's
export const activityLog = [
  { at: minutesAgo(8), user: officeBearers[0].name, role: 'President', type: 'Members', action: 'Final approval', detail: 'Approved Adv. Harsimran Kaur (P/2212/2026) — membership Provisional' },
  { at: minutesAgo(45), user: 'Bar office clerk', role: 'Office staff', type: 'e-Tickets', action: 'Recorded sale', detail: '146 vakalatnama tickets, 52 welfare stamps' },
  { at: minutesAgo(79), user: officeBearers[2].name, role: 'Secretary', type: 'Courts', action: 'Posted judge’s leave', detail: 'Sh. Tejpartap Singh Randhawa, ASJ, Court Room 13 — today' },
  { at: minutesAgo(95), user: officeBearers[2].name, role: 'Secretary', type: 'Members', action: 'Recommended', detail: 'Adv. Nitin Saini (P/1980/2024) sent for President’s approval' },
  { at: minutesAgo(112), user: officeBearers[2].name, role: 'Secretary', type: 'Notices', action: 'Posted resolution', detail: `Resolution DBA/RES/2026/014 — abstain from work on ${dayMonth(d(1))}` },
  { at: minutesAgo(128), user: officeBearers[0].name, role: 'President', type: 'Sign-in', action: 'Signed in', detail: 'OTP verified · Chrome on Android' },
  { at: at(-1, '17:20'), user: officeBearers[4].name, role: 'Treasurer', type: 'Accounts', action: 'Uploaded Excel', detail: `expenditure-${lastMonth}.xlsx — 38 entries imported` },
  { at: at(-1, '17:12'), user: officeBearers[4].name, role: 'Treasurer', type: 'Accounts', action: 'Uploaded Excel', detail: `income-${lastMonth}.xlsx — 214 entries imported` },
  { at: at(-1, '15:03'), user: officeBearers[2].name, role: 'Secretary', type: 'Notices', action: 'Sent WhatsApp', detail: 'Notice DBA/SAS/2026/048 (AGM) to 648 members' },
  { at: at(-1, '12:47'), user: 'Bar office clerk', role: 'Office staff', type: 'Holidays', action: 'Edited holiday', detail: 'Guru Tegh Bahadur Martyrdom Day — date confirmed' },
  { at: at(-2, '16:30'), user: officeBearers[0].name, role: 'President', type: 'Admin users', action: 'Changed role', detail: 'Bar office clerk → Office staff' },
  { at: at(-2, '11:18'), user: officeBearers[4].name, role: 'Treasurer', type: 'Subscriptions', action: 'Marked paid (cash)', detail: 'Adv. Rajinder Singh — ₹1,200 yearly, receipt R-2026-1184' },
  { at: at(-3, '14:02'), user: 'Bar office clerk', role: 'Office staff', type: 'Forms', action: 'Uploaded PDF', detail: 'DBA membership application (v3)' },
  { at: at(-3, '10:40'), user: officeBearers[2].name, role: 'Secretary', type: 'Members', action: 'Rejected', detail: 'Duplicate registration — P/2118/2025' },
];
