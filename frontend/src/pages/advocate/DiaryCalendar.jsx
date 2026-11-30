import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ChevronLeft, ChevronRight, Printer } from 'lucide-react';
import { useCases } from '../../lib/store';
import { holidays } from '../../data/holidays';
import { fmtDate, iso, monthName, parse, today } from '../../lib/dates';
import { AppHead, StatusBadge } from '../../components/ui';

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Month view of the advocate's diary: next dates (upcoming) and earlier hearings (history). */
export default function DiaryCalendar() {
  const cases = useCases();
  const t = today();
  const [cursor, setCursor] = useState({ y: t.getFullYear(), m: t.getMonth() });
  const [selected, setSelected] = useState(iso(t));

  const byDay = useMemo(() => {
    const map = {};
    const add = (date, entry) => (map[date] ||= []).push(entry);
    for (const c of cases) {
      if (c.nextDate) add(c.nextDate, { c, kind: 'next', purpose: c.stage });
      for (const h of c.history) add(h.date, { c, kind: 'past', purpose: h.purpose, note: h.proceedings });
    }
    return map;
  }, [cases]);

  const hol = useMemo(() => {
    const m = {};
    for (const h of holidays) {
      const end = parse(h.end || h.date);
      for (let d = parse(h.date); d <= end; d.setDate(d.getDate() + 1)) m[iso(d)] = h.name;
    }
    return m;
  }, []);

  const cells = useMemo(() => {
    const first = new Date(cursor.y, cursor.m, 1);
    const offset = (first.getDay() + 6) % 7;
    return Array.from({ length: 42 }, (_, i) => new Date(cursor.y, cursor.m, 1 - offset + i));
  }, [cursor]);
  const move = (n) => setCursor(({ y, m }) => { const d = new Date(y, m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const dayList = byDay[selected] || [];
  const monthCount = Object.entries(byDay).filter(([k, v]) => k.startsWith(`${cursor.y}-${String(cursor.m + 1).padStart(2, '0')}`) && v.some((e) => e.kind === 'next')).reduce((s, [, v]) => s + v.filter((e) => e.kind === 'next').length, 0);

  return (
    <>
      <AppHead title="My Calendar" sub="Your hearings by date. Tap a day to see the cases listed." actions={<button className="btn" onClick={() => window.print()}><Printer /> Print month</button>} />
      <div className="split">
        <div className="card" style={{ overflow: 'hidden' }}>
          <div className="cal-head">
            <h3>{monthName(cursor.y, cursor.m)} <span className="muted" style={{ fontFamily: 'var(--sans)', fontSize: 'var(--fs-sm)', fontWeight: 500 }}>· {monthCount} hearings</span></h3>
            <div className="toolbar">
              <button className="btn btn--sm" onClick={() => { setCursor({ y: t.getFullYear(), m: t.getMonth() }); setSelected(iso(t)); }}>Today</button>
              <button className="btn btn--icon btn--sm" style={{ width: 34 }} onClick={() => move(-1)} aria-label="Previous month"><ChevronLeft /></button>
              <button className="btn btn--icon btn--sm" style={{ width: 34 }} onClick={() => move(1)} aria-label="Next month"><ChevronRight /></button>
            </div>
          </div>
          <div className="cal-grid">
            {DOW.map((d) => <div key={d} className="cal-dow">{d}</div>)}
            {cells.map((d) => {
              const k = iso(d);
              const evs = byDay[k] || [];
              const next = evs.filter((e) => e.kind === 'next');
              const cls = ['cal-day', 'cal-day--click', d.getMonth() !== cursor.m && 'is-out', d.getDay() === 0 && 'is-sun', k === iso(t) && 'is-today', k === selected && 'is-selected'].filter(Boolean).join(' ');
              return (
                <button key={k} className={cls} onClick={() => setSelected(k)} aria-label={`${fmtDate(k)}: ${next.length} hearings`}>
                  <span className="cal-num">{d.getDate()}</span>
                  {hol[k] && <span className="cal-ev cal-ev--gold">{hol[k]}</span>}
                  {next.slice(0, 2).map((e) => <span key={e.c.id} className="cal-ev cal-ev--sandstone">{e.c.title.split(' vs')[0]}</span>)}
                  {next.length > 2 && <span className="cal-more">+{next.length - 2} more</span>}
                  {evs.length > next.length && next.length === 0 && <span className="cal-dot" title="Earlier hearing" />}
                </button>
              );
            })}
          </div>
          <div className="cal-legend">
            <span><i style={{ background: 'var(--sandstone)' }} />Hearing (next date)</span>
            <span><i style={{ background: 'var(--gold)' }} />Holiday</span>
            <span><i style={{ background: 'var(--stone-2)', borderRadius: '50%' }} />Earlier hearing</span>
          </div>
        </div>

        <div className="card" style={{ position: 'sticky', top: 84 }}>
          <div className="card__head"><div><h3>{fmtDate(selected)}</h3><span className="muted">{parse(selected).toLocaleString('en-IN', { weekday: 'long' })}{hol[selected] ? ` · ${hol[selected]}` : ''}</span></div></div>
          {dayList.length === 0 ? (
            <div className="empty">No hearings on this day.</div>
          ) : dayList.map((e) => (
            <Link key={e.c.id + e.kind} to={`/diary/cases/${e.c.id}`} className="hearing">
              <span className={`hearing__bar hearing__bar--${e.kind === 'next' ? e.c.status : 'Disposed'}`} style={e.kind === 'past' ? { background: 'var(--stone-2)' } : undefined} />
              <span>
                <strong>{e.c.title}</strong>
                <span className="meta"><span className="mono">{e.c.caseNo}</span><span>{e.c.court}</span></span>
                <span className="meta">{e.kind === 'next' ? `Listed for: ${e.purpose}` : `Was listed for: ${e.purpose}`}</span>
              </span>
              {e.kind === 'next' ? <StatusBadge status={e.c.status} /> : <span className="badge badge--ink badge--plain">Past</span>}
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}
