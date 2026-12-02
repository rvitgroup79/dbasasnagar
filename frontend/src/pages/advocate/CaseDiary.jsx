import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { CalendarCheck, Download, Pencil, Plus, Printer, Search } from 'lucide-react';
import { CASE_STATUSES as STATUSES } from '../../config/constants';
import { qs, useApi } from '../../lib/api';
import { addDays, daysFrom, fmtDate, iso, relative, today } from '../../lib/dates';
import { AppHead, Async, StatusBadge, useToast } from '../../components/ui';
import CaseForm, { useCourts } from './CaseForm';

const WHEN = [
  ['all', 'All'],
  ['today', 'Today'],
  ['week', 'Next 7 days'],
  ['nodate', 'No next date'],
];

function exportCsv(rows) {
  const head = ['Pr. Date', 'Court', 'Case No.', 'Case Title', 'Case Status', 'Next Date', 'Stage'];
  const body = rows.map((c) => [c.prDate, c.court, c.caseNo, c.title, c.status, c.nextDate || '', c.stage]);
  const csv = [head, ...body].map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = 'advocate-diary.csv';
  a.click();
}

export default function CaseDiary() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [court, setCourt] = useState('');
  const [status, setStatus] = useState('All');
  const [when, setWhen] = useState('all');
  const [form, setForm] = useState(null); // { mode, initial }

  // Search as you type, without a request per keystroke.
  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const t = iso(today());
  const range = when === 'today' ? { from: t, to: t } : when === 'week' ? { from: t, to: iso(addDays(today(), 6)) } : {};
  const casesQ = useApi(`/diary/cases${qs({ q: search, court, status: status === 'All' ? '' : status, ...range, noDate: when === 'nodate' ? 1 : '' })}`);
  const overviewQ = useApi('/diary/overview');
  const courts = useCourts();
  const list = casesQ.data || [];
  const c0 = overviewQ.data?.counts || {};
  const counts = Object.fromEntries(['All', ...STATUSES].map((s) => [s, s === 'All' ? c0.total ?? '' : c0[s.toLowerCase()] ?? 0]));
  const refresh = () => { casesQ.reload(); overviewQ.reload(); };

  return (
    <>
      <AppHead
        title="My Cases"
        sub="Every matter with its previous date, court, status and next date. Sorted by next date."
        actions={<>
          <button className="btn" onClick={() => window.print()}><Printer /> Print</button>
          <button className="btn" onClick={() => exportCsv(list)}><Download /> Export</button>
          <button className="btn btn--primary" onClick={() => setForm({ mode: 'edit' })}><Plus /> Add case</button>
        </>}
      />

      <div className="card">
        <div className="tabs" role="tablist" style={{ padding: '0 12px' }}>
          {['All', ...STATUSES].map((s) => (
            <button key={s} role="tab" aria-selected={status === s} onClick={() => setStatus(s)}>{s}<span className="count">{counts[s]}</span></button>
          ))}
        </div>
        <div className="toolbar" style={{ padding: 16, borderBottom: '1px solid var(--line)' }}>
          <div className="input-icon grow"><Search /><input className="input input--sm" placeholder="Search title, case no., type" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search cases" /></div>
          <select className="select select--sm" style={{ width: 'auto' }} value={court} onChange={(e) => setCourt(e.target.value)} aria-label="Court">
            <option value="">All courts</option>{courts.map((c) => <option key={c}>{c}</option>)}
          </select>
          <div className="segmented" role="group" aria-label="Next date">
            {WHEN.map(([k, l]) => <button key={k} aria-pressed={when === k} onClick={() => setWhen(k)}>{l}</button>)}
          </div>
        </div>

        <Async state={casesQ}>{() => (
        <div className="table-wrap">
          <table className="table table--stack">
            <thead>
              <tr><th>Pr. Date</th><th>Court</th><th>Case title</th><th>Case status</th><th>Next date</th><th className="right">Actions</th></tr>
            </thead>
            <tbody>
              {list.map((c) => {
                const n = c.nextDate ? daysFrom(c.nextDate) : null;
                return (
                  <tr key={c.id}>
                    <td data-label="Pr. Date" className="mono">{fmtDate(c.prDate)}</td>
                    <td data-label="Court">{c.court}</td>
                    <td data-label="">
                      <Link to={`/diary/cases/${c.id}`} className="row-link">{c.title}</Link>
                      <span className="sub"><span className="mono">{c.caseNo}</span>{c.type && ` · ${c.type}`}{c.client && ` · for ${c.client}`}</span>
                    </td>
                    <td data-label="Status"><StatusBadge status={c.status} /><span className="sub">{c.stage}</span></td>
                    <td data-label="Next date">
                      {c.nextDate ? (
                        <>
                          <span className="mono strong" style={{ color: n === 0 ? 'var(--sandstone)' : undefined }}>{fmtDate(c.nextDate)}</span>
                          <span className="sub">{relative(c.nextDate)}</span>
                        </>
                      ) : <span className="muted">—</span>}
                    </td>
                    <td data-label="" className="right" style={{ whiteSpace: 'nowrap' }}>
                      {c.status !== 'Disposed' && (
                        <button className="btn btn--sm" onClick={() => setForm({ mode: 'update', initial: c })} title="Record what happened and the next date"><CalendarCheck /> Update next date</button>
                      )}{' '}
                      <button className="btn btn--ghost btn--sm btn--icon" style={{ width: 34 }} onClick={() => setForm({ mode: 'edit', initial: c })} aria-label="Edit case"><Pencil /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {list.length === 0 && <div className="empty"><Search /><p>{c0.total === 0 ? 'Your diary is empty. Add your first case.' : 'No cases match these filters.'}</p></div>}
        </div>
        )}</Async>
        <div className="pagination"><span>Showing {list.length} of {c0.total ?? list.length} cases</span></div>
      </div>

      {form && (
        <CaseForm
          mode={form.mode}
          initial={form.initial}
          onClose={() => setForm(null)}
          onSave={() => { toast(form.mode === 'update' ? 'Next date saved.' : form.initial ? 'Case saved.' : 'Case added to your diary.'); setForm(null); refresh(); }}
        />
      )}
    </>
  );
}
