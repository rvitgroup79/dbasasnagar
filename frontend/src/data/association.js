// ASSOCIATION CONTENT — editable later from Admin → Website content.
// SAMPLE: except the President (Adv. Ranjodh Singh Sarao), every name below is a
// placeholder for the demo and must be replaced with the Association's records.

export const about = {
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
  name: 'Adv. Ranjodh Singh Sarao',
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

// Office bearers 2026–27. SAMPLE names except the President.
export const officeBearers = [
  { role: 'President', name: 'Adv. Ranjodh Singh Sarao', photo: '/images/president.webp', phone: '+91 98••• ••101', since: 2026 },
  { role: 'Vice President', name: 'Adv. Gurpreet Kaur Dhaliwal', phone: '+91 98••• ••214', since: 2026 },
  { role: 'Secretary', name: 'Adv. Amandeep Singh Bedi', phone: '+91 98••• ••336', since: 2026 },
  { role: 'Joint Secretary', name: 'Adv. Rohit Kumar Sharma', phone: '+91 98••• ••472', since: 2026 },
  { role: 'Finance Secretary', name: 'Adv. Navneet Singh Gill', phone: '+91 98••• ••589', since: 2026 },
  { role: 'Library Secretary', name: 'Adv. Simran Kaur Brar', phone: '+91 98••• ••640', since: 2026 },
];

export const executiveCommittee = [
  'Adv. Harjit Singh Mann', 'Adv. Priya Bansal', 'Adv. Kuldeep Singh Virk', 'Adv. Sanjeev Garg',
  'Adv. Jasleen Kaur Sekhon', 'Adv. Vivek Chopra', 'Adv. Paramjit Singh Bajwa', 'Adv. Anjali Mittal',
  'Adv. Lakhwinder Singh Cheema', 'Adv. Nitin Saini',
].map((name) => ({ role: 'Executive Member', name }));

// Past presidents & secretaries. SAMPLE list for the design.
export const pastOfficeBearers = [
  { term: '2025–26', president: 'Adv. Baljinder Singh Sohal', secretary: 'Adv. Mohit Kaushal' },
  { term: '2024–25', president: 'Adv. Ashok Kumar Saini', secretary: 'Adv. Gagandeep Singh Walia' },
  { term: '2023–24', president: 'Adv. Charanjit Singh Aulakh', secretary: 'Adv. Shalini Kapoor' },
  { term: '2022–23', president: 'Adv. Rakesh Bhardwaj', secretary: 'Adv. Hardeep Singh Kahlon' },
  { term: '2021–22', president: 'Adv. Inderjit Singh Randhawa', secretary: 'Adv. Pankaj Arora' },
  { term: '2020–21', president: 'Adv. Sukhdev Singh Grewal', secretary: 'Adv. Ritu Sood' },
  { term: '2019–20', president: 'Adv. Arun Malhotra', secretary: 'Adv. Davinder Singh Bhullar' },
  { term: '2018–19', president: 'Adv. Amrik Singh Sidhu', secretary: 'Adv. Vinay Goyal' },
  { term: '2017–18', president: 'Adv. Sachin Jindal', secretary: 'Adv. Taranjit Singh Sandhu' },
  { term: '2016–17', president: 'Adv. Jagdeep Singh Dhillon', secretary: 'Adv. Naveen Gupta' },
];

// Scrolling "Latest" strip on the homepage.
export const ticker = [
  'Annual General Meeting on 19 December at 2:00 pm in the Bar Room',
  'National Lok Adalat on Saturday, 12 December — refer settlement cases to the DLSA',
  'Members are requested to clear subscription dues before the AGM',
  'Filing counter in Block B now open 9:30 am to 4:00 pm',
  'Register on Advocate e-Diary to receive notices on WhatsApp',
];

// News & events. Photos come from the gallery albums below.
export const events = [
  {
    id: 'agm-2026', date: '2026-12-19', title: 'Annual General Meeting', place: 'Bar Room, 2:00 pm', kind: 'Meeting', upcoming: true,
    cover: '/images/courts-complex-front-900.webp',
    summary: 'Presentation of the annual report and audited accounts, followed by discussion on members’ welfare.',
    body: ['The Annual General Meeting of the District Bar Association, SAS Nagar will be held in the Bar Room at 2:00 pm.', 'Agenda: confirmation of last year’s minutes, annual report by the Secretary, audited accounts by the Finance Secretary, and any other matter with the permission of the chair.', 'Only members who have cleared their subscription up to November are eligible to vote.'],
  },
  {
    id: 'lok-adalat-dec-2026', date: '2026-12-12', title: 'National Lok Adalat', place: 'Judicial Courts Complex', kind: 'Court', upcoming: true,
    cover: '/images/gallery/lok-adalat.webp',
    summary: 'Fourth National Lok Adalat of 2026. Members may refer pending and pre-litigation matters for settlement.',
    body: ['The fourth National Lok Adalat of 2026 will be held across the country on the second Saturday of December.', 'Members with matters suitable for settlement — cheque bounce, motor accident claims, matrimonial, bank recovery and compoundable criminal cases — may approach the District Legal Services Authority, SAS Nagar.'],
  },
  {
    id: 'lecture-new-criminal-laws', date: '2026-12-05', title: 'Lecture: New criminal laws — one year on', place: 'Library hall, 3:30 pm', kind: 'Lecture', upcoming: true,
    cover: '/images/gallery/law-day.webp',
    summary: 'A talk on practice under the BNS, BNSS and BSA, with questions from members.',
    body: ['The Library Committee invites members to a lecture on practice under the Bharatiya Nyaya Sanhita, Bharatiya Nagarik Suraksha Sanhita and Bharatiya Sakshya Adhiniyam.', 'Tea will be served in the library hall after the session.'],
  },
  {
    id: 'medical-camp-2026', date: '2026-11-21', title: 'Free medical camp for members & staff', place: 'Near library', kind: 'Welfare',
    cover: '/images/gallery/blood-donation.webp',
    summary: 'Blood sugar, BP and eye check-up for members, clerks and court staff. Over 180 people attended.',
    body: ['A free medical camp was organised by the Association near the library. Blood sugar, blood pressure and eye check-ups were done for members, their clerks and court staff.', 'The Association thanks the doctors and volunteers who gave their time.'],
  },
  {
    id: 'constitution-day-2026', date: '2026-11-26', title: 'Constitution Day observed', place: 'Bar Room', kind: 'Event',
    cover: '/images/gallery/law-day.webp',
    summary: 'Members read the Preamble together and discussed the role of the Bar in protecting constitutional values.',
    body: ['The Association observed Constitution Day in the Bar Room. Members read the Preamble together, followed by short talks by senior members.'],
  },
  {
    id: 'independence-day-2026', date: '2026-08-15', title: 'Independence Day celebrations', place: 'Judicial Courts Complex', kind: 'Event',
    cover: '/images/gallery/flag-hoisting.webp',
    summary: 'Flag hoisting at the complex followed by sweets distribution in the Bar Room.',
    body: ['The National Flag was hoisted at the Judicial Courts Complex. Members, judicial officers and staff joined the celebrations.'],
  },
  {
    id: 'tree-plantation-2026', date: '2026-07-18', title: 'Tree plantation drive', place: 'Courts complex parking', kind: 'Welfare',
    cover: '/images/gallery/tree-plantation.webp',
    summary: '150 saplings planted along the parking area by members and staff.',
    body: ['Members planted 150 saplings around the parking area of the complex as part of the monsoon plantation drive.'],
  },
  {
    id: 'lohri-2026', date: '2026-01-13', title: 'Lohri celebrations', place: 'Bar Room lawn', kind: 'Event',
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
  { id: 'lok-adalat', title: 'National Lok Adalat', date: '2026-09-12', cover: '/images/gallery/lok-adalat.webp', photos: [{ src: '/images/gallery/lok-adalat.webp', title: 'Benches of the National Lok Adalat' }], credit: 'Photo: Hpsatapathy, CC BY-SA 3.0, Wikimedia Commons (sample)' },
  { id: 'independence-day', title: 'Independence Day 2026', date: '2026-08-15', cover: '/images/gallery/flag-hoisting.webp', photos: [{ src: '/images/gallery/flag-hoisting.webp', title: 'Flag hoisting' }], credit: 'Photo: Deepakcool.mnnit, CC BY-SA 3.0, Wikimedia Commons (sample)' },
  { id: 'medical-camp', title: 'Medical & blood donation camp', date: '2026-11-21', cover: '/images/gallery/blood-donation.webp', photos: [{ src: '/images/gallery/blood-donation.webp', title: 'Blood donation camp' }, { src: '/images/gallery/blood-donation-2.webp', title: 'Volunteers at the camp' }], credit: 'Photos: PriyankaBerry18 (CC BY-SA 4.0) and Chigurupati Vimala (CC BY 4.0), Wikimedia Commons (sample)' },
  { id: 'law-day', title: 'Constitution Day & Law Day', date: '2026-11-26', cover: '/images/gallery/law-day.webp', photos: [{ src: '/images/gallery/law-day.webp', title: 'Law Day programme with DLSA' }], credit: 'Photo: Hpsatapathy, CC BY-SA 3.0, Wikimedia Commons (sample)' },
  { id: 'tree-plantation', title: 'Tree plantation drive', date: '2026-07-18', cover: '/images/gallery/tree-plantation.webp', photos: [{ src: '/images/gallery/tree-plantation.webp', title: 'Planting saplings' }], credit: 'Photo: Indian Navy, GODL-India, Wikimedia Commons (sample)' },
  { id: 'lohri', title: 'Lohri celebrations', date: '2026-01-13', cover: '/images/gallery/lohri.webp', photos: [{ src: '/images/gallery/lohri.webp', title: 'Lohri bonfire' }, { src: '/images/gallery/lohri-2.webp', title: 'Lohri evening' }], credit: 'Photos: Satish Krishnamurthy (CC BY 2.0) and Amritpal Singh (CC BY 2.0), Wikimedia Commons (sample)' },
  { id: 'high-court', title: 'Punjab & Haryana High Court', date: '', cover: '/images/high-court-chandigarh-900.webp', photos: [{ src: '/images/high-court-chandigarh.webp', title: 'High Court, Capitol Complex, Chandigarh' }], credit: 'Photo: Eduardo Guiot, CC BY 2.0, Wikimedia Commons' },
];

// Flat list used by the homepage strip.
export const gallery = albums.flatMap((a) => a.photos.map((p) => ({ ...p, album: a.title, albumId: a.id })));

// Hon'ble Judges — court-wise list. Names are published by the District Court;
// the Bar office fills them in from Admin → Courts.
export const judges = [
  { court: 'Principal District & Sessions Judge', room: '101', type: 'Sessions' },
  { court: 'Additional District & Sessions Judge – I', room: '102', type: 'Sessions' },
  { court: 'Additional District & Sessions Judge – II', room: '103', type: 'Sessions' },
  { court: 'Additional District & Sessions Judge – III', room: '104', type: 'Sessions' },
  { court: 'Additional District & Sessions Judge (Fast Track / POCSO)', room: '105', type: 'Sessions' },
  { court: 'Principal Judge, Family Court', room: '201', type: 'Family' },
  { court: 'Presiding Officer, Motor Accident Claims Tribunal', room: '106', type: 'Tribunal' },
  { court: 'Civil Judge (Senior Division)', room: '202', type: 'Civil' },
  { court: 'Chief Judicial Magistrate', room: '203', type: 'Criminal' },
  { court: 'Additional Civil Judge (Senior Division)', room: '204', type: 'Civil' },
  { court: 'Civil Judge (Junior Division) cum JMIC – I', room: '301', type: 'Civil' },
  { court: 'Civil Judge (Junior Division) cum JMIC – II', room: '302', type: 'Civil' },
  { court: 'Civil Judge (Junior Division) cum JMIC – III', room: '303', type: 'Civil' },
  { court: 'Civil Judge (Junior Division) cum JMIC – IV', room: '304', type: 'Civil' },
  { court: 'Judicial Magistrate First Class (NI Act cases)', room: '305', type: 'Criminal' },
  { court: 'Secretary, District Legal Services Authority', room: 'DLSA Block', type: 'DLSA' },
].map((j, i) => ({ ...j, id: `j${i + 1}`, name: 'Name to be updated' }));

// National Lok Adalat 2026 (NALSA schedule — second Saturday of the month).
export const lokAdalat = [
  { no: '1st', date: '2026-03-14' },
  { no: '2nd', date: '2026-05-09' },
  { no: '3rd', date: '2026-09-12' },
  { no: '4th', date: '2026-12-12' },
];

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
];
