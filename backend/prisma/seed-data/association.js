// ASSOCIATION CONTENT — editable later from Admin → Website content.
// SAMPLE: except the President, Vice President and Secretary, every name below is a
// placeholder for the demo and must be replaced with the Association's records.
import { addMonths, dayMonth, monthOnly } from './dates.js';

// ── Demo calendar ─────────────────────────────────────────────
// SAMPLE dates are fixed: the same dates as the design site (dbasasnagar.vercel.app),
// written for 3 December 2026 (SAMPLE_DAY in dates.js). They don't move with the day the
// seed is run.
export const AGM_DATE = '2026-12-19'; // Annual General Meeting

// National Lok Adalats of 2026 — NALSA: second Saturday of March, May, September and December.
export const lokAdalat = [
  { no: '1st', date: '2026-03-14' },
  { no: '2nd', date: '2026-05-09' },
  { no: '3rd', date: '2026-09-12' },
  { no: '4th', date: '2026-12-12' },
];
export const nextLokAdalat = { word: 'fourth', year: 2026, date: '2026-12-12' };
export const lastLokAdalat = { word: 'third', year: 2026, date: '2026-09-12' };
const capital = (s) => s[0].toUpperCase() + s.slice(1);

// Past events
const PAST = {
  medicalCamp: '2026-11-21',
  constitutionDay: '2026-11-26',
  independenceDay: '2026-08-15',
  treePlantation: '2026-07-18', // monsoon plantation drive
  lohri: '2026-01-13',
};

export const about = {
  // Written by the Association.
  headline: 'A professional home for advocates',
  summary:
    'The District Bar Association, SAS Nagar, Mohali supports the professional community, promotes collegiality and provides a common platform for the legal fraternity.',
  pillars: [
    { title: 'Professional Excellence', text: 'Encouraging learning, ethical practice and continuing professional development across the bar.' },
    { title: 'Community & Welfare', text: 'Supporting members through association initiatives, shared information and a connected legal community.' },
    { title: 'Access to Justice', text: 'Making essential court resources, association announcements and member services easier to find.' },
  ],
  intro:
    'The District Bar Association, SAS Nagar is the body of advocates practising before the district courts at Sahibzada Ajit Singh Nagar (Mohali). The Association looks after the welfare of its members, keeps the Bar Room, library and chambers running, and represents the Bar before the District Judiciary and the administration.',
  more: [
    'Since January 2016 the courts of the district have functioned from the new Judicial Courts Complex in Sector 76, which houses the Sessions courts, civil and criminal courts, the Family Court, the Lok Adalat and the Mediation Centre. The Bar Room, library and lawyers’ chambers are within the complex.',
    'The Association is run by office bearers and an executive committee elected by the members. It holds a general body meeting every year, organises legal awareness programmes with the District Legal Services Authority, and runs welfare schemes for members and their families.',
  ],
  objectives: [
    'Uphold the dignity and independence of the Bar',
    'Welfare of members — medical help, welfare fund and insurance',
    'Maintain the Bar Room, library and members’ facilities',
    'Continuing legal education through lectures and seminars',
    'Coordinate with the District Judiciary on court functioning',
    'Legal awareness and free legal aid with DLSA',
  ],
  stats: [
    { value: '650+', label: 'Members' },
    { value: '20+', label: 'Courts in the complex' },
    { value: '2016', label: 'Moved to Sector 76' },
    { value: '1', label: 'Library & reading room' },
  ],
  timeline: [
    { year: '2006', text: 'Sahibzada Ajit Singh Nagar becomes a separate district of Punjab; district courts begin functioning in Mohali.' },
    { year: '2015', text: 'New Judicial Courts Complex in Sector 76 inaugurated on 23 December.' },
    { year: '2016', text: 'Courts shift to the Sector 76 complex in January; the Bar Room and chambers move with them.' },
    { year: '2026', text: 'Advocate e-Diary launched — online case diary, e-Directory and WhatsApp notices for members.' },
  ],
};

