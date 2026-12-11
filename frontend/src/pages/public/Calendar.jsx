import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight, Download, Info } from 'lucide-react';
import { HOLIDAY_TYPES } from '../../config/constants';
import { site } from '../../config/site';
import { useApi } from '../../lib/api';
import { daysFrom, fmtDate, fmtDay, fmtLong, fmtShort, iso, monthName, parse, today } from '../../lib/dates';
import { useOffice } from '../../lib/office';
import { Async, PageHero } from '../../components/ui';

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const LEGEND_COLORS = { sandstone: 'var(--sandstone)', ink: 'var(--ink-2)', gold: 'var(--gold)', green: 'var(--ok)' };
const typeOf = (t) => HOLIDAY_TYPES[t] || { label: t || 'Holiday', tone: 'ink' };

/** Expands ranged entries (vacations) into one entry per day. */
function byDay(holidays) {
  const map = {};
  for (const h of holidays) {
    const start = parse(h.date);
    const end = parse(h.end || h.date);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const k = iso(d);
      (map[k] ||= []).push(h);
    }
  }
  return map;
}

/** The chosen day: what is listed on it, with the full name (cut short in the grid) and all the dates of a vacation. */
function DayInfo({ date, entries, className }) {
  const d = parse(date);
  return (
    <div className={`cal-info ${className}`} aria-live="polite">
      <h3>{fmtLong(d)}</h3>
      {entries.length > 0 ? (
        <ul>
          {entries.map((h) => (
            <li key={h.id}>
              <strong>{h.name}</strong>
              <span className={`badge badge--${typeOf(h.type).tone} badge--plain`}>{typeOf(h.type).label}</span>
              {h.end && <span>{dateText(h)} · {dayCount(h)} days</span>}
            </li>
          ))}
        </ul>
      ) : <p>{d.getDay() === 0 ? 'Sunday: closed unless notified otherwise.' : 'No holiday is listed for this day.'}</p>}
    </div>
  );
}

