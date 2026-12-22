// SAMPLE DATA — fictional advocates for the e-Directory design.
// Phone numbers are masked in public view; full numbers come from the API
// only for signed-in members. Replace with the real register via the admin panel.

import { executiveCommittee, officeBearers, pastOfficeBearers } from './association.js';

// Members whose photo came on the sheets frontend/image-sources/members-*.png (cut out by frontend/scripts/cut-member-photos.mjs).
const PHOTO_NAMES = [
  'Aarti Saini', 'Ajay Gupta', 'Ajay Rana', 'Ajay Saini',
  'Ajay Verma', 'Amandeep Kaur Bajwa', 'Amandeep Kaur Cheema', 'Amanpreet Singh Sandhu',
  'Amrik Singh Gill', 'Amrik Singh Sohal', 'Amrik Singh Virk', 'Anil Kumar Goyal',
  'Anjali Sharma', 'Anjali Sood', 'Ankita Mehta', 'Arun Sharma',
  'Ashok Bhardwaj', 'Baljinder Singh Bedi', 'Baljinder Singh Bhullar', 'Baljinder Singh Gill',
  'Baljinder Singh Mann', 'Baljinder Singh Sekhon', 'Baljinder Singh Sidhu', 'Balwinder Singh Grewal',
  'Charanjit Singh Brar', 'Charanjit Singh Mann', 'Charanjit Singh Sidhu', 'Charanjit Singh Virk',
  'Davinder Singh Bhullar', 'Davinder Singh Kahlon', 'Deepak Arora', 'Deepika Goyal',
  'Deepika Gupta', 'Deepika Malhotra', 'Deepika Sood', 'Divya Verma',
  'Gagandeep Singh Bajwa', 'Gagandeep Singh Brar', 'Gagandeep Singh Randhawa', 'Gaurav Bansal',
  'Gurinder Singh Dhillon', 'Gurleen Kaur', 'Gurpreet Singh Kahlon', 'Gurpreet Singh Walia',
  'Harjit Singh Sekhon', 'Harjit Singh Sidhu', 'Harleen Kaur Gill', 'Harpreet Kaur Brar',
  'Harpreet Kaur Kahlon', 'Harpreet Kaur Randhawa', 'Harpreet Singh Chahal', 'Inderjit Singh Gill',
  'Inderjit Singh Mann', 'Inderjit Singh Randhawa', 'Inderjit Singh Sandhu', 'Inderjit Singh Walia',
  'Isha Thakur', 'Jagdeep Singh Aulakh', 'Jagdeep Singh Grewal', 'Jasleen Kaur',
  'Jaspreet Kaur', 'Jaspreet Singh Randhawa', 'Jasvir Singh Kahlon', 'Kamaljeet Kaur',
  'Kuldeep Singh Aulakh', 'Kunal Bhardwaj', 'Kunal Malhotra', 'Lakhwinder Singh Kahlon',
  'Mandeep Singh Bhullar', 'Mandeep Singh Cheema', 'Manjit Kaur Sekhon', 'Manjit Kaur Sidhu',
  'Manpreet Singh Brar', 'Meenakshi Jindal', 'Mehak Verma', 'Mehar Kaur',
  'Mehar Kaur Dhillon', 'Mohit Bhardwaj', 'Mohit Chopra', 'Mohit Garg',
  'Mohit Gupta', 'Monika Chopra', 'Monika Sood', 'Monika Verma',
  'Navdeep Singh Bains', 'Naveen Arora', 'Naveen Gupta', 'Navjot Singh Virk',
  'Navneet Kaur', 'Navneet Kaur Sohal', 'Neha Bansal', 'Nidhi Garg',
  'Nidhi Kaushal', 'Nisha Goyal', 'Nisha Mittal', 'Nitin Chopra',
  'Nitin Kaushal', 'Pankaj Arora', 'Pankaj Chopra', 'Pankaj Gupta',
  'Pankaj Mittal', 'Paramjit Singh Bedi', 'Paramjit Singh Grewal', 'Parminder Kaur',
  'Payal Jindal', 'Payal Sharma', 'Pooja Verma', 'Prabhleen Kaur',
  'Prabhleen Kaur Aulakh', 'Prabhleen Kaur Bedi', 'Prabhleen Kaur Grewal', 'Pradeep Bansal',
  'Pradeep Garg', 'Preeti Bansal', 'Preeti Kapoor', 'Preeti Verma',
  'Priya Bhardwaj', 'Rahul Gupta', 'Rajiv Sharma', 'Ravinder Pal Singh',
  'Ritika Sood', 'Ritu Sood', 'Ritu Thakur', 'Rohit Arora',
  'Rohit Kapoor', 'Rohit Sharma', 'Rupinder Singh Sidhu', 'Sakshi Kapoor',
  'Sandeep Kaur Cheema', 'Sanjeev Bhardwaj', 'Sanjeev Chopra', 'Sanjeev Malhotra',
  'Sanjeev Saini', 'Sarabjit Singh Bhullar', 'Sarabjit Singh Sohal', 'Shalini Kapoor',
  'Shruti Bansal', 'Shruti Mittal', 'Simranjit Kaur', 'Sonia Sood',
  'Sukhdev Singh Virk', 'Sukhwinder Kaur Toor', 'Sumit Bansal', 'Sumit Rana',
  'Swati Kaushal', 'Tanvi Kapoor', 'Taranjit Singh Sohal', 'Taranjit Singh Virk',
  'Tavleen Kaur Sekhon', 'Tejinder Singh Sidhu', 'Varinder Singh Mann', 'Varinder Singh Sohal',
  'Vikram Malhotra', 'Vinay Saini', 'Vivek Bhardwaj', 'Yadwinder Singh Aulakh',
];
const photoPath = (name) => `/images/members/${name.toLowerCase().replace(/\s+/g, '-')}.webp`;

