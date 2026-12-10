import { Link } from 'react-router';
import { ArrowRight, BarChart3, CalendarDays, CreditCard, ImagePlus, Megaphone, Newspaper, TrendingDown, TrendingUp, UserPlus, Users, Wallet } from 'lucide-react';
import { CalendarOff, History, Inbox, IndianRupee, Ticket } from 'lucide-react';
import { fmtDate, inr } from '../../lib/dates';
import { useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { adv } from '../../lib/format';
import { REGISTRATION_STEPS } from '../../lib/registration';
import { AppHead, Async, Stat } from '../../components/ui';

const monthLabel = (m) => new Date(`${m}-01T00:00:00`).toLocaleString('en-IN', { month: 'short' });

/** Income vs expenditure bars. `months` = [{ month: 'YYYY-MM', income, expense }] from /admin/accounts/summary. */
export function MonthBars({ months = [] }) {
  // Drop empty months at the end of the financial year (not reached yet).
  let last = months.length - 1;
  while (last > 0 && !months[last].income && !months[last].expense) last -= 1;
  const data = months.slice(0, last + 1);
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.expense]));
  if (!data.length) return <div className="empty"><BarChart3 /><p>No entries yet.</p></div>;
  return (
    <div className="bars" style={{ '--n': data.length }}>
      {data.map((d) => (
        <div className="bars__col" key={d.month}>
          <div className="bars__pair">
            <div className="bars__bar bars__bar--in" style={{ height: `${(d.income / max) * 100}%` }} data-v={inr(d.income)} />
            <div className="bars__bar bars__bar--out" style={{ height: `${(d.expense / max) * 100}%` }} data-v={inr(d.expense)} />
          </div>
          <span className="bars__label">{monthLabel(d.month)}</span>
        </div>
      ))}
    </div>
  );
}

export const Legend = () => (
  <div className="chart-legend"><span><i style={{ background: 'var(--glass)' }} />Income</span><span><i style={{ background: 'var(--sandstone)' }} />Expenditure</span></div>
);

const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '—');

