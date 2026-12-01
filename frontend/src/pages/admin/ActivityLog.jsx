import { useState } from 'react';
import { Download, History, Search } from 'lucide-react';
import { activityLog } from '../../data/admin';
import { fmtDate } from '../../lib/dates';
import { AppHead } from '../../components/ui';

const ROLE_TONE = { President: 'sandstone', Secretary: 'info', Treasurer: 'green', 'Office staff': 'ink' };

export default function ActivityLog() {
  const users = ['All users', ...new Set(activityLog.map((a) => a.user))];
  const types = ['All', ...new Set(activityLog.map((a) => a.type))];
  const [user, setUser] = useState('All users');
  const [type, setType] = useState('All');
  const [q, setQ] = useState('');
  const list = activityLog.filter((a) =>
    (user === 'All users' || a.user === user) &&
    (type === 'All' || a.type === type) &&
    (!q || `${a.action} ${a.detail}`.toLowerCase().includes(q.toLowerCase())));

  return (
    <>
      <AppHead title="Activity Log" sub="Who did what in the admin panel, with date and time. Entries cannot be edited or deleted."
        actions={<button className="btn"><Download /> Export Excel</button>} />
      <div className="card">
        <div className="toolbar" style={{ padding: 16, borderBottom: '1px solid var(--line)', flexWrap: 'wrap' }}>
          <div className="input-icon grow"><Search /><input className="input input--sm" placeholder="Search action or detail" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search activity" /></div>
          <select className="select select--sm" style={{ width: 'auto' }} value={user} onChange={(e) => setUser(e.target.value)} aria-label="User">{users.map((u) => <option key={u}>{u}</option>)}</select>
          <select className="select select--sm" style={{ width: 'auto' }} value={type} onChange={(e) => setType(e.target.value)} aria-label="Area">{types.map((t) => <option key={t}>{t}</option>)}</select>
        </div>
        <div className="table-wrap">
          <table className="table table--stack">
            <thead><tr><th>Date &amp; time</th><th>User</th><th>Area</th><th>Activity</th></tr></thead>
            <tbody>
              {list.map((a) => (
                <tr key={a.at + a.detail}>
                  <td data-label="When" className="mono" style={{ whiteSpace: 'nowrap' }}>{fmtDate(a.at.slice(0, 10))}<span className="sub">{a.at.slice(11)}</span></td>
                  <td data-label="User"><span className="strong">{a.user}</span><span className="sub"><span className={`badge badge--plain badge--${ROLE_TONE[a.role] || 'ink'}`}>{a.role}</span></span></td>
                  <td data-label="Area">{a.type}</td>
                  <td data-label="Activity"><span className="strong">{a.action}</span><span className="sub">{a.detail}</span></td>
                </tr>
              ))}
              {!list.length && <tr><td colSpan={4} className="muted" style={{ textAlign: 'center', padding: 32 }}><History /> No activity matches.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="pagination"><span>Showing {list.length} of {activityLog.length} entries · kept for 3 years</span></div>
      </div>
    </>
  );
}