// Anyone else who is a current or past office bearer, or an executive member, gets the same (SAMPLE) photo as on
// those pages. The rest have no photo until the member uploads their own.
const plain = (n) => String(n ?? '').replace(/\s+Adv\.?$/, '').trim();
const PHOTOS = new Map([
  ...[...officeBearers, ...executiveCommittee].map((p) => [plain(p.name), p.photo]),
  ...pastOfficeBearers.flatMap((p) => [[plain(p.president), p.presidentPhoto], [plain(p.secretary), p.secretaryPhoto]]),
].filter(([, photo]) => photo));
for (const name of PHOTO_NAMES) PHOTOS.set(name, photoPath(name));

const core = [
  ['Amanpreet Singh Sandhu', 2009, 'Civil', 'Civil suits, property & succession', '12-A'],
  ['Harleen Kaur Gill', 2015, 'Family', 'Matrimonial disputes, custody, maintenance', '41'],
  ['Rajiv Sharma', 1998, 'Criminal', 'Sessions trials, bail, NDPS', '7'],
  ['Navdeep Singh Bains', 2012, 'Motor Accident', 'MACT claims, insurance', '58'],
  ['Simranjit Kaur', 2018, 'Consumer', 'Consumer complaints, RERA', '103'],
  ['Vikram Malhotra', 2004, 'Revenue', 'Revenue & land records, partition', '22'],
  ['Pooja Verma', 2019, 'Cheque Bounce', 'NI Act 138, recovery', '87'],
  ['Gurinder Singh Dhillon', 1995, 'Criminal', 'Criminal trials and appeals', '3'],
  ['Neha Bansal', 2016, 'Civil', 'Injunctions, rent & tenancy', '66'],
  ['Manpreet Singh Brar', 2011, 'Service', 'Service matters, labour', '35'],
  ['Sukhwinder Kaur Toor', 2007, 'Family', 'Divorce by mutual consent, guardianship', '49'],
  ['Anil Kumar Goyal', 2001, 'Taxation', 'GST, income tax, company law', '15'],
  ['Ritika Sood', 2020, 'Consumer', 'Insurance & banking disputes', '112'],
  ['Jaspreet Singh Randhawa', 2013, 'Criminal', 'Bail, quashing, white-collar', '29'],
  ['Kamaljeet Kaur', 2010, 'Revenue', 'Mutations, demarcation', '72'],
  ['Deepak Arora', 2003, 'Civil', 'Recovery suits, execution', '18'],
  ['Tejinder Singh Sidhu', 1992, 'Civil', 'Civil appeals, arbitration', '1'],
  ['Meenakshi Jindal', 2017, 'Cheque Bounce', 'NI Act, summary suits', '95'],
  ['Harpreet Singh Chahal', 2014, 'Motor Accident', 'Accident claims, workmen compensation', '61'],
  ['Sakshi Kapoor', 2021, 'Family', 'Domestic violence, maintenance', '118'],
  ['Ravinder Pal Singh', 1999, 'Criminal', 'Sessions, POCSO, appeals', '9'],
  ['Ankita Mehta', 2022, 'Civil', 'Property documentation, succession', '121'],
  ['Balwinder Singh Grewal', 2006, 'Service', 'Labour courts, industrial disputes', '44'],
  ['Isha Thakur', 2019, 'Consumer', 'Real estate & builder disputes', '99'],
];