export const presidentMessage = {
  name: 'Ranjodh Singh Sarao Adv',
  photo: '/images/president.webp',
  role: 'President, District Bar Association, SAS Nagar',
  term: '2026–27',
  short:
    'Our Bar has grown with the district. With Advocate e-Diary, every member can keep a case diary on their phone, find a colleague in the directory, and receive the Association’s notices on WhatsApp the moment they are issued.',
  body: [
    'Dear members,',
    'It is a privilege to serve this Association. Our Bar has grown with the district, and so have the expectations of our members — in the courts, in the Bar Room and in the way the Association keeps in touch with you.',
    'This website is a step in that direction. Notices, the holiday calendar, important forms and the members’ directory are now available to everyone. Members can maintain their own case diary, pay their subscription online and receive our announcements on WhatsApp.',
    'I request every member to register, keep their directory details up to date and share their suggestions with the office bearers. The Association is only as strong as the participation of its members.',
  ],
};

// Office bearers 2026–27. SAMPLE names except the President, Vice President and Secretary.
// Photos: cut from one sheet with their names, supplied on 11 December 2026 (frontend/image-sources/office-bearers.png).
// They look like cleaned-up copies of the SAMPLE faces used before: check with the Bar office that each one is the
// advocate's own photo before this data is used on a live site.
export const officeBearers = [
  { role: 'President', name: 'Ranjodh Singh Sarao Adv', photo: '/images/president.webp', phone: '+91 98••• ••101', since: 2026 },
  { role: 'Vice President', name: 'Punia Adv', photo: '/images/office-bearers/punia.webp', phone: '+91 98••• ••214', since: 2026 },
  { role: 'Secretary', name: 'Harpreet Singh Adv', photo: '/images/office-bearers/harpreet-singh.webp', phone: '+91 98••• ••336', since: 2026 },
  { role: 'Joint Secretary', name: 'Rohit Kumar Sharma Adv', photo: '/images/office-bearers/rohit-kumar-sharma.webp', phone: '+91 98••• ••472', since: 2026 },
  { role: 'Finance Secretary', name: 'Navneet Singh Gill Adv', photo: '/images/office-bearers/navneet-singh-gill.webp', phone: '+91 98••• ••589', since: 2026 },
  { role: 'Library Secretary', name: 'Simran Kaur Brar Adv', photo: '/images/office-bearers/simran-kaur-brar.webp', phone: '+91 98••• ••640', since: 2026 },
];

// Executive members. SAMPLE names. Photos: cut from one sheet with their names, supplied on 11 December 2026
// (frontend/image-sources/executive-committee.jpg): check with the Bar office that each one is the advocate's own photo
// before this data is used on a live site. A member without a photo shows "No photo" until one is uploaded in Admin → Content.
export const executiveCommittee = [
  { name: 'Harjit Singh Mann Adv', photo: '/images/executive-committee/harjit-singh-mann.webp' },
  { name: 'Priya Bansal Adv', photo: '/images/executive-committee/priya-bansal.webp' },
  { name: 'Kuldeep Singh Virk Adv', photo: '/images/executive-committee/kuldeep-singh-virk.webp' },
  { name: 'Sanjeev Garg Adv', photo: '/images/executive-committee/sanjeev-garg.webp' },
  { name: 'Jasleen Kaur Sekhon Adv', photo: '/images/executive-committee/jasleen-kaur-sekhon.webp' },
  { name: 'Vivek Chopra Adv', photo: '/images/executive-committee/vivek-chopra.webp' },
  { name: 'Paramjit Singh Bajwa Adv', photo: '/images/executive-committee/paramjit-singh-bajwa.webp' },
  { name: 'Anjali Mittal Adv', photo: '/images/executive-committee/anjali-mittal.webp' },
  { name: 'Lakhwinder Singh Cheema Adv', photo: '/images/executive-committee/lakhwinder-singh-cheema.webp' },
  { name: 'Nitin Saini Adv', photo: '/images/executive-committee/nitin-saini.webp' },
].map((m) => ({ role: 'Executive Member', ...m }));

