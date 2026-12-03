// ─────────────────────────────────────────────────────────────
// Site-wide settings: names, taglines, links and keys. The Bar office's
// contact details (address, phone, WhatsApp, email, hours) are edited by
// the President in Admin → Site Settings; the values below are only the
// built-in defaults for fields never saved there (see lib/office.jsx).
// ─────────────────────────────────────────────────────────────

export const site = {
  product: 'Advocate e-Diary',
  association: 'District Bar Association',
  district: 'SAS Nagar (Mohali)',
  shortName: 'DBA SAS Nagar',
  domain: 'dbasasnagar.com',
  // Taglines written by the Association.
  tagline: 'Integrity · Advocacy · Justice',
  slogan: 'A stronger bar. A stronger justice system.',
  footerLine: 'A connected, informed and professionally supported legal fraternity.',
  established: 'Judicial Courts Complex, Sector 76 — functioning since January 2016',

  // Contact defaults (PLACEHOLDERS) — the live values come from Site Settings.
  address: {
    line1: 'Bar Room, Judicial Courts Complex',
    line2: 'Sector 76, Sahibzada Ajit Singh Nagar',
    city: 'Mohali, Punjab 160071',
  },
  phone: '+91 172 000 0000',
  whatsapp: '+91 90000 00000',
  email: 'dba.sasnagar@gmail.com',

  // UPI for the subscription QR code — SAMPLE, replace with the Association's bank UPI ID.
  upi: { id: 'dbasasnagar@sbi', name: 'District Bar Association SAS Nagar' },

  // Footer credit — put the RV Technologies website address in href.
  designer: { name: 'RV Technologies', href: 'https://rvtechnologies.com/' },
  // Office hours default — the live value comes from Site Settings.
  officeHours: [
    { days: 'Monday – Friday', time: '9:00 am – 5:00 pm' },
    { days: 'Saturday', time: '9:00 am – 1:00 pm' },
    { days: 'Sunday & court holidays', time: 'Closed' },
  ],

  // Google Maps — the embed URL needs no API key.
  mapEmbed:
    'https://www.google.com/maps?q=Judicial+Courts+Complex,+Sector+76,+Sahibzada+Ajit+Singh+Nagar,+Punjab&z=16&output=embed',
  mapDirections:
    'https://www.google.com/maps/dir/?api=1&destination=Judicial+Courts+Complex+Sector+76+Mohali+Punjab',

  // Google reCAPTCHA v2 (checkbox). The fallback is Google's public TEST key,
  // which always passes — set VITE_RECAPTCHA_SITE_KEY in .env for production.
  recaptchaSiteKey:
    import.meta.env.VITE_RECAPTCHA_SITE_KEY || '6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI',
};

// External links used across the site (homepage, resources, footer).
export const links = {
  highCourt: { label: 'Punjab & Haryana High Court', href: 'https://highcourtchd.gov.in/', note: 'Cause lists, case status and orders' },
  districtCourt: { label: 'District Court, SAS Nagar', href: 'https://sasnagar.dcourts.gov.in/', note: 'eCourts district portal for Mohali' },
  dbaChd: { label: 'District Bar Association, Chandigarh', href: 'https://dbachd.com/', note: 'Neighbouring bar association' },
  ecourts: { label: 'eCourts Services', href: 'https://services.ecourts.gov.in/', note: 'Case status, cause list and orders for district courts' },
  njdg: { label: 'National Judicial Data Grid', href: 'https://njdg.ecourts.gov.in/', note: 'Pendency and disposal statistics' },
  courtFee: { label: 'e-Court Fee (SHCIL)', href: 'https://www.shcilestamp.com/', note: 'Pay court fee online — Punjab' },
  ePay: { label: 'eCourts ePay', href: 'https://pay.ecourts.gov.in/', note: 'Court fee, fines and deposits' },
  eJagriti: { label: 'e-Jagriti (Consumer Commissions)', href: 'https://e-jagriti.gov.in/', note: 'Consumer cases — filing, case status and cause list, like eCourts' },
  indianKanoon: { label: 'Indian Kanoon', href: 'https://indiankanoon.org/', note: 'Free search of judgments and statutes' },
  supremeCourt: { label: 'Supreme Court of India', href: 'https://www.sci.gov.in/', note: 'Judgments, cause lists and case status' },
  indiaCode: { label: 'India Code', href: 'https://www.indiacode.nic.in/', note: 'Official repository of central & state Acts' },
  barCouncil: { label: 'Bar Council of Punjab & Haryana', href: 'https://bcph.co.in/', note: 'Enrolment, ID cards and council notices' },
};

// Grouped quick links (homepage footer band and Legal Resources page).
export const linkGroups = [
  {
    title: 'Judicial institutions',
    items: [
      ['Supreme Court of India', 'https://www.sci.gov.in/'],
      ['Punjab & Haryana High Court', 'https://highcourtchd.gov.in/'],
      ['District Court, SAS Nagar', 'https://sasnagar.dcourts.gov.in/'],
      ['eCourts Services', 'https://services.ecourts.gov.in/'],
      ['e-Jagriti — Consumer Commissions', 'https://e-jagriti.gov.in/'],
      ['National Judicial Data Grid', 'https://njdg.ecourts.gov.in/'],
      ['Chandigarh Judicial Academy', 'https://cja.gov.in/'],
    ],
  },
  {
    title: 'Legal services',
    items: [
      ['National Legal Services Authority', 'https://nalsa.gov.in/'],
      ['Punjab State Legal Services Authority', 'https://pulsa.punjab.gov.in/'],
      ['Haryana State Legal Services Authority', 'https://haryana.nalsa.gov.in/'],
    ],
  },
  {
    title: 'Bar councils & associations',
    items: [
      ['Bar Council of India', 'https://www.barcouncilofindia.org/'],
      ['Bar Council of Punjab & Haryana', 'https://bcph.co.in/'],
      ['District Bar Association, Chandigarh', 'https://dbachd.com/'],
    ],
  },
  {
    title: 'Research & payments',
    items: [
      ['Indian Kanoon', 'https://indiankanoon.org/'],
      ['India Code (bare acts)', 'https://www.indiacode.nic.in/'],
      ['e-Court Fee (SHCIL)', 'https://www.shcilestamp.com/'],
      ['eCourts ePay', 'https://pay.ecourts.gov.in/'],
    ],
  },
];
