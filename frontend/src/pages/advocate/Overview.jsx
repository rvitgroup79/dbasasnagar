import { useState } from 'react';
import { Link } from 'react-router';
import { AlertTriangle, ArrowRight, BookOpen, CalendarClock, CalendarDays, ChevronLeft, ChevronRight, Gavel, Hourglass, Plus, Scale } from 'lucide-react';
import { useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { addDays, daysFrom, fmtDate, fmtDay, fmtLong, fmtShort, iso, parse, relative, today } from '../../lib/dates';
import { plainName } from '../../lib/format';
import { isCourtHoliday } from '../../lib/holidays';
import { subscriptionState } from '../../lib/subscription';
import FollowChannel from '../../components/FollowChannel';
import { AppHead, Async, ErrorState, Loading, Stat, StatusBadge, useToast } from '../../components/ui';
import CaseForm from './CaseForm';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

/** Seven days of the diary from `start`: the cases listed and the court holidays, by date. Made from the same months as My Calendar. */
function useWeek(start) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const from = iso(days[0]);
  const to = iso(days[6]);
  const months = [...new Set([from.slice(0, 7), to.slice(0, 7)])]; // two when the week runs into the next month
  const first = useApi(`/diary/calendar?month=${months[0]}`);
  const second = useApi(months[1] ? `/diary/calendar?month=${months[1]}` : null);
  const queries = months[1] ? [first, second] : [first];
  const loaded = queries.map((q) => q.data).filter((m) => months.includes(m?.month)); // not the month shown before
  const cases = {}; // date → [{ id, c, purpose, past }]
  const add = (date, entry) => { if (date >= from && date <= to) (cases[date] ||= []).push(entry); };
  const holidays = new Set();
  for (const m of loaded) {
    for (const c of m.cases) if (c.status !== 'Disposed') add(c.nextDate, { id: c.id, c, purpose: c.stage });
    // Earlier hearings, from the case history: for the weeks before today.
    for (const h of m.hearings) if (!cases[h.date]?.some((e) => e.id === h.case.id)) add(h.date, { id: h.case.id, c: h.case, purpose: h.purpose, past: true });
    for (const h of m.holidays.filter(isCourtHoliday)) {
      const end = h.end || h.date;
      for (let d = parse(h.date); iso(d) <= end; d = addDays(d, 1)) holidays.add(iso(d));
    }
  }
  for (const list of Object.values(cases)) list.sort((a, b) => a.c.court.localeCompare(b.c.court));
  return {
    days, from, to, cases, holidays,
    ready: loaded.length === months.length,
    error: queries.find((q) => q.error)?.error,
    reload: () => { first.reload(); second.reload(); },
  };
}