// Past presidents & secretaries. SAMPLE list for the design; the photos are SAMPLE stock photos from Pexels
// (see photoCredits), not of these advocates.
export const pastOfficeBearers = [
  { term: '2025–26', president: 'Baljinder Singh Sohal Adv', presidentPhoto: '/images/past-office-bearers/baljinder-singh-sohal.webp', secretary: 'Mohit Kaushal Adv', secretaryPhoto: '/images/past-office-bearers/mohit-kaushal.webp' },
  { term: '2024–25', president: 'Ashok Kumar Saini Adv', presidentPhoto: '/images/past-office-bearers/ashok-kumar-saini.webp', secretary: 'Gagandeep Singh Walia Adv', secretaryPhoto: '/images/past-office-bearers/gagandeep-singh-walia.webp' },
  { term: '2023–24', president: 'Charanjit Singh Aulakh Adv', presidentPhoto: '/images/past-office-bearers/charanjit-singh-aulakh.webp', secretary: 'Shalini Kapoor Adv', secretaryPhoto: '/images/past-office-bearers/shalini-kapoor.webp' },
  { term: '2022–23', president: 'Rakesh Bhardwaj Adv', presidentPhoto: '/images/past-office-bearers/rakesh-bhardwaj.webp', secretary: 'Hardeep Singh Kahlon Adv', secretaryPhoto: '/images/past-office-bearers/hardeep-singh-kahlon.webp' },
  { term: '2021–22', president: 'Inderjit Singh Randhawa Adv', presidentPhoto: '/images/past-office-bearers/inderjit-singh-randhawa.webp', secretary: 'Pankaj Arora Adv', secretaryPhoto: '/images/past-office-bearers/pankaj-arora.webp' },
  { term: '2020–21', president: 'Sukhdev Singh Grewal Adv', presidentPhoto: '/images/past-office-bearers/sukhdev-singh-grewal.webp', secretary: 'Ritu Sood Adv', secretaryPhoto: '/images/past-office-bearers/ritu-sood.webp' },
  { term: '2019–20', president: 'Arun Malhotra Adv', presidentPhoto: '/images/past-office-bearers/arun-malhotra.webp', secretary: 'Davinder Singh Bhullar Adv', secretaryPhoto: '/images/past-office-bearers/davinder-singh-bhullar.webp' },
  { term: '2018–19', president: 'Amrik Singh Sidhu Adv', presidentPhoto: '/images/past-office-bearers/amrik-singh-sidhu.webp', secretary: 'Vinay Goyal Adv', secretaryPhoto: '/images/past-office-bearers/vinay-goyal.webp' },
  { term: '2017–18', president: 'Sachin Jindal Adv', presidentPhoto: '/images/past-office-bearers/sachin-jindal.webp', secretary: 'Taranjit Singh Sandhu Adv', secretaryPhoto: '/images/past-office-bearers/taranjit-singh-sandhu.webp' },
  { term: '2016–17', president: 'Jagdeep Singh Dhillon Adv', presidentPhoto: '/images/past-office-bearers/jagdeep-singh-dhillon.webp', secretary: 'Naveen Gupta Adv', secretaryPhoto: '/images/past-office-bearers/naveen-gupta.webp' },
];

// Scrolling "Latest" strip on the homepage.
export const ticker = [
  `Annual General Meeting on ${dayMonth(AGM_DATE)} at 2:00 pm in the Bar Room`,
  `National Lok Adalat on Saturday, ${dayMonth(nextLokAdalat.date)} — refer settlement cases to the DLSA`,
  'Members are requested to clear subscription dues before the AGM',
  'Filing counter in Block B now open 9:30 am to 4:00 pm',
  'Register on Advocate e-Diary to receive notices on WhatsApp',
];

