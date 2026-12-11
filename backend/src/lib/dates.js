// Date helpers. Calendar dates travel as "YYYY-MM-DD" strings and are stored
// as Postgres DATE (UTC midnight in JS). "Today" is always Indian time.
const TZ = 'Asia/Kolkata';

const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
const monthFmt = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Today's date in India, "YYYY-MM-DD". */
export const today = () => dayFmt.format(new Date());

/** "YYYY-MM-DD" → Date (UTC midnight), for DATE columns. */
export const toDate = (s) => (s ? new Date(`${s}T00:00:00.000Z`) : null);

/** Date from a DATE column → "YYYY-MM-DD". */
export const ymd = (d) => (d ? d.toISOString().slice(0, 10) : null);

/** Timestamp → "YYYY-MM-DD HH:mm" in Indian time (activity log, "submitted at"). */
export const istDateTime = (d) => (d ? `${dayFmt.format(d)} ${timeFmt.format(d)}` : null);

export function addDays(s, n) {
  const d = toDate(s);
  d.setUTCDate(d.getUTCDate() + n);
  return ymd(d);
}

export function addYears(s, n) {
  const [y, m, d] = s.split('-');
  return `${Number(y) + n}-${m}-${d}`;
}

export const monthStart = (s) => `${s.slice(0, 7)}-01`;
export function monthEnd(s) {
  const d = toDate(monthStart(s));
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0);
  return ymd(d);
}
export const monthLabel = (s) => monthFmt.format(toDate(s)); // "December 2026"
export const dayLabel = (s) => toDate(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); // "11 Dec 2026"
/** The first day of the month n months after (or before, n < 0) the month of s. */
export function addMonths(s, n) {
  const d = toDate(monthStart(s));
  d.setUTCMonth(d.getUTCMonth() + n);
  return ymd(d);
}
/** Calendar months from the month of a to the month of b, both counted: October to December → 3. */
export const monthsFromTo = (a, b) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7)) + 1;

/** Indian financial year (April–March) containing date s. */
export function financialYear(s) {
  const y = Number(s.slice(0, 4));
  const start = Number(s.slice(5, 7)) >= 4 ? y : y - 1;
  return { start: `${start}-04-01`, end: `${start + 1}-03-31`, label: `${start}–${String(start + 1).slice(-2)}` };
}

/** A real calendar date "YYYY-MM-DD". The round trip rejects days that don't exist: JS turns "2027-02-31" into 3 March. */
export const isDateString = (s) => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = toDate(s);
  return !Number.isNaN(d.getTime()) && ymd(d) === s;
};
