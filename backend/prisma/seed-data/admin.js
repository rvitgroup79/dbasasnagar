// ADMIN SAMPLE DATA — activity log, e-ticket sales, judges' leave and the
// registration approval queue. All of it will come from the Python API later.
// Fixed dates, written for SAMPLE_DAY (3 December 2026) — the same as the design site.
import { addDays, iso, parse, SAMPLE_DAY, today } from './dates.js';
import { officeBearers } from './association.js';
import { officerById } from './judicialOfficers.js';

const pickOfficer = (id) => {
  const o = officerById(id) || {};
  return { name: o.name, designation: o.designation, room: o.room, location: o.location, photo: o.photo };
};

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
  President: 'Super admin — everything, and approves new members (step 2)',
  Secretary: 'Approves new registrations (step 1), posts judges’ leave and resolutions, views accounts',
  Treasurer: 'Verifies new members’ payments (step 3), manages accounts, uploads income & expenditure Excel sheets, e-tickets',
  'Office staff': 'Day-to-day data entry: notices, holidays, forms',
};

export const adminUsers = [
  { name: officeBearers[0].name, photo: officeBearers[0].photo, role: 'President', login: 'president', last: 'Today, 9:42 am' },
  { name: officeBearers[2].name, role: 'Secretary', login: 'secretary', last: 'Today, 10:15 am' },
  { name: officeBearers[4].name, role: 'Treasurer', login: 'treasurer', last: 'Yesterday' },
  { name: 'Bar office clerk', role: 'Office staff', login: 'office', last: 'Today, 11:02 am' },
];

// ── Registrations: Secretary → President → payment → Treasurer ─
// stage: who they are waiting for. 'president': approved by the Secretary.
// `submitted` and `recommended`: date and time (IST).
export const pendingMembers = [
  { id: 'p1', name: 'Gaurav Bhatia', enrolment: 'PH/2291/2026', mobile: '+91 98••• ••310', submitted: '2026-12-03 10:42', doc: 'enrolment-certificate.pdf', stage: 'secretary' },
  { id: 'p2', name: 'Prabhjot Kaur', enrolment: 'PH/2307/2026', mobile: '+91 97••• ••118', submitted: '2026-12-02 16:48', doc: 'bci-id-card.jpg', stage: 'secretary' },
  { id: 'p3', name: 'Nitin Saini', enrolment: 'PH/1980/2024', mobile: '+91 99••• ••642', submitted: '2026-12-01 12:30', doc: 'enrolment.pdf', stage: 'president', recommendedBy: officeBearers[2].name, recommended: '2026-12-03 10:15' },
];

// ── Judges' leave (posted by the Secretary) ───────────────────
export const judgeLeaves = [
  { id: 'l1', officer: 'sangam-kaushal', from: '2026-12-03', to: '2026-12-04', note: 'Cases adjourned; next dates from the Reader.', by: 'Secretary' },
  { id: 'l2', officer: 'tejpartap-singh-randhawa', from: '2026-12-03', to: '2026-12-03', note: 'Urgent bail matters before the link officer, Sh. Hardip Singh, ASJ (Court Room 4).', by: 'Secretary' },
  { id: 'l3', officer: 'ravneet-singh', from: '2026-12-06', to: '2026-12-08', note: 'Link officer: Ms. Manpreet Kaur – II, Addl. Civil Judge (Sr. Div.), Court Room 6.', by: 'Secretary' },
].map((l) => ({ ...l, ...pickOfficer(l.officer) }));
export const leaveToday = (l) => l.from <= iso(today()) && l.to >= iso(today());

