// SAMPLE DATA — notices, forms, payments and accounts for the design.
import { AGM_DATE, nextLokAdalat } from './association.js';
import { addDays, addMonths, dayMonth, iso, monthYear, today } from './dates.js';

const d = (n) => iso(addDays(today(), n));

export const notices = [
  {
    id: 'r14', no: 'DBA/RES/2026/014', date: d(0), tag: 'Resolution',
    title: `Resolution: members to abstain from work on ${dayMonth(d(1))}`,
    body: `The Executive Committee, in its meeting held today, resolved that members shall abstain from court work on ${dayMonth(d(1))} in solidarity with the demand for additional court rooms. Urgent bail and remand matters are exempted.`,
    sentVia: 'WhatsApp + Website', reach: 646,
  },
  {
    id: 'r13', no: 'DBA/RES/2026/013', date: d(-12), tag: 'Resolution',
    title: 'Resolution: welfare fund contribution revised',
    body: `The General House resolved that the annual welfare fund contribution be revised to ₹500 from 1 January ${Number(d(-12).slice(0, 4)) + 1}. Members above 70 years of age are exempt.`,
    sentVia: 'WhatsApp + Website', reach: 630,
  },
  {
    id: 'n1', no: 'DBA/SAS/2026/048', date: d(-1), tag: 'General Body',
    title: `Annual General Meeting on ${dayMonth(AGM_DATE)}`,
    body: 'The AGM of the Association will be held in the Bar Room at 2:00 pm. Members are requested to clear pending subscription before the meeting to be eligible to vote.',
    sentVia: 'WhatsApp + Website', reach: 642,
  },
  {
    id: 'n2', no: 'DBA/SAS/2026/047', date: d(-4), tag: 'Courts',
    title: 'Revised timings for filing counter',
    body: 'The filing counter in Block B will function from 9:30 am to 4:00 pm with effect from Monday. Urgent matters after 4:00 pm through the duty officer.',
    sentVia: 'WhatsApp + Website', reach: 638,
  },
  {
    id: 'n3', no: 'DBA/SAS/2026/046', date: d(-9), tag: 'Welfare',
    title: 'Medical camp for members and staff',
    body: 'A free health check-up camp will be held near the library on Saturday from 10:00 am. Blood sugar, BP and eye check-up available.',
    sentVia: 'Website', reach: 0,
  },
  {
    id: 'n4', no: 'DBA/SAS/2026/045', date: d(-16), tag: 'Library',
    title: 'New volumes of AIR and PLR received',
    body: 'Current volumes of AIR, PLR and SCC have been added to the library. Members may issue them for chamber use for 48 hours.',
    sentVia: 'WhatsApp', reach: 611,
  },

  {
    id: 'n5', no: 'DBA/SAS/2026/044', date: d(-24), tag: 'Elections',
    title: 'Provisional voter list for 2026–27 displayed',
    body: 'The provisional list of members eligible to vote has been displayed on the notice board outside the Bar office. Objections, if any, may be filed within seven days.',
    sentVia: 'WhatsApp + Website', reach: 604,
  },
  {
    id: 'n6', no: 'DBA/SAS/2026/043', date: d(-31), tag: 'Courts',
    title: `National Lok Adalat on ${dayMonth(nextLokAdalat.date)}`,
    body: `The ${nextLokAdalat.word} National Lok Adalat of ${nextLokAdalat.year} will be held on Saturday, ${dayMonth(nextLokAdalat.date)}. Members may refer matters for settlement to the DLSA, SAS Nagar.`,
    sentVia: 'WhatsApp + Website', reach: 597,
  },
  {
    id: 'n7', no: 'DBA/SAS/2026/042', date: d(-40), tag: 'General Body',
    title: 'No-dues certificate for chamber allotment',
    body: 'Members applying for chamber allotment must collect a no-dues certificate from the Bar office front desk before submitting their application.',
    sentVia: 'Website', reach: 0,
  },
];