// Name pools for the generated part of the sample directory.
const SIKH_M = ['Gurpreet', 'Harjit', 'Kuldeep', 'Jagdeep', 'Sukhdev', 'Paramjit', 'Lakhwinder', 'Inderjit', 'Amrik', 'Baljinder', 'Charanjit', 'Davinder', 'Gagandeep', 'Hardeep', 'Jasvir', 'Karanbir', 'Mandeep', 'Navjot', 'Prabhjot', 'Rupinder', 'Sarabjit', 'Taranjit', 'Varinder', 'Yadwinder'];
const SIKH_F = ['Gurleen', 'Jasleen', 'Navneet', 'Rupinder', 'Amandeep', 'Harpreet', 'Manjit', 'Parminder', 'Rajwinder', 'Sandeep', 'Tavleen', 'Jaspreet', 'Mehar', 'Prabhleen'];
const HINDU_M = ['Rohit', 'Sanjeev', 'Ashok', 'Vivek', 'Nitin', 'Rakesh', 'Gaurav', 'Mohit', 'Pankaj', 'Arun', 'Sumit', 'Vinay', 'Ajay', 'Kunal', 'Rahul', 'Sachin', 'Naveen', 'Pradeep'];
const HINDU_F = ['Priya', 'Anjali', 'Nidhi', 'Shalini', 'Komal', 'Ritu', 'Sonia', 'Divya', 'Swati', 'Aarti', 'Deepika', 'Payal', 'Tanvi', 'Mehak', 'Shruti', 'Nisha', 'Preeti', 'Monika'];
const SIKH_SUR = ['Sidhu', 'Sandhu', 'Gill', 'Dhillon', 'Brar', 'Grewal', 'Bajwa', 'Cheema', 'Virk', 'Randhawa', 'Bhullar', 'Sekhon', 'Mann', 'Sohal', 'Bedi', 'Walia', 'Kahlon', 'Aulakh'];
const HINDU_SUR = ['Sharma', 'Verma', 'Gupta', 'Bansal', 'Garg', 'Goyal', 'Jindal', 'Mittal', 'Kapoor', 'Malhotra', 'Arora', 'Sood', 'Chopra', 'Bhardwaj', 'Kaushal', 'Thakur', 'Saini', 'Rana'];

const AREAS = {
  Civil: ['Civil suits & injunctions', 'Property, partition & succession', 'Recovery suits & execution', 'Rent & tenancy disputes'],
  Criminal: ['Bail & anticipatory bail', 'Sessions trials', 'NDPS & excise matters', 'Criminal appeals & revisions'],
  Family: ['Divorce & maintenance', 'Custody & guardianship', 'Domestic violence cases', 'Mutual consent divorce'],
  'Motor Accident': ['MACT claim petitions', 'Insurance & compensation', 'Workmen compensation'],
  Consumer: ['Consumer complaints', 'RERA & builder disputes', 'Insurance & banking disputes'],
  Revenue: ['Mutation & demarcation', 'Revenue appeals', 'Land acquisition'],
  'Cheque Bounce': ['NI Act section 138', 'Summary recovery suits'],
  Service: ['Service matters', 'Labour & industrial disputes'],
  Taxation: ['GST & income tax', 'Company & commercial law'],
};
const AREA_KEYS = Object.keys(AREAS);
const BLOOD = ['B+', 'O+', 'A+', 'AB+', 'B−', 'O−', 'A−'];
const SECTORS = ['Phase 3B2', 'Phase 7', 'Phase 10', 'Sector 70', 'Sector 71', 'Sector 79', 'Sector 80', 'Sector 66', 'Kharar', 'Zirakpur', 'Sector 69', 'Phase 5', 'Aerocity', 'Landran Road'];

