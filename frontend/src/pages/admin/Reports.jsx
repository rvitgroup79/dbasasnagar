import { useState } from 'react';
import { CreditCard, Download, FileSpreadsheet, MessageCircle, PieChart, Users, Wallet } from 'lucide-react';
import { download, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { inr } from '../../lib/dates';
import { AppHead, Async, useToast } from '../../components/ui';

const fyStart = () => { const d = new Date(); return d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; };

const REPORTS = [
  { icon: Users, title: 'Members register', text: 'All members with enrolment no., chamber, mobile and status.', path: '/admin/members/export?status=current', file: 'dba-members.xlsx' },
  { icon: CreditCard, title: 'Subscription defaulters', text: 'Members with dues pending and the date they are paid up to.', path: '/admin/members/export?dues=pending', file: 'dba-defaulters.xlsx' },
  { icon: Wallet, title: 'Income & expenditure statement', text: 'Every entry for the financial year, with totals and balance.', path: () => `/admin/accounts/export?fy=${fyStart()}`, file: 'dba-accounts.xlsx', perm: 'accounts.view' },
  { icon: FileSpreadsheet, title: 'Collections register', text: 'Every receipt — online and at the counter.', path: '/admin/subscriptions/payments/export?status=PAID', file: 'dba-collections.xlsx', perm: 'subscriptions.view' },
  { icon: MessageCircle, title: 'WhatsApp delivery report', text: 'Messages sent, delivered and read per announcement.' },
  { icon: PieChart, title: 'Voter list', text: 'Members eligible to vote (dues cleared) for elections.', path: '/admin/members/export?dues=paid', file: 'dba-voter-list.xlsx' },
];

function HBars({ rows, tone }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="muted" style={{ margin: 0 }}>Nothing to show yet.</p>;
  return rows.map((r) => (
    <div key={r.label} className={`hbar${tone === 'out' ? ' hbar--out' : ''}`}><span>{r.label}</span><i style={{ width: `${(r.value / max) * 100}%` }} /><b className="mono">{r.text ?? r.value}</b></div>
  ));
}

export default function Reports() {
  const toast = useToast();
  const { can } = useAuth();
  const q = useApi('/admin/reports');
  const [busy, setBusy] = useState(null);

  const get = async (r) => {
    if (!r.path) { toast.error(`${r.title} is not available yet.`); return; }
    setBusy(r.title);
    try { await download(typeof r.path === 'function' ? r.path() : r.path, r.file); } catch (err) { toast.error(err); } finally { setBusy(null); }
  };

  return (
    <>
      <AppHead title="Reports" sub="Download registers and statements as Excel." />
      <div className="report-grid">
        {REPORTS.filter((r) => !r.perm || can(r.perm)).map((r) => (
          <div key={r.title} className="card report">
            <span className="task__icon"><r.icon /></span>
            <div><strong>{r.title}</strong><p>{r.text}</p></div>
            <div className="toolbar">
              <button className="btn btn--sm" disabled={busy === r.title} onClick={() => get(r)}><Download /> Excel</button>
              <button className="btn btn--sm btn--ghost" onClick={() => toast.error('PDF download is not available yet — use Excel.')}>PDF</button>
            </div>
          </div>
        ))}
      </div>
      <Async state={q}>
        {(d) => (
          <>
            <div className="grid grid-2" style={{ marginTop: 20 }}>
              <div className="card">
                <div className="card__head"><h3>Members by practice area</h3><span className="muted">{d.members.total} members</span></div>
                <div className="card__pad hbars"><HBars rows={d.members.byArea.map((a) => ({ label: a.area, value: a.count }))} /></div>
              </div>
              <div className="card">
                <div className="card__head"><h3>Membership &amp; dues</h3><span className="muted">Approved members</span></div>
                <div className="card__pad hbars">
                  <HBars rows={[
                    { label: 'Regular', value: d.members.regular },
                    { label: 'Provisional', value: d.members.provisional },
                    { label: 'Paid up', value: d.members.paidUp },
                  ]} />
                  <HBars tone="out" rows={[{ label: 'Dues pending', value: d.members.duesPending }]} />
                </div>
              </div>
            </div>
            {(d.accounts || d.collections) && (
              <div className="grid grid-2" style={{ marginTop: 20 }}>
                {d.accounts && (
                  <div className="card">
                    <div className="card__head"><h3>Expenditure by head</h3><span className="muted">FY {d.accounts.fy}</span></div>
                    <div className="card__pad hbars"><HBars tone="out" rows={d.accounts.heads.filter((h) => h.kind === 'expense').map((h) => ({ label: h.head, value: h.amount, text: inr(h.amount) }))} /></div>
                  </div>
                )}
                {d.accounts && (
                  <div className="card">
                    <div className="card__head"><h3>Income by head</h3><span className="muted">FY {d.accounts.fy}</span></div>
                    <div className="card__pad hbars"><HBars rows={d.accounts.heads.filter((h) => h.kind === 'income').map((h) => ({ label: h.head, value: h.amount, text: inr(h.amount) }))} /></div>
                  </div>
                )}
                {d.collections && (
                  <div className="card">
                    <div className="card__head"><h3>Subscription collections by month</h3><span className="muted">Last 12 months</span></div>
                    <div className="card__pad hbars">
                      <HBars rows={d.collections.map((c) => ({ label: new Date(`${c.month}-01T00:00:00`).toLocaleString('en-IN', { month: 'short', year: 'numeric' }), value: c.amount, text: `${inr(c.amount)} · ${c.count}` }))} />
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </Async>
    </>
  );
}