// News & events. Photos come from the gallery albums below.
export const events = [
  {
    id: 'agm-2026', date: AGM_DATE, title: 'Annual General Meeting', place: 'Bar Room, 2:00 pm', kind: 'Meeting', upcoming: true,
    cover: '/images/courts-complex-front-900.webp',
    summary: 'Presentation of the annual report and audited accounts, followed by discussion on members’ welfare.',
    body: ['The Annual General Meeting of the District Bar Association, SAS Nagar will be held in the Bar Room at 2:00 pm.', 'Agenda: confirmation of last year’s minutes, annual report by the Secretary, audited accounts by the Finance Secretary, and any other matter with the permission of the chair.', `Only members who have cleared their subscription up to ${monthOnly(addMonths(AGM_DATE, -1))} are eligible to vote.`],
  },
  {
    id: 'lok-adalat-dec-2026', date: nextLokAdalat.date, title: 'National Lok Adalat', place: 'Judicial Courts Complex', kind: 'Court', upcoming: true,
    cover: '/images/gallery/lok-adalat.webp',
    summary: `${capital(nextLokAdalat.word)} National Lok Adalat of ${nextLokAdalat.year}. Members may refer pending and pre-litigation matters for settlement.`,
    body: [`The ${nextLokAdalat.word} National Lok Adalat of ${nextLokAdalat.year} will be held across the country on the second Saturday of ${monthOnly(nextLokAdalat.date)}.`, 'Members with matters suitable for settlement — cheque bounce, motor accident claims, matrimonial, bank recovery and compoundable criminal cases — may approach the District Legal Services Authority, SAS Nagar.'],
  },
  {
    id: 'lecture-new-criminal-laws', date: '2026-12-05', title: 'Lecture: New criminal laws — one year on', place: 'Library hall, 3:30 pm', kind: 'Lecture', upcoming: true,
    cover: '/images/gallery/law-day.webp',
    summary: 'A talk on practice under the BNS, BNSS and BSA, with questions from members.',
    body: ['The Library Committee invites members to a lecture on practice under the Bharatiya Nyaya Sanhita, Bharatiya Nagarik Suraksha Sanhita and Bharatiya Sakshya Adhiniyam.', 'Tea will be served in the library hall after the session.'],
  },
  {
    id: 'medical-camp-2026', date: PAST.medicalCamp, title: 'Free medical camp for members & staff', place: 'Near library', kind: 'Welfare',
    cover: '/images/gallery/blood-donation.webp',
    summary: 'Blood sugar, BP and eye check-up for members, clerks and court staff. Over 180 people attended.',
    body: ['A free medical camp was organised by the Association near the library. Blood sugar, blood pressure and eye check-ups were done for members, their clerks and court staff.', 'The Association thanks the doctors and volunteers who gave their time.'],
  },
  {
    id: 'constitution-day-2026', date: PAST.constitutionDay, title: 'Constitution Day observed', place: 'Bar Room', kind: 'Event',
    cover: '/images/gallery/law-day.webp',
    summary: 'Members read the Preamble together and discussed the role of the Bar in protecting constitutional values.',
    body: ['The Association observed Constitution Day in the Bar Room. Members read the Preamble together, followed by short talks by senior members.'],
  },
  {
    id: 'independence-day-2026', date: PAST.independenceDay, title: 'Independence Day celebrations', place: 'Judicial Courts Complex', kind: 'Event',
    cover: '/images/gallery/flag-hoisting.webp',
    summary: 'Flag hoisting at the complex followed by sweets distribution in the Bar Room.',
    body: ['The National Flag was hoisted at the Judicial Courts Complex. Members, judicial officers and staff joined the celebrations.'],
  },
  {
    id: 'tree-plantation-2026', date: PAST.treePlantation, title: 'Tree plantation drive', place: 'Courts complex parking', kind: 'Welfare',
    cover: '/images/gallery/tree-plantation.webp',
    summary: '150 saplings planted along the parking area by members and staff.',
    body: ['Members planted 150 saplings around the parking area of the complex as part of the monsoon plantation drive.'],
  },
  {
    id: 'lohri-2026', date: PAST.lohri, title: 'Lohri celebrations', place: 'Bar Room lawn', kind: 'Event',
    cover: '/images/gallery/lohri.webp',
    summary: 'Members celebrated Lohri around the bonfire with family and colleagues.',
    body: ['The Association celebrated Lohri on the Bar Room lawn with a bonfire, music and refreshments.'],
  },
];

