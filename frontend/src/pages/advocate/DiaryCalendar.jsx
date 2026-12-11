import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { ChevronLeft, ChevronRight, Printer } from 'lucide-react';
import { HOLIDAY_TYPES } from '../../config/constants';
import { useApi } from '../../lib/api';
import { fmtDate, fmtLong, iso, monthName, parse, today } from '../../lib/dates';
import { isCourtHoliday } from '../../lib/holidays';
import { AppHead, ErrorState, Loading, StatusBadge } from '../../components/ui';

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const TIP_CASES = 4; // more than this: "+2 more"

/**
 * The tooltip of a day, above its box (`anchor`) or below it when there is no room: the holidays and the cases in
 * full, as the boxes cut long names short. For the mouse and the keyboard; on a touch screen a tap lists the day's cases.
 */
function DayTip({ anchor, date, holidays, cases }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const tip = ref.current;
    const box = anchor.getBoundingClientRect();
    const left = box.left + box.width / 2 - tip.offsetWidth / 2;
    const above = box.top - tip.offsetHeight - 8;
    const edge = anchor.parentElement.getBoundingClientRect().left + 6; // not over the side menu, which is as dark
    tip.style.left = `${Math.max(12, edge, Math.min(left, document.documentElement.clientWidth - tip.offsetWidth - 12))}px`;
    tip.style.top = `${above >= 72 ? above : box.bottom + 8}px`; // 72: clear of the top bar
  });
  return createPortal(
    <div className="cal-tip" id="cal-tip" role="tooltip" ref={ref}>
      <b>{fmtLong(parse(date))}</b>
      {holidays.map((h) => (
        <div key={h.name} className={`cal-tip__row cal-tip__row--${isCourtHoliday(h) ? 'gold' : 'green'}`}>
          <strong>{h.name}</strong>
          <span>{isCourtHoliday(h) ? HOLIDAY_TYPES[h.type]?.label ?? 'Holiday' : 'Association event'}</span>
        </div>
      ))}
      {cases.slice(0, TIP_CASES).map((e) => (
        <div key={e.key} className={`cal-tip__row cal-tip__row--${e.kind}`}>
          <strong>{e.c.title}</strong>
          <span>{e.c.caseNo} · {e.c.court}</span>
          {e.purpose && <span>{e.kind === 'next' ? 'Listed for' : 'Was listed for'}: {e.purpose}</span>}
        </div>
      ))}
      {cases.length > TIP_CASES && <span>+{cases.length - TIP_CASES} more. Click the day to see all.</span>}
      {!cases.length && <span>No hearings on this day.</span>}
    </div>,
    document.body,
  );
}