// ── e-Tickets (vakalatnama / welfare tickets sold by the Bar) ─
// SAMPLE ticket types and prices — confirm with the Treasurer.
export const ticketTypes = [
  { id: 'vak', name: 'Vakalatnama ticket', short: 'Vakalatnama', price: 25 },
  { id: 'wel', name: 'Advocates’ welfare stamp', short: 'Welfare stamp', price: 50 },
  { id: 'aff', name: 'Affidavit / identification ticket', short: 'Affidavit', price: 10 },
];
// The 30 days up to SAMPLE_DAY: 4 November to 3 December 2026.
export const ticketSales = Array.from({ length: 30 }, (_, i) => {
  const day = iso(addDays(parse(SAMPLE_DAY), -i));
  const dow = new Date(`${day}T00:00:00`).getDay();
  if (dow === 0) return null; // Sunday — office closed
  const k = (i * 37) % 23;
  return { date: day, vak: 120 + k * 6 - (dow === 6 ? 60 : 0), wel: 40 + (k % 9) * 3 - (dow === 6 ? 20 : 0), aff: 60 + (k % 7) * 5 };
}).filter(Boolean);

// The stock those sales were taken from: the tickets added by the President, and how many of them the Treasurer was given.
export const ticketStock = { vak: { added: 8000, given: 6000 }, wel: { added: 3000, given: 2000 }, aff: { added: 3000, given: 2500 } };

// ── Activity log ─────────────────────────────────────────────
// Date and time (IST), 30 November to 3 December 2026.
export const activityLog = [
  { at: '2026-12-03 11:42', user: officeBearers[0].name, role: 'President', type: 'Members', action: 'President’s approval', detail: 'Harsimran Kaur Adv (PH/2212/2026) — asked to pay ₹4,200 (New member · 1 year)' },
  { at: '2026-12-03 11:05', user: 'Bar office clerk', role: 'Office staff', type: 'e-Tickets', action: 'Recorded sale', detail: '146 vakalatnama tickets, 52 welfare stamps' },
  { at: '2026-12-03 10:31', user: officeBearers[2].name, role: 'Secretary', type: 'Courts', action: 'Posted judge’s leave', detail: 'Sh. Tejpartap Singh Randhawa, ASJ, Court Room 13 — today' },
  { at: '2026-12-03 10:15', user: officeBearers[2].name, role: 'Secretary', type: 'Members', action: 'Secretary’s approval', detail: 'Nitin Saini Adv (PH/1980/2024) — sent to the President' },
  { at: '2026-12-03 09:58', user: officeBearers[2].name, role: 'Secretary', type: 'Notices', action: 'Posted resolution', detail: 'Resolution DBA/RES/2026/014 — abstain from work on 4 December' },
  { at: '2026-12-03 09:42', user: officeBearers[0].name, role: 'President', type: 'Sign-in', action: 'Signed in', detail: 'OTP verified · Chrome on Android' },
  { at: '2026-12-02 17:20', user: officeBearers[4].name, role: 'Treasurer', type: 'Accounts', action: 'Uploaded Excel', detail: 'expenditure-nov-2026.xlsx — 38 entries imported' },
  { at: '2026-12-02 17:12', user: officeBearers[4].name, role: 'Treasurer', type: 'Accounts', action: 'Uploaded Excel', detail: 'income-nov-2026.xlsx — 214 entries imported' },
  { at: '2026-12-02 15:03', user: officeBearers[2].name, role: 'Secretary', type: 'Notices', action: 'Sent WhatsApp', detail: 'Notice DBA/SAS/2026/048 (AGM) to 648 members' },
  { at: '2026-12-02 12:47', user: 'Bar office clerk', role: 'Office staff', type: 'Holidays', action: 'Edited holiday', detail: 'Guru Tegh Bahadur Martyrdom Day — date confirmed' },
  { at: '2026-12-01 16:30', user: officeBearers[0].name, role: 'President', type: 'Admin users', action: 'Changed role', detail: 'Bar office clerk → Office staff' },
  { at: '2026-12-01 11:18', user: officeBearers[4].name, role: 'Treasurer', type: 'Subscriptions', action: 'Marked paid (cash)', detail: 'Rajinder Singh Adv — ₹1,200 yearly, receipt R-2026-1184' },
  { at: '2026-11-30 14:02', user: 'Bar office clerk', role: 'Office staff', type: 'Forms', action: 'Uploaded PDF', detail: 'DBA membership application (v3)' },
  { at: '2026-11-30 10:40', user: officeBearers[2].name, role: 'Secretary', type: 'Members', action: 'Rejected', detail: 'Duplicate registration — PH/2118/2025' },
];
