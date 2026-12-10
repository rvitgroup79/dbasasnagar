import { useState } from 'react';
import { Link } from 'react-router';
import { AlertTriangle, ArrowRight, BookOpen, CalendarClock, CalendarDays, Gavel, Hourglass, Plus, Scale } from 'lucide-react';
import { qs, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { addDays, daysFrom, fmtDate, fmtLong, iso, parse, relative, today } from '../../lib/dates';
import { plainName } from '../../lib/format';
import FollowChannel from '../../components/FollowChannel';
import { AppHead, Async, ErrorState, Loading, Stat, StatusBadge, useToast } from '../../components/ui';
import CaseForm from './CaseForm';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export default function Overview() {
  const toast = useToast();
  const { user } = useAuth();
  const [adding, setAdding] = useState(false);
  const t = today();

  const overviewQ = useApi('/diary/overview');
  const weekQ = useApi(`/diary/cases${qs({ from: iso(t), to: iso(addDays(t, 6)) })}`);
  // A Bar office login without an enrolment no. (e.g. the super admin) has no subscription.
  const officeOnly = Boolean(user?.isAdmin && !user?.enrolment);
  const payQ = useApi(officeOnly ? null : '/payments/mine');
  const noticesQ = useApi('/notices?pageSize=3');
  const siteQ = useApi('/settings/public'); // the WhatsApp Channel's link
  const holidaysQ = useApi('/holidays?upcoming=10');
  const refresh = () => { overviewQ.reload(); weekQ.reload(); };

  const counts = overviewQ.data?.counts || {};
  const overdue = overviewQ.data?.overdue || [];
  const week = (weekQ.data || []).filter((c) => c.status !== 'Disposed');
  const groups = week.reduce((g, c) => ((g[c.nextDate] ||= []).push(c), g), {});
  const days = Array.from({ length: 7 }, (_, i) => addDays(t, i));
  const holidays = holidaysQ.data || [];
  const holSet = new Set();
  for (const h of holidays) {
    const end = parse(h.end || h.date);
    for (let d = parse(h.date); d <= end; d.setDate(d.getDate() + 1)) holSet.add(iso(d));
  }
  const live = (counts.total ?? 0) - (counts.disposed ?? 0);
  const todayCount = counts.today ?? 0;
  const firstName = plainName(user?.name).split(' ')[0]; // "Ranjodh Singh Adv" → "Ranjodh"
  const pay = payQ.data;
  const nextHoliday = holidays.find((x) => daysFrom(x.end || x.date) > 0);
  const noticeItems = noticesQ.data?.items || noticesQ.data || [];

  return (
    <>
      <AppHead
        title={`${greeting()}${firstName ? `, ${firstName}` : ''}`}
        sub={`${fmtLong(t)} · ${overviewQ.data ? `${todayCount} ${todayCount === 1 ? 'hearing' : 'hearings'} today` : 'loading your diary…'}`}
        actions={<>
          <Link to="/diary/cases" className="btn"><BookOpen /> All my cases</Link>
          <button className="btn btn--primary" onClick={() => setAdding(true)}><Plus /> Add case</button>
        </>}
      />

      <div className="grid grid-4 grid-4--counts" style={{ marginBottom: 20 }}>
        <Stat icon={Gavel} label="Today" value={overviewQ.data ? todayCount : '…'} foot="listed for hearing" />
        <Stat icon={CalendarClock} label="Next 7 days" value={overviewQ.data ? counts.thisWeek ?? 0 : '…'} foot="hearings" />
        <Stat icon={Scale} label="Active cases" value={overviewQ.data ? live : '…'} foot={`${counts.disposed ?? 0} disposed`} />
        <Stat icon={Hourglass} label="Judgment reserved" value={overviewQ.data ? counts.reserved ?? 0 : '…'} foot={counts.noNextDate ? `${counts.noNextDate} without next date` : 'all have next dates'} />
      </div>
      {overviewQ.error && !overviewQ.data && <div className="card" style={{ marginBottom: 20 }}><ErrorState error={overviewQ.error} onRetry={overviewQ.reload} /></div>}

      {overdue.length > 0 && (
        <div className="card" style={{ marginBottom: 20 }}>
          <div className="card__head"><h3><AlertTriangle size={18} style={{ verticalAlign: '-3px', color: 'var(--sandstone)' }} /> Next date not updated</h3><span className="muted">{overdue.length} {overdue.length === 1 ? 'case' : 'cases'}</span></div>
          {overdue.map((c) => (
            <Link to={`/diary/cases/${c.id}`} className="hearing" key={c.id}>
              <span className={`hearing__bar hearing__bar--${c.status}`} />
              <span>
                <strong>{c.title}</strong>
                <span className="meta"><span className="mono">{c.caseNo}</span><span>{c.court}</span><span>was listed {fmtDate(c.nextDate)}</span></span>
              </span>
              <StatusBadge status={c.status} />
            </Link>
          ))}
        </div>
      )}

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
          {weekQ.error && !weekQ.data ? <ErrorState error={weekQ.error} onRetry={weekQ.reload} />
            : !weekQ.data ? <Loading />
            : Object.keys(groups).length === 0 && <div className="empty">No hearings in the next seven days.</div>}
          {Object.entries(groups).map(([date, list]) => (
            <div className="hearing-day" key={date}>
              <div className="hearing-day__label"><span><b>{relative(date)}</b> · {fmtDate(date)}</span><span>{list.length}</span></div>
              {list.map((c) => (
                <Link to={`/diary/cases/${c.id}`} className="hearing" key={c.id}>
                  <span className={`hearing__bar hearing__bar--${c.status}`} />
                  <span>
                    <strong>{c.title}</strong>
                    <span className="meta"><span className="mono">{c.caseNo}</span><span>{c.court}</span>{c.stage && <span>{c.stage}</span>}</span>
                  </span>
                  <StatusBadge status={c.status} />
                </Link>
              ))}
            </div>
          ))}
        </div>

        <div className="grid">
          {!officeOnly && <div className="card sub-card jaali-bg">
            <div className="card__pad">
              <div className="muted" style={{ fontSize: 'var(--fs-xs)', textTransform: 'uppercase', letterSpacing: '0.12em', fontWeight: 600 }}>Subscription</div>
              {payQ.error && !pay ? <p className="muted" style={{ fontSize: 'var(--fs-sm)' }}>Could not load your subscription.</p>
                : !pay ? <Loading inline />
                : pay.lifeMember ? <> {/* life members pay no monthly subscription */}
                  <h3 style={{ margin: '8px 0 4px', fontSize: 'var(--fs-xl)' }}>Life member</h3>
                  <p className="muted" style={{ fontSize: 'var(--fs-sm)' }}>No subscription is due.</p>
                </>
                : <>
                  <h3 style={{ margin: '8px 0 4px', fontSize: 'var(--fs-xl)' }}>{pay.paidUntil ? `Paid till ${fmtDate(pay.paidUntil).replace(/ \d{4}$/, '')}` : 'No subscription paid yet'}</h3>
                  <p className="muted" style={{ fontSize: 'var(--fs-sm)' }}>
                    {pay.duesPending || !pay.paidUntil ? 'Dues pending' : `Next due ${fmtDate(iso(addDays(parse(pay.paidUntil), 1)))}`}
                    {pay.payments.some((x) => x.statusCode === 'SUBMITTED') && ' · payment awaiting verification'}
                  </p>
                </>}
              {!pay?.lifeMember && <Link to="/diary/payments" className="btn btn--primary btn--block">{pay?.duesPending ? `Pay for ${new Date().toLocaleString('en-IN', { month: 'long' })}` : 'Pay subscription'}</Link>}
            </div>
          </div>}
          <div className="card">
            <div className="card__head"><h3>Latest notices</h3><Link to="/notices" className="link-arrow">All <ArrowRight /></Link></div>
            <Async state={noticesQ}>{() => (
              <div className="card__pad" style={{ display: 'grid', gap: 16 }}>
                {noticeItems.length === 0 && <span className="muted">No notices yet.</span>}
                {noticeItems.slice(0, 3).map((n) => (
                  <Link to={`/notices/${n.id}`} key={n.id} style={{ color: 'inherit' }}>
                    <div className="mono muted" style={{ fontSize: 11 }}>{fmtDate(n.date)}</div>
                    <strong style={{ fontSize: 'var(--fs-sm)', fontWeight: 600 }}>{n.title}</strong>
                  </Link>
                ))}
              </div>
            )}</Async>
          </div>
          <FollowChannel url={siteQ.data?.channelUrl} />
          <div className="card">
            <div className="card__head"><h3>Next court holiday</h3><CalendarDays size={18} className="muted" /></div>
            <Async state={holidaysQ}>{() => (
              <div className="card__pad">
                {nextHoliday
                  ? <><strong style={{ fontWeight: 600 }}>{nextHoliday.name}</strong><div className="muted" style={{ fontSize: 'var(--fs-sm)' }}>{fmtDate(nextHoliday.date)}{nextHoliday.end ? ` – ${fmtDate(nextHoliday.end)}` : ''} · {relative(nextHoliday.date)}</div></>
                  : <span className="muted">No holidays announced yet.</span>}
              </div>
            )}</Async>
          </div>
        </div>
      </div>

      {adding && <CaseForm onClose={() => setAdding(false)} onSave={() => { setAdding(false); toast('Case added to your diary.'); refresh(); }} />}
    </>
  );
}
