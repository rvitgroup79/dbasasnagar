// "Pay from … up to": the months to pay for with the monthly fee, and what they cost. Used on the renewal
// page, the e-Diary's Subscription page and for payments at the Bar office.
// The server says which months can be paid for (backend services/payments.js monthsToPay), as "2026-12":
// first = the first one not paid yet, current = this month, last = the furthest ahead.
import { Info } from 'lucide-react';
import { fmtDate, inr, iso, monthName } from '../lib/dates';

const split = (ym) => ym.split('-').map(Number);
const addMonths = (ym, n) => { const [y, m] = split(ym); return iso(new Date(y, m - 1 + n, 1)).slice(0, 7); };
const monthsBetween = (a, b) => Array.from({ length: countMonths(a, b) }, (_, i) => addMonths(a, i));
const monthLabel = (ym) => { const [y, m] = split(ym); return monthName(y, m - 1); };
const monthEnd = (ym) => { const [y, m] = split(ym); return iso(new Date(y, m, 0)); };
const later = (a, b) => (a > b ? a : b);

export const countMonths = (a, b) => { const [y1, m1] = split(a); const [y2, m2] = split(b); return (y2 - y1) * 12 + m2 - m1 + 1; };
export const rangeLabel = (a, b) => (a === b ? monthLabel(a) : `${monthLabel(a)} – ${monthLabel(b)}`);

/** What is chosen at first: every month that is due, up to this month. Paid up already: the next month. */
export const monthsDue = ({ first, current }) => ({ from: first, to: later(first, current) });

/** `id`: starts the ids of the fields. */
export default function MonthsPicker({ id, months: { first, current, last }, fee, from, to, onChange }) {
  const start = later(first, current);
  const lines = [
    from < current && ['Previous dues', from, addMonths(current, -1)],
    from <= current && ['This month', current, current],
    to > current && ['Months ahead', later(from, addMonths(current, 1)), to],
  ].filter(Boolean);
  const total = countMonths(from, to);
  return (
    <div className="pay-months">
      <div className="form-grid">
        <div className="field">
          <label htmlFor={`${id}-from`}>Pay from</label>
          <select id={`${id}-from`} className="select" value={from} onChange={(e) => onChange({ from: e.target.value, to })}>
            {monthsBetween(first, start).map((m) => <option key={m} value={m}>{monthLabel(m)}{m < current ? ' (due)' : ''}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-to`}>Pay up to</label>
          <select id={`${id}-to`} className="select" value={to} onChange={(e) => onChange({ from, to: e.target.value })}>
            {monthsBetween(start, last).map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
        </div>
      </div>
      <dl className="pay-sum" aria-live="polite">
        {lines.map(([label, a, b]) => (
          <div key={label}><dt><b>{label}</b> {rangeLabel(a, b)}</dt><dd>{countMonths(a, b)} × {inr(fee)} = <b>{inr(countMonths(a, b) * fee)}</b></dd></div>
        ))}
        <div className="pay-sum__total"><dt><b>Total</b> {total} {total === 1 ? 'month' : 'months'}, paid till {fmtDate(monthEnd(to))}</dt><dd><b>{inr(total * fee)}</b></dd></div>
      </dl>
      {from > first && <div className="note"><Info /><span>{rangeLabel(first, addMonths(from, -1))} {countMonths(first, from) > 2 ? 'are' : 'is'} not included and will stay due.</span></div>}
    </div>
  );
}
