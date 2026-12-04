// The groups of judicial officers the database starts with — the headings of the official list
// (https://sasnagar.dcourts.gov.in/list-of-judges/), in its order. They are the Group list in
// Admin → Judicial Officers and the headings officers are listed under on the website.
// `npm run db:seed:court-groups` copies them into the CourtGroup table, and from then on the
// table decides (see services/courtGroups.js). Every judicial officer links to one of its rows,
// so if the table is still empty it is filled with these the first time it is needed.
// The demo officers (prisma/seed-data/judicialOfficers.js) use these constants — `"group": GROUP.CJM` —
// so each name is written only here. To add a group: add it here, then `npm run db:seed:court-groups`.
export const GROUP = Object.freeze({
  DISTRICT_SESSIONS_JUDGE: 'District and Sessions Judge',
  ADDL_DISTRICT_SESSIONS_JUDGES: 'Additional District and Sessions Judges',
  NIA_COURT: 'NIA Exclusive Court SAS Nagar (Punjab)',
  SPECIAL_COURT_PC_ACT: 'Special Court (PC Act)',
  CBI_COURTS: 'CBI Courts SAS Nagar(Punjab)',
  FAST_TRACK_POCSO: 'Fast Track Special Court (Rape & POCSO Cases), SAS Nagar',
  FAMILY_COURT: 'Family Court, SAS Nagar',
  INDUSTRIAL_TRIBUNAL: 'Industrial Tribunal',
  CIVIL_JUDGE_SR_DIV: 'Civil Judge (Senior Division)',
  CJM: 'Chief Judicial Magistrate',
  DLSA_SECRETARY: 'Secretary, District Legal Services Authority, SAS Nagar',
  ADDL_CIVIL_JUDGE_SR_DIV: 'Additional Civil Judge (Senior Division)',
  CIVIL_JUDGE_JR_DIV: 'Civil Judge (Junior Division)',
  SUB_DIVISION_DERA_BASSI: 'Sub Division, Dera Bassi',
  SUB_DIVISION_KHARAR: 'Sub Division, Kharar',
});

/** The default groups, in order (the order of GROUP above). */
export const DEFAULT_COURT_GROUPS = Object.values(GROUP);