export default function Calendar() {
  const t = today();
  const [cursor, setCursor] = useState({ y: t.getFullYear(), m: t.getMonth() });
  const [selected, setSelected] = useState(iso(t));
  const res = useApi('/holidays');
  const holidays = useMemo(() => res.data ?? [], [res.data]);
  const map = useMemo(() => byDay(holidays), [holidays]);

  const cells = useMemo(() => {
    const first = new Date(cursor.y, cursor.m, 1);
    const offset = (first.getDay() + 6) % 7; // Monday first
    const start = new Date(cursor.y, cursor.m, 1 - offset);
    return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  }, [cursor]);

  /** Choose a day. The faded days of the month before or after also open that month. */
  const choose = (d) => { setSelected(iso(d)); setCursor({ y: d.getFullYear(), m: d.getMonth() }); };
  const layoutRef = useRef(null);
  /** A day was tapped: choose it, and scroll only as far as needed to show its details (under the grid on small screens). */
  const pick = (d) => {
    choose(d);
    requestAnimationFrame(() => {
      const infos = [...(layoutRef.current?.querySelectorAll('.cal-info') ?? [])];
      infos.find((el) => el.offsetParent)?.scrollIntoView({ block: 'nearest' }); // the one of the two that is not hidden
    });
  };
  const move = (n) => setCursor(({ y, m }) => { const d = new Date(y, m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  // This month's entries, listed under the grid on phones (where the days only show coloured bars).
  const monthStart = iso(new Date(cursor.y, cursor.m, 1));
  const monthEnd = iso(new Date(cursor.y, cursor.m + 1, 0));
  const inMonth = holidays.filter((h) => h.date <= monthEnd && (h.end || h.date) >= monthStart);

  // The full list opens at the next holiday, not at January (past ones stay above, faded).
  const listRef = useRef(null);
  useEffect(() => {
    const list = listRef.current;
    if (!list || list.scrollHeight <= list.clientHeight) return;
    const next = list.querySelector('li:not(.is-past)');
    if (!next) return;
    const head = list.querySelector('h4')?.offsetHeight ?? 0; // the sticky year heading
    list.scrollTop += next.getBoundingClientRect().top - list.getBoundingClientRect().top - head;
  }, [holidays]);
  const years = [...new Set(holidays.map((h) => h.date.slice(0, 4)))];
  const tIso = iso(t);
  // Printed: this year and later (all years if there are only past ones), one page each.
  const upcomingYears = years.filter((y) => Number(y) >= t.getFullYear());
  const printYears = upcomingYears.length ? upcomingYears : years;

  // While this page is open, printing (the button or Ctrl+P) prints only the holiday list sheet.
  useEffect(() => {
    document.body.classList.add('print-holidays');
    return () => document.body.classList.remove('print-holidays');
  }, []);

  const print = () => {
    const title = document.title;
    document.title = `Holiday list ${printYears.join('-')} - ${site.shortName}`; // the file name when saved as PDF
    window.addEventListener('afterprint', () => { document.title = title; }, { once: true });
    window.print();
  };

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Holiday Calendar' }]}
        eyebrow="Digital holiday calendar"
        title="Court & association holidays"
        lede="Gazetted holidays, court vacations and association events for the district courts at SAS Nagar. Sundays are closed unless notified otherwise."
        aside={<button className="btn btn--light" onClick={print} disabled={!res.data}><Download /> Print / save as PDF</button>}
      />

      <section className="section--tight">
        <div className="wrap">
          <div className="note" style={{ marginBottom: 20 }}>
            <Info /> <span>Indicative list for design. The official list is notified by the Punjab &amp; Haryana High Court and will be published here by the Bar office. Lunar festival dates may shift by a day.</span>
          </div>
          <div className="cal-layout" ref={layoutRef}>
            <div className="card" style={{ overflow: 'hidden' }}>
              <div className="cal-head">
                <h3>{monthName(cursor.y, cursor.m)}</h3>
                <div className="toolbar">
                  <button className="btn btn--sm" onClick={() => choose(t)}>Today</button>
                  <button className="btn btn--icon btn--sm" style={{ width: 34 }} onClick={() => move(-1)} aria-label="Previous month"><ChevronLeft /></button>
                  <button className="btn btn--icon btn--sm" style={{ width: 34 }} onClick={() => move(1)} aria-label="Next month"><ChevronRight /></button>
                </div>
              </div>
              <div className="cal-grid">
                {DOW.map((d) => <div key={d} className="cal-dow">{d}</div>)}
                {cells.map((d) => {
                  const k = iso(d);
                  const evs = map[k] || [];
                  const cls = ['cal-day', 'cal-day--click', d.getMonth() !== cursor.m && 'is-out', d.getDay() === 0 && 'is-sun', k === tIso && 'is-today', k === selected && 'is-selected'].filter(Boolean).join(' ');
                  return (
                    <button key={k} type="button" className={cls} onClick={() => pick(d)} title={evs.map((e) => e.name).join(', ') || undefined}
                      aria-pressed={k === selected} aria-current={k === tIso ? 'date' : undefined} aria-label={[fmtLong(d), ...evs.map((e) => e.name)].join(', ')}>
                      <span className="cal-num">{d.getDate()}</span>
                      {evs.map((e) => <span key={e.id} className={`cal-ev cal-ev--${typeOf(e.type).tone}`}>{e.name}</span>)}
                    </button>
                  );
                })}
              </div>
              {res.data && <DayInfo date={selected} entries={map[selected] ?? []} className="cal-info--below" />}
              {res.data && (
                <ul className="cal-month-list" aria-label={`Holidays in ${monthName(cursor.y, cursor.m)}`}>
                  {inMonth.length ? inMonth.map((h) => (
                    <li key={h.id} className={daysFrom(h.end || h.date) < 0 ? 'is-past' : ''}>
                      <i style={{ background: LEGEND_COLORS[typeOf(h.type).tone] }} />
                      <span className="mono">{fmtShort(h.date)}{h.end ? ` – ${fmtShort(h.end)}` : ` · ${fmtDay(h.date)}`}</span>
                      <span>{h.name}</span>
                    </li>
                  )) : <li className="cal-month-list__none">No holidays this month.</li>}
                </ul>
              )}
              <div className="cal-legend">
                {Object.values(HOLIDAY_TYPES).map((v) => <span key={v.label}><i style={{ background: LEGEND_COLORS[v.tone] }} />{v.label}</span>)}
                <span><i style={{ background: 'var(--night)', borderRadius: '50%' }} />Today</span>
              </div>
            </div>

            <div className="cal-side">
              {res.data && <DayInfo date={selected} entries={map[selected] ?? []} className="card" />}
              <div className="card" style={{ overflow: 'hidden' }}>
                <div className="card__head"><h3>Full list</h3><span className="muted">{res.data ? `${holidays.length} entries` : ''}</span></div>
                <Async state={res}>{() => (holidays.length === 0 ? <div className="empty"><CalendarDays /><p>No holidays have been published yet.</p></div> : (
                <div className="year-list" ref={listRef}>
                  {years.map((y) => (
                    <div key={y}>
                      <h4>{y}</h4>
                      <ul>
                        {holidays.filter((h) => h.date.startsWith(y)).map((h) => (
                          <li key={h.id} className={daysFrom(h.end || h.date) < 0 ? 'is-past' : ''}>
                            <span className="mono">{fmtShort(h.date)}{h.end ? `–${fmtShort(h.end).split(' ')[0]}` : ''}<br />{!h.end && fmtDay(h.date)}</span>
                            <span><strong style={{ fontWeight: 600 }}>{h.name}</strong><br /><span className={`badge badge--${typeOf(h.type).tone} badge--plain`} style={{ marginTop: 4 }}>{typeOf(h.type).label}</span></span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
                ))}</Async>
              </div>
            </div>
          </div>
        </div>
      </section>
      {createPortal(<HolidaySheet holidays={holidays} years={printYears} />, document.body)}
    </>
  );
}

const weekday = (s) => new Intl.DateTimeFormat('en-IN', { weekday: 'long' }).format(parse(s));
const dayCount = (h) => Math.round((parse(h.end) - parse(h.date)) / 86400000) + 1;
const dateText = (h) => {
  if (!h.end) return fmtDate(h.date);
  return `${h.date.slice(0, 4) === h.end.slice(0, 4) ? fmtShort(h.date) : fmtDate(h.date)} – ${fmtDate(h.end)}`;
};

/** The printed holiday list (hidden on screen): letterhead, then a table per year, each on its own page. */
function HolidaySheet({ holidays, years }) {
  const { addressLines, phone, email } = useOffice();
  const printed = fmtDate(iso(today()));
  return (
    <div className="holiday-sheet" aria-hidden="true">
      {years.length === 0 && <p>No holidays have been published yet.</p>}
      {years.map((y) => {
        const rows = holidays.filter((h) => h.date.startsWith(y));
        const counts = Object.entries(HOLIDAY_TYPES)
          .map(([k, v]) => [v.label, rows.filter((h) => h.type === k).length])
          .filter(([, n]) => n);
        return (
          <section key={y} className="holiday-sheet__year">
            <header className="holiday-sheet__head">
              <img src="/logo.svg" alt="" />
              <div>
                <strong>{site.association}</strong>
                <span className="holiday-sheet__pa pa" lang="pa">ਜ਼ਿਲ੍ਹਾ ਬਾਰ ਐਸੋਸੀਏਸ਼ਨ, ਐਸ.ਏ.ਐਸ. ਨਗਰ</span>
                <span>{addressLines.join(', ') || 'S.A.S. Nagar (Mohali), Punjab'}</span>
                {(phone || email) && <span>{[phone && `Phone ${phone}`, email].filter(Boolean).join(' · ')}</span>}
              </div>
            </header>
            <h1>Court &amp; association holidays {y}</h1>
            <p className="holiday-sheet__lede">District courts, SAS Nagar. Sundays are closed unless notified otherwise.</p>
            <table>
              <thead><tr><th>No.</th><th>Date</th><th>Day</th><th>Holiday</th><th>Type</th></tr></thead>
              <tbody>
                {rows.map((h, i) => {
                  const type = typeOf(h.type);
                  return (
                    <tr key={h.id}>
                      <td>{i + 1}</td>
                      <td className="mono">{dateText(h)}</td>
                      <td>{h.end ? `${dayCount(h)} days` : weekday(h.date)}</td>
                      <td>{h.name}</td>
                      <td><i style={{ background: LEGEND_COLORS[type.tone] }} />{type.label}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <footer className="holiday-sheet__foot">
              <span>Total {rows.length} — {counts.map(([label, n]) => `${label}: ${n}`).join(', ')}</span>
              <span>Printed on {printed} · {site.domain}/calendar</span>
            </footer>
          </section>
        );
      })}
    </div>
  );
}
