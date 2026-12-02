import { useEffect, useState } from 'react';
import { Download, History, RotateCcw, Search } from 'lucide-react';
import { download, qs, useApi } from '../../lib/api';
import { fmtDate } from '../../lib/dates';
import { AppHead, Async, useToast } from '../../components/ui';

const ROLE_TONE = { President: 'sandstone', Secretary: 'info', Treasurer: 'green', 'Office staff': 'ink' };

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

export default function ActivityLog() {
  const toast = useToast();
  const [user, setUser] = useState('');
  const [type, setType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const dq = useDebounced(q.trim());
  const filters = { user, type, from, to, q: dq };
  const log = useApi(`/admin/activity${qs({ ...filters, page })}`);
  useEffect(() => setPage(1), [user, type, from, to, dq]);
  const users = log.data?.users ?? [];
  const types = log.data?.types ?? [];

  const exportXlsx = async () => {
    setExporting(true);
    try { await download(`/admin/activity/export${qs(filters)}`, 'dba-activity.xlsx'); } catch (err) { toast.error(err); } finally { setExporting(false); }
  };
  const reset = () => { setUser(''); setType(''); setFrom(''); setTo(''); setQ(''); };

  return (
    <>
      <AppHead title="Activity Log" sub="Who did what in the admin panel, with date and time. Entries cannot be edited or deleted."
        actions={<button className="btn" onClick={exportXlsx} disabled={exporting}><Download /> Export Excel</button>} />
      <div className="card">
        <div className="toolbar" style={{ padding: 16, borderBottom: '1px solid var(--line)', flexWrap: 'wrap' }}>
          <div className="input-icon grow"><Search /><input className="input input--sm" placeholder="Search action, detail or name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search activity" /></div>
          <select className="select select--sm" style={{ width: 'auto' }} value={user} onChange={(e) => setUser(e.target.value)} aria-label="User">
            <option value="">All users</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
          </select>
          <select className="select select--sm" style={{ width: 'auto' }} value={type} onChange={(e) => setType(e.target.value)} aria-label="Area">
            <option value="">All areas</option>{types.map((t) => <option key={t}>{t}</option>)}
          </select>
          <input className="input input--sm" style={{ width: 'auto' }} type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
          <span className="muted">to</span>
          <input className="input input--sm" style={{ width: 'auto' }} type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
          <button className="btn btn--ghost btn--sm" onClick={reset}><RotateCcw /> Reset</button>
        </div>
        <Async state={log}>
          {(d) => (
            <>
              <div className="table-wrap">
                <table className="table table--stack">
                  <thead><tr><th>Date &amp; time</th><th>User</th><th>Area</th><th>Activity</th></tr></thead>
                  <tbody>
                    {d.items.map((a) => (
                      <tr key={a.id}>
                        <td data-label="When" className="mono" style={{ whiteSpace: 'nowrap' }}>{fmtDate(a.at.slice(0, 10))}<span className="sub">{a.at.slice(11)}</span></td>
                        <td data-label="User"><span className="strong">{a.user || '—'}</span>{a.role && <span className="sub"><span className={`badge badge--plain badge--${ROLE_TONE[a.role] || 'ink'}`}>{a.role}</span></span>}</td>
                        <td data-label="Area">{a.type}</td>
                        <td data-label="Activity"><span className="strong">{a.action}</span><span className="sub">{a.detail}</span></td>
                      </tr>
                    ))}
                    {!d.items.length && <tr><td colSpan={4} className="muted" style={{ textAlign: 'center', padding: 32 }}><History /> No activity matches.</td></tr>}
                  </tbody>
                </table>
              </div>
              <div className="pagination">
                <span>Showing {d.items.length} of {d.total} entries · kept for 3 years</span>
                {d.pages > 1 && (
                  <div className="pages">
                    {Array.from({ length: d.pages }, (_, i) => i + 1)
                      .filter((n) => n === 1 || n === d.pages || Math.abs(n - d.page) <= 2)
                      .map((n) => <button key={n} aria-current={d.page === n ? 'page' : undefined} onClick={() => setPage(n)}>{n}</button>)}
                  </div>
                )}
              </div>
            </>
          )}
        </Async>
      </div>
    </>
  );
}
