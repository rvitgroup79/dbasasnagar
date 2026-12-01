import { Link } from 'react-router';
import { ArrowRight, BarChart3, CreditCard, ImagePlus, Megaphone, Newspaper, TrendingDown, TrendingUp, UserPlus, Users, Wallet } from 'lucide-react';
import { ledger, notices } from '../../data/misc';
import { members } from '../../data/members';
import { fmtDate, inr } from '../../lib/dates';
import { AppHead, Stat } from '../../components/ui';
import { activityLog, judgeLeaves, leaveToday, pendingMembers, ticketSales, ticketTypes } from '../../data/admin';
import { CalendarOff, History, Ticket } from 'lucide-react';

export function MonthBars({ rows }) {
  const months = [...new Set(rows.map((r) => r.date.slice(0, 7)))].sort();
  const data = months.map((m) => ({
    m,
    inc: rows.filter((r) => r.date.startsWith(m) && r.kind === 'income').reduce((s, r) => s + r.amount, 0),
    exp: rows.filter((r) => r.date.startsWith(m) && r.kind === 'expense').reduce((s, r) => s + r.amount, 0),
  }));
  const max = Math.max(1, ...data.flatMap((d) => [d.inc, d.exp]));
  return (
    <div className="bars" style={{ '--n': data.length }}>
      {data.map((d) => (
        <div className="bars__col" key={d.m}>
          <div className="bars__pair">
            <div className="bars__bar bars__bar--in" style={{ height: `${(d.inc / max) * 100}%` }} data-v={inr(d.inc)} />
            <div className="bars__bar bars__bar--out" style={{ height: `${(d.exp / max) * 100}%` }} data-v={inr(d.exp)} />
          </div>
          <span className="bars__label">{new Date(`${d.m}-01`).toLocaleString('en-IN', { month: 'short' })}</span>
        </div>
      ))}
    </div>
  );
}

export const Legend = () => (
  <div className="chart-legend"><span><i style={{ background: 'var(--glass)' }} />Income</span><span><i style={{ background: 'var(--sandstone)' }} />Expenditure</span></div>
);

export default function Dashboard() {
  const tToday = ticketSales.filter((r) => r.date === ticketSales[0].date);
  const ticketsToday = tToday.reduce((s, r) => s + ticketTypes.reduce((a, t) => a + r[t.id], 0), 0);
  const leaves = judgeLeaves.filter(leaveToday).length;
  const inc = ledger.filter((r) => r.kind === 'income').reduce((s, r) => s + r.amount, 0);
  const exp = ledger.filter((r) => r.kind === 'expense').reduce((s, r) => s + r.amount, 0);
  const pendingDues = members.filter((m) => m.status !== 'Active').length;

  return (
    <>
      <AppHead
        title="Super admin dashboard"
        sub="Financial year 2026–27 · April to date"
        actions={<>
          <Link to="/admin/announcements" className="btn btn--whatsapp"><Megaphone /> New announcement</Link>
          <Link to="/admin/accounts" className="btn"><Wallet /> Upload accounts</Link>
        </>}
      />

      <div className="grid grid-4" style={{ marginBottom: 20 }}>
        <Stat icon={Users} label="Registered members" value="648" foot={<><UserPlus /> 3 awaiting approval</>} />
        <Stat icon={CreditCard} label="Subscriptions — Nov" value="78%" foot={<>506 of 648 paid · {pendingDues ? '142 pending' : ''}</>} />
        <Stat icon={TrendingUp} label="Income (FY)" value={inr(inc)} foot={<><TrendingUp className="up" /> 6.2% vs last year</>} />
        <Stat icon={TrendingDown} label="Expenditure (FY)" value={inr(exp)} foot={<>Balance {inr(inc - exp)}</>} />
      </div>

      <div className="quick-actions">
        {[
          ['/admin/members', UserPlus, 'Approve new members', '3 waiting'],
          ['/admin/announcements', Megaphone, 'Send WhatsApp notice', 'To all 648 members'],
          ['/admin/events', Newspaper, 'Post news / event', 'Shows on homepage'],
          ['/admin/gallery', ImagePlus, 'Upload photos', 'Add to an album'],
          ['/admin/accounts', Wallet, 'Upload accounts', 'Income / expenditure sheet'],
          ['/admin/etickets', Ticket, 'E-tickets sold today', `${ticketsToday} tickets`],
          ['/admin/courts', CalendarOff, 'Judges on leave', `${leaves} today`],
          ['/admin/activity', History, 'Activity log', 'Who did what, and when'],
          ['/admin/reports', BarChart3, 'Download reports', 'Excel or PDF'],
        ].map(([to, I, t, d]) => (
          <Link key={to} to={to} className="card quick-action"><span className="task__icon"><I /></span><span><strong>{t}</strong><span>{d}</span></span></Link>
        ))}
      </div>

      <div className="split">
        <div className="card">
          <div className="card__head"><h3>Income vs expenditure</h3><Legend /></div>
          <MonthBars rows={ledger} />
          <div className="pagination"><span>Monthly totals from uploaded sheets</span><Link to="/admin/accounts" className="link-arrow">Open accounts <ArrowRight /></Link></div>
        </div>
        <div className="grid">
          <div className="card">
            <div className="card__head"><h3>Awaiting approval</h3><Link to="/admin/members" className="link-arrow">Review <ArrowRight /></Link></div>
            <div className="card__pad" style={{ display: 'grid', gap: 12 }}>
              {pendingMembers.map((x) => (
                <div key={x.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 'var(--fs-sm)' }}>
                  <span>Adv. {x.name} · {x.enrolment}</span>{x.stage === 'secretary' ? <span className="badge badge--warn">Secretary</span> : <span className="badge badge--info">President</span>}
                </div>
              ))}
            </div>
          </div>
          <div className="card">
            <div className="card__head"><h3>Recent announcements</h3></div>
            <div className="card__pad" style={{ display: 'grid', gap: 14 }}>
              {notices.slice(0, 3).map((n) => (
                <div key={n.id}>
                  <strong style={{ fontSize: 'var(--fs-sm)', fontWeight: 600 }}>{n.title}</strong>
                  <div className="muted" style={{ fontSize: 'var(--fs-xs)' }}>{fmtDate(n.date)} · {n.sentVia}{n.reach ? ` · ${n.reach} delivered` : ''}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="card" style={{ marginTop: 20 }}>
        <div className="card__head"><h3>Recent activity</h3><Link to="/admin/activity" className="link-arrow">Full log <ArrowRight /></Link></div>
        <ul className="activity-mini">
          {activityLog.slice(0, 6).map((a) => (
            <li key={a.at + a.detail}><time className="mono">{a.at.slice(11)}</time><span><strong>{a.user}</strong> <span className="muted">({a.role})</span> — {a.action}<span className="activity-mini__detail">{a.detail}</span></span></li>
          ))}
        </ul>
      </div>
    </>
  );
}