export default function Dashboard() {
  const { can } = useAuth();
  const dash = useApi('/admin/dashboard');
  const summary = useApi(can('accounts.view') ? '/admin/accounts/summary' : null);
  const queue = useApi(can('members.view') ? '/admin/members?status=queue&pageSize=5' : null);

  return (
    <Async state={dash}>
      {(d) => {
        const m = d.members;
        const s = d.subscriptions;
        const a = d.accounts;
        const t = d.etickets;
        const waiting = m ? m.pendingSecretary + m.awaitingPayment + m.pendingTreasurer + m.pendingPresident : 0; // every registration in progress
        const mine = m ? (can('members.recommend') ? m.pendingSecretary : 0) + (can('members.verifyPayment') ? m.pendingTreasurer : 0) + (can('members.approve') ? m.pendingPresident : 0) : 0; // at this role's step
        const approves = ['members.recommend', 'members.verifyPayment', 'members.approve'].some(can);
        const stats = [
          m && <Stat key="m" icon={Users} label="Registered members" value={m.total.toLocaleString('en-IN')} foot={<><UserPlus /> {waiting} new registrations</>} />,
          m && <Stat key="s" icon={CreditCard} label="Subscriptions — paid up" value={pct(m.paidUp, m.total)} foot={<>{m.paidUp} of {m.total} paid · {m.duesPending} pending</>} />,
          a && <Stat key="i" icon={TrendingUp} label="Income (FY)" value={inr(a.income)} foot={<>Financial year {a.fy}</>} />,
          a && <Stat key="e" icon={TrendingDown} label="Expenditure (FY)" value={inr(a.expense)} foot={<>Balance {inr(a.balance)}</>} />,
          s && <Stat key="c" icon={IndianRupee} label="Collected this month" value={inr(s.collectedThisMonth)} foot={<>{s.paymentsThisMonth} payments · {s.awaitingVerification} to verify</>} />,
          t && <Stat key="t" icon={Ticket} label="E-tickets today" value={t.today.toLocaleString('en-IN')} foot={<>{inr(t.todayAmount)} · month {t.thisMonth.toLocaleString('en-IN')}</>} />,
        ].filter(Boolean).slice(0, 4);

        const actions = [
          can('members.view') && ['/admin/members', UserPlus, approves ? 'Approve new members' : 'Members', m ? (approves ? `${mine} waiting for you` : `${waiting} in progress`) : 'Directory and dues'],
          s && s.awaitingVerification > 0 && ['/admin/subscriptions', CreditCard, 'Verify payments', `${s.awaitingVerification} waiting`],
          d.unreadMessages !== undefined && ['/admin/messages', Inbox, 'Contact messages', d.unreadMessages ? `${d.unreadMessages} new` : 'No new messages'],
          can('notices.post') && ['/admin/announcements', Megaphone, 'Send a notice', 'Website, email, WhatsApp Channel'],
          can('calendar.edit') && ['/admin/events', Newspaper, 'Post news / event', 'Shows on homepage'],
          can('calendar.edit') && ['/admin/gallery', ImagePlus, 'Upload photos', 'Add to an album'],
          can('accounts.view') && ['/admin/accounts', Wallet, can('accounts.manage') ? 'Upload accounts' : 'Income & expenses', 'Income / expenditure sheet'],
          t && ['/admin/etickets', Ticket, 'E-tickets sold today', `${t.today} tickets`],
          can('judges.edit') && ['/admin/courts', CalendarOff, 'Judges on leave', `${d.judgesOnLeave?.length ?? 0} today`],
          can('activity.view') && ['/admin/activity', History, 'Activity log', 'Who did what, and when'],
          can('members.view') && ['/admin/reports', BarChart3, 'Download reports', 'Excel registers'],
        ].filter(Boolean);

        return (
          <>
            <AppHead
              title={d.role === 'President' ? 'Super admin dashboard' : `${d.role} dashboard`}
              sub={a ? `Financial year ${a.fy} · April to date` : 'Today at the Bar Association'}
              actions={<>
                {can('notices.post') && <Link to="/admin/announcements" className="btn btn--whatsapp"><Megaphone /> New announcement</Link>}
                {can('accounts.manage') && <Link to="/admin/accounts" className="btn"><Wallet /> Upload accounts</Link>}
              </>}
            />

            {stats.length > 0 && <div className="grid grid-4" style={{ marginBottom: 20 }}>{stats}</div>}

            <div className="quick-actions">
              {actions.map(([to, I, title, desc]) => (
                <Link key={to + title} to={to} className="card quick-action"><span className="task__icon"><I /></span><span><strong>{title}</strong><span>{desc}</span></span></Link>
              ))}
            </div>

            <div className="split">
              {a ? (
                <div className="card">
                  <div className="card__head"><h3>Income vs expenditure</h3><Legend /></div>
                  <Async state={summary}>{(sum) => <MonthBars months={sum.months} />}</Async>
                  <div className="pagination"><span>Monthly totals from uploaded sheets</span><Link to="/admin/accounts" className="link-arrow">Open accounts <ArrowRight /></Link></div>
                </div>
              ) : (
                <div className="card">
                  <div className="card__head"><h3>Coming up</h3><CalendarDays size={18} className="muted" /></div>
                  <div className="card__pad" style={{ display: 'grid', gap: 14 }}>
                    {[...(d.upcomingEvents ?? []).map((e) => ({ key: `e${e.id}`, date: e.date, title: e.title, sub: e.place })),
                      ...(d.upcomingHolidays ?? []).map((h) => ({ key: `h${h.date}${h.name}`, date: h.date, title: h.name, sub: 'Holiday' }))]
                      .sort((x, y) => x.date.localeCompare(y.date))
                      .map((x) => (
                        <div key={x.key}>
                          <strong style={{ fontSize: 'var(--fs-sm)', fontWeight: 600 }}>{x.title}</strong>
                          <div className="muted" style={{ fontSize: 'var(--fs-xs)' }}>{fmtDate(x.date)}{x.sub ? ` · ${x.sub}` : ''}</div>
                        </div>
                      ))}
                    {!d.upcomingEvents?.length && !d.upcomingHolidays?.length && <p className="muted" style={{ margin: 0 }}>Nothing scheduled.</p>}
                  </div>
                </div>
              )}
              <div className="grid">
                {can('members.view') && (
                  <div className="card">
                    <div className="card__head"><h3>New registrations</h3><Link to="/admin/members" className="link-arrow">Review <ArrowRight /></Link></div>
                    <div className="card__pad" style={{ display: 'grid', gap: 12 }}>
                      <Async state={queue}>
                        {(q) => (q.items.length ? q.items.map((x) => (
                          <div key={x.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 'var(--fs-sm)' }}>
                            <span>{adv(x.name)} · {x.enrolment}</span><span className={`badge badge--${x.stage === 'president' ? 'info' : x.stage === 'payment' ? 'ink' : 'warn'}`}>{REGISTRATION_STEPS.find((s) => s.id === x.stage)?.short}</span>
                          </div>
                        )) : <p className="muted" style={{ margin: 0, fontSize: 'var(--fs-sm)' }}>No registrations waiting.</p>)}
                      </Async>
                    </div>
                  </div>
                )}
                <div className="card">
                  <div className="card__head"><h3>Recent announcements</h3></div>
                  <div className="card__pad" style={{ display: 'grid', gap: 14 }}>
                    {(d.latestNotices ?? []).map((n) => (
                      <div key={n.id}>
                        <strong style={{ fontSize: 'var(--fs-sm)', fontWeight: 600 }}>{n.title}</strong>
                        <div className="muted" style={{ fontSize: 'var(--fs-xs)' }}>{fmtDate(n.date)} · {n.tag}{n.reach ? ` · ${n.reach} delivered` : ''}</div>
                      </div>
                    ))}
                    {!d.latestNotices?.length && <p className="muted" style={{ margin: 0 }}>No announcements yet.</p>}
                  </div>
                </div>
              </div>
            </div>
            {d.recentActivity && (
              <div className="card" style={{ marginTop: 20 }}>
                <div className="card__head"><h3>Recent activity</h3><Link to="/admin/activity" className="link-arrow">Full log <ArrowRight /></Link></div>
                <ul className="activity-mini">
                  {d.recentActivity.slice(0, 6).map((x) => (
                    <li key={x.id}><time className="mono">{x.at.slice(11)}</time><span><strong>{x.user}</strong> <span className="muted">({x.role})</span> — {x.action}<span className="activity-mini__detail">{x.detail}</span></span></li>
                  ))}
                  {!d.recentActivity.length && <li><span className="muted">No activity yet.</span></li>}
                </ul>
              </div>
            )}
          </>
        );
      }}
    </Async>
  );
}