// Tiny deterministic random so the sample list is the same on every visit.
let seed = 20261126;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const choice = (a) => a[Math.floor(rnd() * a.length)];

const generated = [];
const seen = new Set(core.map((c) => c[0]));
while (generated.length < 132) {
  const kind = rnd();
  let name;
  if (kind < 0.32) name = `${choice(SIKH_M)} Singh ${choice(SIKH_SUR)}`;
  else if (kind < 0.52) name = `${choice(SIKH_F)} Kaur ${rnd() < 0.6 ? choice(SIKH_SUR) : ''}`.trim();
  else if (kind < 0.78) name = `${choice(HINDU_M)} ${choice(HINDU_SUR)}`;
  else name = `${choice(HINDU_F)} ${choice(HINDU_SUR)}`;
  if (seen.has(name)) continue;
  seen.add(name);
  const year = 1988 + Math.floor(rnd() * 38);
  const area = choice(AREA_KEYS);
  generated.push([name, Math.min(year, 2025), area, choice(AREAS[area]), String(1 + Math.floor(rnd() * 180))]);
}

const raw = [...core, ...generated];
export const PRACTICE_AREAS = [...new Set(raw.map((r) => r[2]))].sort();

export const members = raw.map(([name, year, area, focus, chamber], i) => {
  const seq = 300 + ((i * 7919) % 9000);
  const prefix = year >= 2021 ? 'PH' : 'P'; // Bar Council numbers: P/… before 2021, PH/… from 2021
  const parts = name.split(' ');
  return {
    id: `m${i + 1}`,
    name,
    // m2 is the demo login (Harleen Kaur Gill Adv) — keep her number stable.
    enrolment: i === 1 ? 'P/01337/2015' : `${prefix}/${String(seq).padStart(5, '0')}/${year}`, // 5 digits, as the site saves them
    enrolledYear: year,
    experience: 2026 - year, // not saved: the site works it out from the enrolment year
    area,
    focus,
    chamber: `Chamber ${chamber}`,
    // SAMPLE number in a reserved-looking 90000 series — replace with real data.
    phone: `+91 90000 ${String(10000 + ((i * 7919) % 90000)).slice(-5)}`,
    address: `Chamber ${chamber}, Judicial Courts Complex, Sector 76, SAS Nagar`,
    phoneMasked: `+91 9${(i * 7) % 10}${(i * 3) % 10}•• •••${String(10 + ((i * 37) % 90)).padStart(2, '0')}`,
    email: `${parts[0].toLowerCase()}.${parts[parts.length - 1].toLowerCase()}@example.in`,
    languages: ['Punjabi', 'Hindi', 'English'],
    status: i % 9 === 6 ? 'Dues pending' : 'Active',
    memberSince: Math.max(year, 2006),
    // Date of joining the DBA — drives Provisional (first 2 years) / Regular.
    memberSinceDate: `${Math.max(year, 2006)}-${String(1 + ((i * 5) % 12)).padStart(2, '0')}-01`,
    bloodGroup: BLOOD[i % BLOOD.length],
    residence: `${SECTORS[i % SECTORS.length]}, SAS Nagar`,
    lifeMember: year < 2000,
    photo: PHOTOS.get(name) ?? null,
  };
});

export const initials = (name) =>
  name
    .replace(/^Adv\.\s*|\s+Adv\.?$/g, '') // "Adv. Name" or "Name Adv"
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
