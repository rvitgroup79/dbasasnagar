// The links the Legal Resources page (/resources) starts with — the list the website had in
// frontend/src/config/site.js and pages/public/Resources.jsx before it moved to the database.
// `npm run db:seed:legal-links` copies them into the LegalLink table the first time, and from then
// on the table decides: links are added, edited, hidden, reordered and removed in Admin → Legal Links
// (see services/legalLinks.js).

/** The page's sections, in page order: [key, name in the admin panel]. Keys = LegalLinkSection in schema.prisma. */
export const LINK_SECTIONS = [
  ['search', 'Judgments & statutes'],
  ['courts', 'Court portals & case status'],
  ['fees', 'Pay court fee online'],
  ['quick', 'All important links'],
];
export const SECTION_KEYS = LINK_SECTIONS.map(([k]) => k);
/** Sections shown as cards (with a note and an icon); `quick` is plain lists under group headings. */
export const CARD_SECTIONS = ['search', 'courts', 'fees'];

/** Icons a card can have — the frontend draws these (pages/public/Resources.jsx, LINK_ICON). */
export const LINK_ICONS = ['Landmark', 'Gavel', 'Scale', 'BookMarked', 'Search', 'IndianRupee', 'Globe', 'FileText', 'Building2', 'Users', 'ShieldCheck', 'Newspaper'];

const card = (section, label, url, note, icon) => ({ section, label, url, note, icon });
const group = (title, items) => items.map(([label, url]) => ({ section: 'quick', group: title, label, url }));

export const DEFAULT_LEGAL_LINKS = [
  // Judgments & statutes. A link to indiankanoon.org is drawn with the Indian Kanoon search box.
  card('search', 'Indian Kanoon', 'https://indiankanoon.org/', 'Free search across Supreme Court, High Court and tribunal judgments, and central Acts.', 'Search'),
  card('search', 'Supreme Court of India', 'https://www.sci.gov.in/', 'Judgments, daily orders, cause lists and case status from the Supreme Court.', 'Scale'),
  card('search', 'India Code', 'https://www.indiacode.nic.in/', 'Official, up-to-date text of central and state Acts, rules and notifications.', 'BookMarked'),

  // Court portals & case status
  card('courts', 'Punjab & Haryana High Court', 'https://highcourtchd.gov.in/', 'Cause lists, case status and orders', 'Landmark'),
  card('courts', 'District Court, SAS Nagar', 'https://sasnagar.dcourts.gov.in/', 'eCourts district portal for Mohali', 'Gavel'),
  card('courts', 'eCourts Services', 'https://services.ecourts.gov.in/', 'Case status, cause list and orders for district courts', 'Search'),
  card('courts', 'National Judicial Data Grid', 'https://njdg.ecourts.gov.in/', 'Pendency and disposal statistics', 'BookMarked'),
  card('courts', 'District Bar Association, Chandigarh', 'https://dbachd.com/', 'Neighbouring bar association', 'Scale'),

  // Pay court fee online
  card('fees', 'e-Court Fee (SHCIL)', 'https://www.shcilestamp.com/', 'Pay court fee online — Punjab', 'IndianRupee'),
  card('fees', 'eCourts ePay', 'https://pay.ecourts.gov.in/', 'Court fee, fines and deposits', 'IndianRupee'),

  // All important links
  ...group('Judicial institutions', [
    ['Supreme Court of India', 'https://www.sci.gov.in/'],
    ['Punjab & Haryana High Court', 'https://highcourtchd.gov.in/'],
    ['District Court, SAS Nagar', 'https://sasnagar.dcourts.gov.in/'],
    ['eCourts Services', 'https://services.ecourts.gov.in/'],
    ['e-Jagriti — Consumer Commissions', 'https://e-jagriti.gov.in/'],
    ['National Judicial Data Grid', 'https://njdg.ecourts.gov.in/'],
    ['Chandigarh Judicial Academy', 'https://cja.gov.in/'],
  ]),
  ...group('Legal services', [
    ['National Legal Services Authority', 'https://nalsa.gov.in/'],
    ['Punjab State Legal Services Authority', 'https://pulsa.punjab.gov.in/'],
    ['Haryana State Legal Services Authority', 'https://haryana.nalsa.gov.in/'],
  ]),
  ...group('Bar councils & associations', [
    ['Bar Council of India', 'https://www.barcouncilofindia.org/'],
    ['Bar Council of Punjab & Haryana', 'https://bcph.co.in/'],
    ['District Bar Association, Chandigarh', 'https://dbachd.com/'],
  ]),
  ...group('Research & payments', [
    ['Indian Kanoon', 'https://indiankanoon.org/'],
    ['India Code (bare acts)', 'https://www.indiacode.nic.in/'],
    ['e-Court Fee (SHCIL)', 'https://www.shcilestamp.com/'],
    ['eCourts ePay', 'https://pay.ecourts.gov.in/'],
  ]),
];
