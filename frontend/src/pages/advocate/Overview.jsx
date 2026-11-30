import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, BookOpen, CalendarClock, CalendarDays, Gavel, Hourglass, Plus, Scale } from 'lucide-react';
import { useCases, caseStore } from '../../lib/store';
import { holidays } from '../../data/holidays';
import { notices } from '../../data/misc';
import { addDays, daysFrom, fmtDate, fmtLong, iso, relative, today } from '../../lib/dates';
import { AppHead, Stat, StatusBadge, useToast } from '../../components/ui';
import CaseForm from './CaseForm';

export default function Overview() {
  const cases = useCases();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const t = today();

  const live = cases.filter((c) => c.status !== 'Disposed');
  const upcoming = live.filter((c) => c.nextDate && daysFrom(c.nextDate) >= 0).sort((a, b) => a.nextDate.localeCompare(b.nextDate));
  const todayList = upcoming.filter((c) => daysFrom(c.nextDate) === 0);
  const week = upcoming.filter((c) => daysFrom(c.nextDate) < 7);
  const groups = week.reduce((g, c) => ((g[c.nextDate] ||= []).push(c), g), {});
  const days = Array.from({ length: 7 }, (_, i) => addDays(t, i));
  const holSet = new Set(holidays.map((h) => h.date));
  const noDate = live.filter((c) => !c.nextDate).length;

  return (
    <>
      <AppHead
        title="Good morning, Harleen"
        sub={`${fmtLong(t)} · ${todayList.length} ${todayList.length === 1 ? 'hearing' : 'hearings'} today`}
        actions={<>
          <Link to="/diary/cases" className="btn"><BookOpen /> All my cases</Link>
          <button className="btn btn--primary" onClick={() => setAdding(true)}><Plus /> Add case</button>
        </>}
      />

      <div className="grid grid-4" style={{ marginBottom: 20 }}>
        <Stat icon={Gavel} label="Today" value={todayList.length} foot="listed for hearing" />
        <Stat icon={CalendarClock} label="Next 7 days" value={week.length} foot="hearings" />
        <Stat icon={Scale} label="Active cases" value={live.length} foot={`${cases.length - live.length} disposed`} />
        <Stat icon={Hourglass} label="Judgment reserved" value={live.filter((c) => c.status === 'Reserved').length} foot={noDate ? `${noDate} without next date` : 'all have next dates'} />
      </div>

      <div className="split">
        <div className="card">
          <div className="card__head"><h3>This week</h3><Link to="/diary/cases" className="link-arrow">All cases <ArrowRight /></Link></div>
          <div className="week">
            {days.map((d) => {
              const k = iso(d);
              const n = (groups[k] || []).length;
              const cls = ['week__day', daysFrom(k) === 0 && 'is-today', (holSet.has(k) || d.getDay() === 0) && 'is-hol'].filter(Boolean).join(' ');
              return (
                <div className={cls} key={k}>
                  <div className="week__dow">{d.toLocaleString('en-IN', { weekday: 'short' })}</div>
                  <div className="week__num">{d.getDate()}</div>
                  <div className="week__count">{d.getDay() === 0 || holSet.has(k) ? 'Holiday' : n ? `${n} case${n > 1 ? 's' : ''}` : '—'}</div>
                </div>
              );
            })}
          </div>
          {Object.keys(groups).length === 0 && <div className="empty">No hearings in the next seven days.</div>}
          {Object.entries(groups).map(([date, list]) => (
            <div className="hearing-day" key={date}>
              <div className="hearing-day__label"><span><b>{relative(date)}</b> · {fmtDate(date)}</span><span>{list.length}</span></div>
              {list.map((c) => (
                <Link to={`/diary/cases/${c.id}`} className="hearing" key={c.id}>
                  <span className={`hearing__bar hearing__bar--${c.status}`} />
                  <span>
                    <strong>{c.title}</strong>
                    <span className="meta"><span className="mono">{c.caseNo}</span><span>{c.court}</span><span>{c.stage}</span></span>
                  </span>
                  <StatusBadge status={c.status} />
                </Link>
              ))}
            </div>
          ))}
        </div>

        <div className="grid">
          <div className="card sub-card jaali-bg">
            <div className="card__pad">
              <div className="muted" style={{ fontSize: 'var(--fs-xs)', textTransform: 'uppercase', letterSpacing: '0.12em', fontWeight: 600 }}>Subscription</div>
              <h3 style={{ margin: '8px 0 4px', fontSize: 'var(--fs-xl)' }}>Paid till 30 Nov</h3>
              <p className="muted" style={{ fontSize: 'var(--fs-sm)' }}>Monthly plan · next due 1 December</p>
              <Link to="/diary/payments" className="btn btn--primary btn--block">Pay for December</Link>
            </div>
          </div>
          <div className="card">
            <div className="card__head"><h3>Latest notices</h3><Link to="/notices" className="link-arrow">All <ArrowRight /></Link></div>
            <div className="card__pad" style={{ display: 'grid', gap: 16 }}>
              {notices.slice(0, 3).map((n) => (
                <div key={n.id}>
                  <div className="mono muted" style={{ fontSize: 11 }}>{fmtDate(n.date)}</div>
                  <strong style={{ fontSize: 'var(--fs-sm)', fontWeight: 600 }}>{n.title}</strong>
                </div>
              ))}
            </div>
          </div>
          <div className="card">
            <div className="card__head"><h3>Next court holiday</h3><CalendarDays size={18} className="muted" /></div>
            <div className="card__pad">
              {(() => { const h = holidays.find((x) => daysFrom(x.date) > 0); return h ? <><strong style={{ fontWeight: 600 }}>{h.name}</strong><div className="muted" style={{ fontSize: 'var(--fs-sm)' }}>{fmtDate(h.date)} · {relative(h.date)}</div></> : null; })()}
            </div>
          </div>
        </div>
      </div>

      {adding && <CaseForm onClose={() => setAdding(false)} onSave={(c) => { caseStore.upsert(c); setAdding(false); toast('Case added to your diary.'); }} />}
    </>
  );
}