// Gallery albums. The courts-complex photos are real; event albums use
// freely licensed stand-in photos until the Association uploads its own.
export const albums = [
  {
    id: 'courts-complex', title: 'Judicial Courts Complex, Sector 76', date: '2016', cover: '/images/courts-complex-hero-1100.webp',
    photos: [
      { src: '/images/courts-complex-hero-1100.webp', title: 'Judicial Courts Complex, Sector 76' },
      { src: '/images/courts-entrance.webp', title: 'Main entrance' },
      { src: '/images/courts-complex-front-900.webp', title: 'Front view of the complex' },
      { src: '/images/jaali-facade.webp', title: 'Jaali screens on the facade' },
      { src: '/images/courts-complex-side-900.webp', title: 'The complex from the east side' },
    ],
    credit: 'Photos: Biswarup Ganguly, CC BY 3.0, Wikimedia Commons',
  },
  { id: 'lok-adalat', title: 'National Lok Adalat', date: lastLokAdalat.date, cover: '/images/gallery/lok-adalat.webp', photos: [{ src: '/images/gallery/lok-adalat.webp', title: 'Benches of the National Lok Adalat' }], credit: 'Photo: Hpsatapathy, CC BY-SA 3.0, Wikimedia Commons (sample)' },
  { id: 'independence-day', title: `Independence Day ${PAST.independenceDay.slice(0, 4)}`, date: PAST.independenceDay, cover: '/images/gallery/flag-hoisting.webp', photos: [{ src: '/images/gallery/flag-hoisting.webp', title: 'Flag hoisting' }], credit: 'Photo: Deepakcool.mnnit, CC BY-SA 3.0, Wikimedia Commons (sample)' },
  { id: 'medical-camp', title: 'Medical & blood donation camp', date: PAST.medicalCamp, cover: '/images/gallery/blood-donation.webp', photos: [{ src: '/images/gallery/blood-donation.webp', title: 'Blood donation camp' }, { src: '/images/gallery/blood-donation-2.webp', title: 'Volunteers at the camp' }], credit: 'Photos: PriyankaBerry18 (CC BY-SA 4.0) and Chigurupati Vimala (CC BY 4.0), Wikimedia Commons (sample)' },
  { id: 'law-day', title: 'Constitution Day & Law Day', date: PAST.constitutionDay, cover: '/images/gallery/law-day.webp', photos: [{ src: '/images/gallery/law-day.webp', title: 'Law Day programme with DLSA' }], credit: 'Photo: Hpsatapathy, CC BY-SA 3.0, Wikimedia Commons (sample)' },
  { id: 'tree-plantation', title: 'Tree plantation drive', date: PAST.treePlantation, cover: '/images/gallery/tree-plantation.webp', photos: [{ src: '/images/gallery/tree-plantation.webp', title: 'Planting saplings' }], credit: 'Photo: Indian Navy, GODL-India, Wikimedia Commons (sample)' },
  { id: 'lohri', title: 'Lohri celebrations', date: PAST.lohri, cover: '/images/gallery/lohri.webp', photos: [{ src: '/images/gallery/lohri.webp', title: 'Lohri bonfire' }, { src: '/images/gallery/lohri-2.webp', title: 'Lohri evening' }], credit: 'Photos: Satish Krishnamurthy (CC BY 2.0) and Amritpal Singh (CC BY 2.0), Wikimedia Commons (sample)' },
  { id: 'high-court', title: 'Punjab & Haryana High Court', date: '', cover: '/images/high-court-chandigarh-900.webp', photos: [{ src: '/images/high-court-chandigarh.webp', title: 'High Court, Capitol Complex, Chandigarh' }], credit: 'Photo: Eduardo Guiot, CC BY 2.0, Wikimedia Commons' },
];

// Flat list used by the homepage strip.
export const gallery = albums.flatMap((a) => a.photos.map((p) => ({ ...p, album: a.title, albumId: a.id })));

// Hon'ble Judges — court-wise list. Names are published by the District Court;

// National Lok Adalats: `lokAdalat` in the demo calendar at the top.

