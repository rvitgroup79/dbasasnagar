// SAMPLE DATA — fictional parties and cases, for design only.
// Dates are generated relative to today so the diary always looks "live".
import { addDays, iso, today } from '../lib/dates';

const d = (n) => iso(addDays(today(), n));

export const COURTS = [
  'District & Sessions Judge',
  'Addl. Sessions Judge – I',
  'Addl. Sessions Judge – II',
  'Civil Judge (Sr. Div.)',
  'Chief Judicial Magistrate',
  'JMIC – Court No. 3',
  'Civil Judge (Jr. Div.) – Court No. 7',
  'Principal Judge, Family Court',
  'Motor Accident Claims Tribunal',
  'District Consumer Commission',
];

export const STATUSES = ['Active', 'Adjourned', 'Reserved', 'Disposed'];

export const cases = [
  {
    id: 'c1', caseNo: 'CS/1182/2024', type: 'Civil Suit', title: 'Gurpreet Kaur vs. Shivalik Estates Pvt. Ltd.',
    client: 'Plaintiff', court: 'Civil Judge (Sr. Div.)', prDate: d(-21), nextDate: d(0), stage: 'Plaintiff evidence', status: 'Active',
    history: [
      { date: d(-21), purpose: 'Plaintiff evidence', proceedings: 'PW-2 examined in chief. Cross-examination deferred at request of defendant counsel.' },
      { date: d(-56), purpose: 'Framing of issues', proceedings: 'Issues framed. Matter listed for plaintiff evidence.' },
      { date: d(-98), purpose: 'Written statement', proceedings: 'Written statement filed on behalf of defendant. Copy supplied.' },
    ],
  },
  {
    id: 'c2', caseNo: 'CHI/4471/2023', type: 'Complaint u/s 138 NI Act', title: 'Bhullar Traders vs. Ravinder Sharma',
    client: 'Complainant', court: 'JMIC – Court No. 3', prDate: d(-14), nextDate: d(0), stage: 'Defence evidence', status: 'Active',
    history: [
      { date: d(-14), purpose: 'Statement of accused', proceedings: 'Statement u/s 313 CrPC recorded. Accused wishes to lead defence evidence.' },
      { date: d(-49), purpose: 'Complainant evidence', proceedings: 'CW-1 cross-examined and discharged. CE closed.' },
    ],
  },
  {
    id: 'c3', caseNo: 'HMA/219/2025', type: 'Petition u/s 13-B HMA', title: 'In re: Jaswinder Singh & Amandeep Kaur',
    client: 'Petitioner No. 1', court: 'Principal Judge, Family Court', prDate: d(-30), nextDate: d(1), stage: 'Second motion', status: 'Active',
    history: [{ date: d(-30), purpose: 'First motion', proceedings: 'Statements of both parties recorded. Six-month cooling period waived on application.' }],
  },
  {
    id: 'c4', caseNo: 'MACT/88/2024', type: 'Claim Petition', title: 'Sunita Devi & Ors. vs. Harjeet Singh & Ors.',
    client: 'Claimants', court: 'Motor Accident Claims Tribunal', prDate: d(-18), nextDate: d(2), stage: 'Arguments', status: 'Active',
    history: [
      { date: d(-18), purpose: 'Respondent evidence', proceedings: 'RW-1 (insurance official) examined. RE closed.' },
      { date: d(-60), purpose: 'Claimant evidence', proceedings: 'Treating doctor examined as PW-3.' },
    ],
  },
  {
    id: 'c5', caseNo: 'CRM-B/302/2026', type: 'Regular Bail', title: 'State of Punjab vs. Manjit Singh',
    client: 'Applicant (accused)', court: 'Addl. Sessions Judge – I', prDate: d(-3), nextDate: d(2), stage: 'Reply by State', status: 'Adjourned',
    history: [{ date: d(-3), purpose: 'Notice', proceedings: 'Notice issued to State. Reply and custody certificate called for.' }],
  },
  {
    id: 'c6', caseNo: 'RCA/41/2025', type: 'Civil Appeal', title: 'Kuldeep Raj vs. Municipal Corporation, SAS Nagar',
    client: 'Appellant', court: 'District & Sessions Judge', prDate: d(-35), nextDate: d(5), stage: 'Final arguments', status: 'Active',
    history: [{ date: d(-35), purpose: 'Arguments', proceedings: 'Part arguments heard on behalf of appellant.' }],
  },
  {
    id: 'c7', caseNo: 'CC/512/2025', type: 'Consumer Complaint', title: 'Neha Arora vs. Zenith Motors & Anr.',
    client: 'Complainant', court: 'District Consumer Commission', prDate: d(-28), nextDate: d(7), stage: 'Evidence by affidavit', status: 'Active',
    history: [{ date: d(-28), purpose: 'Reply', proceedings: 'Reply filed by OP-1. OP-2 proceeded ex parte.' }],
  },
  {
    id: 'c8', caseNo: 'CS/77/2022', type: 'Suit for Permanent Injunction', title: 'Balbir Singh vs. Gram Panchayat, Sohana',
    client: 'Defendant', court: 'Civil Judge (Jr. Div.) – Court No. 7', prDate: d(-12), nextDate: d(9), stage: 'Judgment', status: 'Reserved',
    history: [{ date: d(-12), purpose: 'Final arguments', proceedings: 'Arguments concluded. Judgment reserved.' }],
  },
  {
    id: 'c9', caseNo: 'SC/19/2025', type: 'Sessions Case', title: 'State of Punjab vs. Deepak Kumar',
    client: 'Accused', court: 'Addl. Sessions Judge – II', prDate: d(-20), nextDate: d(13), stage: 'Prosecution evidence', status: 'Active',
    history: [{ date: d(-20), purpose: 'PE', proceedings: 'Two PWs present, examined. Remaining PWs to be summoned.' }],
  },
  {
    id: 'c10', caseNo: 'EXE/63/2024', type: 'Execution Petition', title: 'Punjab National Bank vs. Satnam Enterprises',
    client: 'Judgment debtor', court: 'Civil Judge (Sr. Div.)', prDate: d(-40), nextDate: d(20), stage: 'Objections', status: 'Adjourned',
    history: [{ date: d(-40), purpose: 'Objections', proceedings: 'Objections filed. Copy supplied to DH for reply.' }],
  },
  {
    id: 'c11', caseNo: 'CS/903/2021', type: 'Suit for Recovery', title: 'Kapoor Hardware vs. Rajan Builders',
    client: 'Plaintiff', court: 'Civil Judge (Sr. Div.)', prDate: d(-9), nextDate: null, stage: 'Decided', status: 'Disposed',
    history: [{ date: d(-9), purpose: 'Judgment', proceedings: 'Suit decreed with costs. Decree sheet to be prepared.' }],
  },
];