// Each form's category must be a name in the FormCategory table (src/config/formCategories.js):
// the demo seed links the form to that row (Form.categoryId).
export const forms = [
  { id: 'f1', name: 'Vakalatnama', category: 'Court filing', size: '84 KB', pages: 1, updated: '2026-07-14' },
  { id: 'f2', name: 'Bail bond & surety bond', category: 'Criminal', size: '112 KB', pages: 2, updated: '2026-07-14' },
  { id: 'f3', name: 'Affidavit (general format)', category: 'Court filing', size: '64 KB', pages: 1, updated: '2026-05-02' },
  { id: 'f4', name: 'Application for certified copy', category: 'Copying agency', size: '71 KB', pages: 1, updated: '2026-03-19' },
  { id: 'f5', name: 'Application for inspection of record', category: 'Copying agency', size: '69 KB', pages: 1, updated: '2026-03-19' },
  { id: 'f6', name: 'Memo of appearance', category: 'Court filing', size: '52 KB', pages: 1, updated: '2026-01-08' },
  { id: 'f7', name: 'DBA membership application', category: 'Association', size: '146 KB', pages: 3, updated: '2026-09-01' },
  { id: 'f8', name: 'Advocates welfare fund claim', category: 'Association', size: '133 KB', pages: 2, updated: '2026-09-01' },
  { id: 'f9', name: 'Change of address / chamber', category: 'Association', size: '58 KB', pages: 1, updated: '2026-09-01' },
  { id: 'f10', name: 'Legal aid application (DLSA)', category: 'Legal aid', size: '97 KB', pages: 2, updated: '2026-04-22' },
  { id: 'f11', name: 'Application u/s 13-B HMA (format)', category: 'Family', size: '121 KB', pages: 4, updated: '2026-06-10' },
  { id: 'f12', name: 'Complaint u/s 138 NI Act (format)', category: 'Criminal', size: '118 KB', pages: 3, updated: '2026-06-10' },
];

// Subscription plans are not sample data: src/config/plans.js, seeded by `npm run db:seed:plans`.

// The demo advocate pays monthly: the last six months, up to this month (newest first).
const MONTHLY = [
  { no: '04417', day: 3, method: 'UPI' },
  { no: '03982', day: 2, method: 'UPI' },
  { no: '03510', day: 4, method: 'Card' },
  { no: '03047', day: 1, method: 'UPI' },
  { no: '02611', day: 6, method: 'Cash (office)' },
  { no: '02198', day: 2, method: 'UPI' },
];
export const myPayments = MONTHLY.map((p, k) => {
  const month = addMonths(iso(today()), -k); // 1st of the month
  const day = k === 0 ? Math.min(p.day, today().getDate()) : p.day; // this month's payment: not after today
  return {
    id: `TXN-${month.slice(2, 4)}-${p.no}`, date: `${month.slice(0, 8)}${String(day).padStart(2, '0')}`,
    period: monthYear(month), amount: 200, method: p.method, status: 'Paid',
  };
});

export const INCOME_HEADS = ['Member subscriptions', 'New admission fee', 'Canteen licence fee', 'Photocopy stall licence', 'Welfare fund contribution', 'Donations'];
export const EXPENSE_HEADS = ['Staff salaries', 'Electricity & water', 'Library & journals', 'Repairs & maintenance', 'Events & meetings', 'Stationery & printing', 'Website, hosting & WhatsApp API'];

// The entries keep their day and month, in the most recent year that is not after
// today, so the accounts always cover the last twelve months.
const notAfterToday = (s) => {
  const t = iso(today());
  const sameYear = `${t.slice(0, 4)}${s.slice(4)}`;
  return sameYear <= t ? sameYear : `${Number(t.slice(0, 4)) - 1}${s.slice(4)}`;
};