export const facilities = [
  { title: 'Bar Room', text: 'Air-conditioned Bar Room with seating for members, newspapers and tea service through the day.', icon: 'Landmark' },
  { title: 'Library & reading room', text: 'AIR, SCC, PLR, RCR and bare acts, with online access to legal databases on the library computers.', icon: 'BookOpen' },
  { title: 'Lawyers’ chambers', text: 'Chambers allotted to members in the chambers block, with a waiting list maintained by the Bar office.', icon: 'Building2' },
  { title: 'Women advocates’ room', text: 'A separate lounge with washroom and seating for women members.', icon: 'Users' },
  { title: 'Canteen', text: 'Canteen near the Bar Room serving breakfast, lunch and tea at fixed rates.', icon: 'Coffee' },
  { title: 'Photocopy & typing', text: 'Licensed photocopy, typing and stamp-vendor counters inside the complex.', icon: 'Printer' },
  { title: 'e-Sewa Kendra & filing', text: 'Help desk for e-filing, case status and certified copies, run with the district court.', icon: 'MonitorSmartphone' },
  { title: 'Parking', text: 'Reserved parking for members with DBA stickers inside the complex.', icon: 'Car' },
  { title: 'Welfare fund', text: 'Financial help for members in medical emergencies and to the families of deceased members.', icon: 'HeartHandshake' },
];

// Rules & bye-laws — SAMPLE text, to be replaced with the Association's approved bye-laws.
export const rules = [
  { title: 'Name and office', points: ['The Association shall be called the District Bar Association, Sahibzada Ajit Singh Nagar (Mohali).', 'Its office shall be in the Bar Room, Judicial Courts Complex, Sector 76, SAS Nagar.'] },
  { title: 'Membership', points: ['Any advocate enrolled with the Bar Council of Punjab & Haryana and ordinarily practising at SAS Nagar may apply for membership.', 'Applications are made in the prescribed form with the admission fee and are approved by the Executive Committee.', 'A member who has not paid subscription for six months may be shown as a defaulter and loses voting rights until dues are cleared.'] },
  { title: 'Subscription', points: ['Members pay a monthly or yearly subscription fixed by the General House.', 'Life membership may be granted on payment of the fee fixed by the General House.', 'Subscription can be paid at the Bar office or online through Advocate e-Diary.'] },
  { title: 'Office bearers and Executive Committee', points: ['The Association is managed by the President, Vice President, Secretary, Joint Secretary, Finance Secretary, Library Secretary and elected Executive Members.', 'Office bearers are elected every year by secret ballot of members who have cleared their dues.'] },
  { title: 'General House', points: ['The Annual General Meeting is held once a year to approve the annual report and audited accounts.', 'A requisitioned meeting may be called on a written request signed by at least one-tenth of the members.'] },
  { title: 'Bar Room and library', points: ['The Bar Room and library are for members only. Clerks and visitors may not use the reading area.', 'Books issued from the library must be returned within 48 hours.', 'Mobile phones must be kept on silent in the library.'] },
  { title: 'Discipline', points: ['Members shall maintain the dignity of the Bar in the courts and in the complex.', 'Complaints against members are placed before the Executive Committee, which may refer professional misconduct to the Bar Council.'] },
];

// Licences of every third-party photograph used on the site.
export const photoCredits = [
  { what: 'Judicial Courts Complex, Mohali (5 photos)', who: 'Biswarup Ganguly', licence: 'CC BY 3.0' },
  { what: 'Punjab & Haryana High Court, Chandigarh', who: 'Eduardo Guiot', licence: 'CC BY 2.0' },
  { what: 'National Lok Adalat; Law Day (sample event photos)', who: 'Hpsatapathy', licence: 'CC BY-SA 3.0' },
  { what: 'National flag (sample event photo)', who: 'Deepakcool.mnnit', licence: 'CC BY-SA 3.0' },
  { what: 'Blood donation camp (sample event photo)', who: 'PriyankaBerry18', licence: 'CC BY-SA 4.0' },
  { what: 'Blood donation camp (sample event photo)', who: 'Chigurupati Vimala', licence: 'CC BY 4.0' },
  { what: 'Tree plantation drive (sample event photo)', who: 'Indian Navy', licence: 'GODL-India' },
  { what: 'Lohri bonfire (sample event photos)', who: 'Satish Krishnamurthy; Amritpal Singh', licence: 'CC BY 2.0' },
  { what: 'Past office bearers (sample photos)', who: 'Pexels contributors', licence: 'Pexels License' },
];
