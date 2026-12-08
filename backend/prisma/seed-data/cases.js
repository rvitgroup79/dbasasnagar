// SAMPLE DATA — fictional parties and cases, for design only.
// Fixed dates, written for 3 December 2026 (SAMPLE_DAY in dates.js), the same day as the rest
// of the sample data: two cases are listed that day, the rest later in December.

// Courts: the Court table, filled from src/config/courts.js (the `court` of each case below is one of them).

export const STATUSES = ['Active', 'Adjourned', 'Reserved', 'Disposed'];

export const cases = [
  {
    id: 'c1', caseNo: 'CS/1182/2024', type: 'Civil Suit', title: 'Gurpreet Kaur vs. Shivalik Estates Pvt. Ltd.',
    client: 'Plaintiff', court: 'Civil Judge (Sr. Div.)', prDate: '2026-11-12', nextDate: '2026-12-03', stage: 'Plaintiff evidence', status: 'Active',
    history: [
      { date: '2026-11-12', purpose: 'Plaintiff evidence', proceedings: 'PW-2 examined in chief. Cross-examination deferred at request of defendant counsel.' },
      { date: '2026-10-08', purpose: 'Framing of issues', proceedings: 'Issues framed. Matter listed for plaintiff evidence.' },
      { date: '2026-08-27', purpose: 'Written statement', proceedings: 'Written statement filed on behalf of defendant. Copy supplied.' },
    ],
  },
  {
    id: 'c2', caseNo: 'CHI/4471/2023', type: 'Complaint u/s 138 NI Act', title: 'Bhullar Traders vs. Ravinder Sharma',
    client: 'Complainant', court: 'JMIC – Court No. 3', prDate: '2026-11-19', nextDate: '2026-12-03', stage: 'Defence evidence', status: 'Active',
    history: [
      { date: '2026-11-19', purpose: 'Statement of accused', proceedings: 'Statement u/s 313 CrPC recorded. Accused wishes to lead defence evidence.' },
      { date: '2026-10-15', purpose: 'Complainant evidence', proceedings: 'CW-1 cross-examined and discharged. CE closed.' },
    ],
  },
  {
    id: 'c3', caseNo: 'HMA/219/2025', type: 'Petition u/s 13-B HMA', title: 'In re: Jaswinder Singh & Amandeep Kaur',
    client: 'Petitioner No. 1', court: 'Principal Judge, Family Court', prDate: '2026-11-03', nextDate: '2026-12-04', stage: 'Second motion', status: 'Active',
    history: [{ date: '2026-11-03', purpose: 'First motion', proceedings: 'Statements of both parties recorded. Six-month cooling period waived on application.' }],
  },
  {
    id: 'c4', caseNo: 'MACT/88/2024', type: 'Claim Petition', title: 'Sunita Devi & Ors. vs. Harjeet Singh & Ors.',
    client: 'Claimants', court: 'Motor Accident Claims Tribunal', prDate: '2026-11-16', nextDate: '2026-12-05', stage: 'Arguments', status: 'Active',
    history: [
      { date: '2026-11-16', purpose: 'Respondent evidence', proceedings: 'RW-1 (insurance official) examined. RE closed.' },
      { date: '2026-10-05', purpose: 'Claimant evidence', proceedings: 'Treating doctor examined as PW-3.' },
    ],
  },
  {
    id: 'c5', caseNo: 'CRM-B/302/2026', type: 'Regular Bail', title: 'State of Punjab vs. Manjit Singh',
    client: 'Applicant (accused)', court: 'Addl. Sessions Judge – I', prDate: '2026-11-30', nextDate: '2026-12-05', stage: 'Reply by State', status: 'Adjourned',
    history: [{ date: '2026-11-30', purpose: 'Notice', proceedings: 'Notice issued to State. Reply and custody certificate called for.' }],
  },
  {
    id: 'c6', caseNo: 'RCA/41/2025', type: 'Civil Appeal', title: 'Kuldeep Raj vs. Municipal Corporation, SAS Nagar',
    client: 'Appellant', court: 'District & Sessions Judge', prDate: '2026-10-29', nextDate: '2026-12-08', stage: 'Final arguments', status: 'Active',
    history: [{ date: '2026-10-29', purpose: 'Arguments', proceedings: 'Part arguments heard on behalf of appellant.' }],
  },
  {
    id: 'c7', caseNo: 'CC/512/2025', type: 'Consumer Complaint', title: 'Neha Arora vs. Zenith Motors & Anr.',
    client: 'Complainant', court: 'District Consumer Commission', prDate: '2026-11-05', nextDate: '2026-12-10', stage: 'Evidence by affidavit', status: 'Active',
    history: [{ date: '2026-11-05', purpose: 'Reply', proceedings: 'Reply filed by OP-1. OP-2 proceeded ex parte.' }],
  },
  {
    id: 'c8', caseNo: 'CS/77/2022', type: 'Suit for Permanent Injunction', title: 'Balbir Singh vs. Gram Panchayat, Sohana',
    client: 'Defendant', court: 'Civil Judge (Jr. Div.) – Court No. 7', prDate: '2026-11-21', nextDate: '2026-12-11', stage: 'Judgment', status: 'Reserved',
    history: [{ date: '2026-11-21', purpose: 'Final arguments', proceedings: 'Arguments concluded. Judgment reserved.' }],
  },
  {
    id: 'c9', caseNo: 'SC/19/2025', type: 'Sessions Case', title: 'State of Punjab vs. Deepak Kumar',
    client: 'Accused', court: 'Addl. Sessions Judge – II', prDate: '2026-11-13', nextDate: '2026-12-16', stage: 'Prosecution evidence', status: 'Active',
    history: [{ date: '2026-11-13', purpose: 'PE', proceedings: 'Two PWs present, examined. Remaining PWs to be summoned.' }],
  },
  {
    id: 'c10', caseNo: 'EXE/63/2024', type: 'Execution Petition', title: 'Punjab National Bank vs. Satnam Enterprises',
    client: 'Judgment debtor', court: 'Civil Judge (Sr. Div.)', prDate: '2026-10-24', nextDate: '2026-12-23', stage: 'Objections', status: 'Adjourned',
    history: [{ date: '2026-10-24', purpose: 'Objections', proceedings: 'Objections filed. Copy supplied to DH for reply.' }],
  },
  {
    id: 'c11', caseNo: 'CS/903/2021', type: 'Suit for Recovery', title: 'Kapoor Hardware vs. Rajan Builders',
    client: 'Plaintiff', court: 'Civil Judge (Sr. Div.)', prDate: '2026-11-24', nextDate: null, stage: 'Decided', status: 'Disposed',
    history: [{ date: '2026-11-24', purpose: 'Judgment', proceedings: 'Suit decreed with costs. Decree sheet to be prepared.' }],
  },
];