/** Month view of the advocate's diary: next dates (upcoming) and earlier hearings (history). */
export default function DiaryCalendar() {
  const t = today();
  const [cursor, setCursor] = useState({ y: t.getFullYear(), m: t.getMonth() });
  const [selected, setSelected] = useState(iso(t));
  const month = `${cursor.y}-${String(cursor.m + 1).padStart(2, '0')}`;
  const q = useApi(`/diary/calendar?month=${month}`);
  const data = q.data?.month === month ? q.data : undefined;

  const byDay = useMemo(() => {
    const map = {};
    const add = (date, entry) => (map[date] ||= []).push(entry);
    for (const c of data?.cases || []) {
      if (c.nextDate) add(c.nextDate, { key: `n${c.id}`, c, kind: 'next', purpose: c.stage });
    }
    for (const h of data?.hearings || []) add(h.date, { key: `h${h.id}`, c: h.case, kind: 'past', purpose: h.purpose, note: h.proceedings });
    return map;
  }, [data]);

  const hol = useMemo(() => { // date → its holidays and Association events (a day can have more than one)
    const m = {};
    for (const h of data?.holidays || []) {
      const end = parse(h.end || h.date);
      for (let d = parse(h.date); d <= end; d.setDate(d.getDate() + 1)) (m[iso(d)] ||= []).push(h);
    }
    return m;
  }, [data]);
  const holNames = (k) => (hol[k] || []).map((h) => h.name).join(', ');

  const [tip, setTip] = useState(null); // the day with its tooltip open: { date, anchor }
  const hideTip = () => setTip(null);
  useEffect(hideTip, [cursor]); // another month: the boxes have moved
  useEffect(() => {
    if (!tip) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') hideTip(); };
    const follow = () => setTip((x) => x && { ...x }); // placed again, next to its day
    window.addEventListener('scroll', follow, true);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('scroll', follow, true); window.removeEventListener('keydown', onKey); };
  }, [tip]);

  const cells = useMemo(() => {
    const first = new Date(cursor.y, cursor.m, 1);
    const offset = (first.getDay() + 6) % 7;
    return Array.from({ length: 42 }, (_, i) => new Date(cursor.y, cursor.m, 1 - offset + i));
  }, [cursor]);
  const move = (n) => setCursor(({ y, m }) => { const d = new Date(y, m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const dayList = byDay[selected] || [];
  const monthCount = (data?.cases || []).length;

  return (
    <>
      <AppHead title="My Calendar" sub="Your hearings by date. Tap a day to see the cases listed." actions={<button className="btn" onClick={() => window.print()}><Printer /> Print month</button>} />
      <div className="split">
        <div className="card" style={{ overflow: 'hidden' }}>
          <div className="cal-head">
            <h3>{monthName(cursor.y, cursor.m)} <span className="muted" style={{ fontFamily: 'var(--sans)', fontSize: 'var(--fs-sm)', fontWeight: 500 }}>· {data ? `${monthCount} hearings` : q.error ? 'could not load' : 'loading…'}</span></h3>
            <div className="toolbar">
              <button className="btn btn--sm" onClick={() => { setCursor({ y: t.getFullYear(), m: t.getMonth() }); setSelected(iso(t)); }}>Today</button>
              <button className="btn btn--icon btn--sm" style={{ width: 34 }} onClick={() => move(-1)} aria-label="Previous month"><ChevronLeft /></button>
              <button className="btn btn--icon btn--sm" style={{ width: 34 }} onClick={() => move(1)} aria-label="Next month"><ChevronRight /></button>
            </div>
          </div>
          {q.error && !data && <ErrorState error={q.error} onRetry={q.reload} />}
          <div className="cal-grid">
            {DOW.map((d) => <div key={d} className="cal-dow">{d}</div>)}
            {cells.map((d) => {
              const k = iso(d);
              const evs = byDay[k] || [];
              const next = evs.filter((e) => e.kind === 'next');
              const cls = ['cal-day', 'cal-day--click', d.getMonth() !== cursor.m && 'is-out', d.getDay() === 0 && 'is-sun', k === iso(t) && 'is-today', k === selected && 'is-selected'].filter(Boolean).join(' ');
              const hasTip = data && d.getMonth() === cursor.m; // the faded days belong to a month that is not loaded
              const openTip = (e) => { if (hasTip) setTip({ date: k, anchor: e.currentTarget }); };
              return (
                <button key={k} className={cls}
                  onPointerEnter={(e) => { if (e.pointerType === 'mouse') openTip(e); }} onPointerLeave={hideTip}
                  onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) openTip(e); }} onBlur={hideTip}
                  aria-describedby={tip?.date === k ? 'cal-tip' : undefined}
                  onClick={() => { setSelected(k); if (d.getMonth() !== cursor.m) setCursor({ y: d.getFullYear(), m: d.getMonth() }); }} aria-label={`${fmtDate(k)}: ${next.length} hearings`}>
                  <span className="cal-num">{d.getDate()}</span>
                  {hol[k] && <span className={`cal-ev cal-ev--${hol[k].some(isCourtHoliday) ? 'gold' : 'green'}`}>{holNames(k)}</span>}
                  {next.slice(0, 2).map((e) => <span key={e.key} className="cal-ev cal-ev--sandstone">{e.c.title.split(' vs')[0]}</span>)}
                  {next.length > 2 && <span className="cal-more">+{next.length - 2} more</span>}
                  {evs.length > next.length && next.length === 0 && <span className="cal-dot" />}
                </button>
              );
            })}
          </div>
          <div className="cal-legend">
            <span><i style={{ background: 'var(--sandstone)' }} />Hearing (next date)</span>
            <span><i style={{ background: 'var(--gold)' }} />Holiday</span>
            <span><i style={{ background: 'var(--ok)' }} />Association event</span>
            <span><i style={{ background: 'var(--stone-2)', borderRadius: '50%' }} />Earlier hearing</span>
          </div>
        </div>

        <div className="card" style={{ position: 'sticky', top: 84 }}>
          <div className="card__head"><div><h3>{fmtDate(selected)}</h3><span className="muted">{parse(selected).toLocaleString('en-IN', { weekday: 'long' })}{hol[selected] ? ` · ${holNames(selected)}` : ''}</span></div></div>
          {!data && !q.error ? <Loading /> : dayList.length === 0 ? (
            <div className="empty">No hearings on this day.</div>
          ) : dayList.map((e) => (
            <Link key={e.key} to={`/diary/cases/${e.c.id}`} className="hearing">
              <span className={`hearing__bar hearing__bar--${e.kind === 'next' ? e.c.status : 'Disposed'}`} style={e.kind === 'past' ? { background: 'var(--stone-2)' } : undefined} />
              <span>
                <strong>{e.c.title}</strong>
                <span className="meta"><span className="mono">{e.c.caseNo}</span><span>{e.c.court}</span></span>
                {e.purpose && <span className="meta">{e.kind === 'next' ? `Listed for: ${e.purpose}` : `Was listed for: ${e.purpose}`}</span>}
                {e.note && <span className="meta">{e.note}</span>}
              </span>
              {e.kind === 'next' ? <StatusBadge status={e.c.status} /> : <span className="badge badge--ink badge--plain">Past</span>}
            </Link>
          ))}
        </div>
      </div>
      {tip && data && <DayTip anchor={tip.anchor} date={tip.date} holidays={hol[tip.date] || []} cases={byDay[tip.date] || []} />}
    </>
  );
}
