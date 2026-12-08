// Small date helpers. Dates are handled as local 'YYYY-MM-DD' strings
// so they match what a <input type="date"> and the API will exchange.

/**
 * The day the sample data is written for: 3 December 2026, the same as the design site
 * (dbasasnagar.vercel.app). Every sample date is fixed — "yesterday" in the samples is
 * 2 December 2026 — so the seed gives the same dates whatever day it is run.
 */
export const SAMPLE_DAY = '2026-12-03';

export const today = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

export const iso = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const parse = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

/** 'YYYY-MM-DD HH:MM' (local time), `minutes` before now. */
export const minutesAgo = (minutes) => {
  const t = new Date(Date.now() - minutes * 60_000);
  return `${iso(t)} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
};

/** The 1st of the month `n` months from the month of `s` (an ISO date). */
export const addMonths = (s, n) => {
  const x = parse(s);
  return iso(new Date(x.getFullYear(), x.getMonth() + n, 1));
};

/** The most recent day/month (month 1–12) before today, e.g. lastOn(8, 15) = last Independence Day. */
export const lastOn = (month, day) => {
  const t = today();
  const thisYear = new Date(t.getFullYear(), month - 1, day);
  return iso(thisYear < t ? thisYear : new Date(t.getFullYear() - 1, month - 1, day));
};

/** The second Saturday of a month (month 1–12). */
export const secondSaturday = (year, month) => {
  const firstDay = new Date(year, month - 1, 1).getDay(); // 0 = Sunday … 6 = Saturday
  return iso(new Date(year, month - 1, 1 + ((6 - firstDay + 7) % 7) + 7));
};

const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** 'nov-2026' — as in a sheet name like income-nov-2026.xlsx. */
export const monYear = (s) => `${MON[Number(s.slice(5, 7)) - 1]}-${s.slice(0, 4)}`;

/** Days from today to an ISO date (negative = past). */
export const daysFrom = (s) => Math.round((parse(s) - today()) / 86400000);

const fmt = (opts) => new Intl.DateTimeFormat('en-IN', opts);
export const fmtDate = (s) => (s ? fmt({ day: '2-digit', month: 'short', year: 'numeric' }).format(parse(s)) : '—');
export const fmtShort = (s) => fmt({ day: '2-digit', month: 'short' }).format(parse(s));
export const fmtDay = (s) => fmt({ weekday: 'short' }).format(parse(s));
export const fmtLong = (d) => fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
export const monthName = (y, m) => fmt({ month: 'long', year: 'numeric' }).format(new Date(y, m, 1));
export const dayMonth = (s) => fmt({ day: 'numeric', month: 'long' }).format(parse(s)); // '19 December'
export const monthOnly = (s) => fmt({ month: 'long' }).format(parse(s)); // 'December'
export const monthYear = (s) => fmt({ month: 'long', year: 'numeric' }).format(parse(s)); // 'December 2026'

export const relative = (s) => {
  const n = daysFrom(s);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  if (n > 1 && n < 7) return `In ${n} days`;
  if (n < 0) return `${-n} days ago`;
  return fmtShort(s);
};

export const inr = (n) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