export default function Overview() {
  const toast = useToast();
  const { user } = useAuth();
  const [adding, setAdding] = useState(false);
  const t = today();

  const overviewQ = useApi('/diary/overview');
  const [weeks, setWeeks] = useState(0); // how many weeks the arrows have moved from today
  const week = useWeek(addDays(t, weeks * 7));
  const [day, setDay] = useState(null); // the day chosen in the strip: the list shows only its cases; null: all seven days
  const showWeek = (n) => { setWeeks(n); setDay(null); };
  // A Bar office login without an enrolment no. (e.g. the super admin) has no subscription.
  const officeOnly = Boolean(user?.isAdmin && !user?.enrolment);
  const payQ = useApi(officeOnly ? null : '/payments/mine');
  const noticesQ = useApi('/notices?pageSize=3');
  const siteQ = useApi('/settings/public'); // the WhatsApp Channel's link
  const holidaysQ = useApi('/holidays?upcoming=10');
  const refresh = () => { overviewQ.reload(); week.reload(); };

  const counts = overviewQ.data?.counts || {};
  const overdue = overviewQ.data?.overdue || [];
  const listed = Object.entries(week.cases).filter(([date]) => !day || date === day).sort(([a], [b]) => a.localeCompare(b));
  const live = (counts.total ?? 0) - (counts.disposed ?? 0);
  const todayCount = counts.today ?? 0;
  const firstName = plainName(user?.name).split(' ')[0]; // "Ranjodh Singh Adv" → "Ranjodh"
  const pay = payQ.data;
  const sub = pay && subscriptionState(pay);
  const nextHoliday = (holidaysQ.data || []).find((x) => isCourtHoliday(x) && daysFrom(x.end || x.date) > 0);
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
          <div className="card__head">
            <h3 aria-live="polite">{weeks === 0 ? 'This week' : `${fmtShort(week.from)} – ${fmtDate(week.to)}`}</h3>
            <div className="toolbar">
              {day && <button type="button" className="btn btn--sm" onClick={() => setDay(null)}>Show all 7 days</button>}
              {weeks !== 0 && <button type="button" className="btn btn--sm" onClick={() => showWeek(0)}>Today</button>}
              <Link to="/diary/cases" className="link-arrow">All cases <ArrowRight /></Link>
            </div>
          </div>
          <div className="week-nav">
            <button type="button" className="week-nav__btn" onClick={() => showWeek(weeks - 1)} title="Previous week"><ChevronLeft /><span>Previous week</span></button>
            <div className="week">
              {week.days.map((d) => {
                const k = iso(d);
                const n = (week.cases[k] || []).length;
                const holiday = d.getDay() === 0 || week.holidays.has(k);
                const isToday = daysFrom(k) === 0;
                const text = n ? `${n} case${n > 1 ? 's' : ''}` : holiday ? 'Holiday' : week.ready ? '—' : '…';
                return (
                  <button type="button" className={['week__day', isToday && 'is-today', holiday && 'is-hol', k === day && 'is-selected'].filter(Boolean).join(' ')} key={k}
                    onClick={() => setDay(k === day ? null : k)} aria-pressed={k === day} aria-current={isToday ? 'date' : undefined} aria-label={`${fmtLong(d)}: ${[n ? text : 'no hearings', holiday && 'holiday'].filter(Boolean).join(', ')}`}>
                    <div className="week__dow">{d.toLocaleString('en-IN', { weekday: 'short' })}</div>
                    <div className="week__num">{d.getDate()}</div>
                    <div className="week__count">{text}</div>
                  </button>
                );
              })}
            </div>
            <button type="button" className="week-nav__btn" onClick={() => showWeek(weeks + 1)} title="Next week"><span>Next week</span><ChevronRight /></button>
          </div>
          {!week.ready ? (week.error ? <ErrorState error={week.error} onRetry={week.reload} /> : <Loading />)
            : listed.length === 0 && <div className="empty" role="status">{day ? `No hearings on ${fmtDay(day)}, ${fmtDate(day)}.` : weeks === 0 ? 'No hearings in the next seven days.' : 'No hearings in these seven days.'}</div>}
          {week.ready && listed.map(([date, list]) => (
            <div className="hearing-day" key={date}>
              <div className="hearing-day__label"><span><b>{daysFrom(date) < 7 ? relative(date) : fmtDay(date)}</b> · {fmtDate(date)}</span><span>{list.length}</span></div>
              {list.map(({ id, c, purpose, past }) => (
                <Link to={`/diary/cases/${id}`} className="hearing" key={id}>
                  <span className={`hearing__bar hearing__bar--${c.status}`} style={past ? { background: 'var(--stone-2)' } : undefined} />
                  <span>
                    <strong>{c.title}</strong>
                    <span className="meta"><span className="mono">{c.caseNo}</span><span>{c.court}</span>{purpose && <span>{purpose}</span>}</span>
                  </span>
                  {past ? <span className="badge badge--ink badge--plain">Past</span> : <StatusBadge status={c.status} />}
                </Link>
              ))}
            </div>
          ))}
        </div>

        <div className="grid">
          {!officeOnly && <div className="card sub-card jaali-bg">
            <div className="card__pad">
              <div className="sub-card__top">
                <span className="muted">Subscription</span>
                {sub && <span className={`badge badge--${sub.tone}`}>{sub.tag}</span>}
              </div>
              {payQ.error && !pay ? <p className="muted" style={{ fontSize: 'var(--fs-sm)' }}>Could not load your subscription.</p>
                : !pay ? <Loading inline />
                : pay.lifeMember ? <> {/* life members pay no monthly subscription */}
                  <h3 style={{ margin: '8px 0 4px', fontSize: 'var(--fs-xl)' }}>Life member</h3>
                  <p className="muted" style={{ fontSize: 'var(--fs-sm)' }}>No subscription is due.</p>
                </>
                : <>
                  <h3 style={{ margin: '8px 0 4px', fontSize: 'var(--fs-xl)' }}>{pay.paidUntil ? `Paid till ${fmtDate(pay.paidUntil).replace(/ \d{4}$/, '')}` : 'No subscription paid yet'}</h3>
                  <p className="muted" style={{ fontSize: 'var(--fs-sm)' }}>
                    {pay.duesPending ? 'Dues pending' : `Next due ${fmtDate(iso(addDays(parse(pay.paidUntil), 1)))}`}
                    {pay.payments.some((x) => x.statusCode === 'SUBMITTED') && ' · payment awaiting verification'}
                  </p>
                </>}
              {sub?.canPay && <Link to="/diary/payments" className="btn btn--primary btn--block">Pay subscription</Link>}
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
                  ? <><strong style={{ fontWeight: 600 }}>{nextHoliday.name}</strong><div className="muted" style={{ fontSize: 'var(--fs-sm)' }}>{fmtDate(nextHoliday.date)}{nextHoliday.end ? ` – ${fmtDate(nextHoliday.end)}` : ''} · {daysFrom(nextHoliday.date) < 7 ? relative(nextHoliday.date) : `In ${daysFrom(nextHoliday.date)} days`}</div></>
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