export const ledger = [
  ['2026-04-05', 'income', 'Member subscriptions', 'April collections (UPI + office)', 98400, 'UPI/Cash'],
  ['2026-04-10', 'expense', 'Staff salaries', 'Clerk, peon & library attendant — April', 46500, 'Bank transfer'],
  ['2026-04-18', 'income', 'Canteen licence fee', 'Q1 licence fee', 60000, 'Cheque'],
  ['2026-04-25', 'expense', 'Electricity & water', 'Bar room & library — April', 18240, 'Online'],
  ['2026-05-05', 'income', 'Member subscriptions', 'May collections', 101200, 'UPI/Cash'],
  ['2026-05-08', 'expense', 'Library & journals', 'AIR, PLR, SCC annual renewal', 72800, 'Cheque'],
  ['2026-05-10', 'expense', 'Staff salaries', 'Staff salaries — May', 46500, 'Bank transfer'],
  ['2026-05-21', 'income', 'New admission fee', '14 new members', 35000, 'UPI'],
  ['2026-06-05', 'income', 'Member subscriptions', 'June collections', 87600, 'UPI/Cash'],
  ['2026-06-10', 'expense', 'Staff salaries', 'Staff salaries — June', 46500, 'Bank transfer'],
  ['2026-06-17', 'expense', 'Repairs & maintenance', 'Bar room air-conditioners servicing', 24600, 'Cash'],
  ['2026-07-05', 'income', 'Member subscriptions', 'July collections', 104300, 'UPI/Cash'],
  ['2026-07-10', 'expense', 'Staff salaries', 'Staff salaries — July', 46500, 'Bank transfer'],
  ['2026-07-15', 'income', 'Photocopy stall licence', 'Annual licence fee', 48000, 'Cheque'],
  ['2026-07-28', 'expense', 'Website, hosting & WhatsApp API', 'Domain ₹2,000 + hosting ₹8,000 + WhatsApp API ₹12,000', 22000, 'Online'],
  ['2026-08-05', 'income', 'Member subscriptions', 'August collections', 99800, 'UPI/Cash'],
  ['2026-08-10', 'expense', 'Staff salaries', 'Staff salaries — August', 46500, 'Bank transfer'],
  ['2026-08-15', 'expense', 'Events & meetings', 'Independence Day function', 31400, 'Cash'],
  ['2026-09-05', 'income', 'Member subscriptions', 'September collections', 102600, 'UPI/Cash'],
  ['2026-09-10', 'expense', 'Staff salaries', 'Staff salaries — September', 46500, 'Bank transfer'],
  ['2026-09-19', 'income', 'Welfare fund contribution', 'Welfare stamps — September', 41250, 'Cash'],
  ['2026-10-05', 'income', 'Member subscriptions', 'October collections', 105100, 'UPI/Cash'],
  ['2026-10-10', 'expense', 'Staff salaries', 'Staff salaries — October', 46500, 'Bank transfer'],
  ['2026-10-14', 'income', 'Canteen licence fee', 'Q3 licence fee', 60000, 'Cheque'],
  ['2026-10-30', 'expense', 'Events & meetings', 'Diwali milan', 58200, 'Bank transfer'],
  ['2026-11-04', 'income', 'Member subscriptions', 'November collections (to date)', 91700, 'UPI/Cash'],
  ['2026-11-10', 'expense', 'Staff salaries', 'Staff salaries — November', 46500, 'Bank transfer'],
  ['2026-11-18', 'expense', 'Stationery & printing', 'Voter list & AGM notices', 8900, 'Cash'],
  ['2026-11-21', 'income', 'Donations', 'Library donation by senior member', 25000, 'Cheque'],
]
  .map(([date, ...rest]) => [notAfterToday(date), ...rest])
  .sort((a, b) => a[0].localeCompare(b[0]))
  .map(([date, kind, head, particulars, amount, mode], i) => ({
    id: `L${String(i + 1).padStart(3, '0')}`, date, kind, head, particulars, amount, mode,
    voucher: `${kind === 'income' ? 'R' : 'V'}-${String(100 + i)}`,
  }));
