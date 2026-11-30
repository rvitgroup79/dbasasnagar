import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { CalendarCheck, Download, Pencil, Plus, Printer, Search } from 'lucide-react';
import { useCases, caseStore } from '../../lib/store';
import { COURTS, STATUSES } from '../../data/cases';
import { daysFrom, fmtDate, relative } from '../../lib/dates';
import { AppHead, StatusBadge, useToast } from '../../components/ui';
import CaseForm from './CaseForm';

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
  const cases = useCases();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [court, setCourt] = useState('');
  const [status, setStatus] = useState('All');
  const [when, setWhen] = useState('all');
  const [form, setForm] = useState(null); // { mode, initial }

  const list = useMemo(() => {
    const s = q.toLowerCase();
    return cases
      .filter((c) => status === 'All' || c.status === status)
      .filter((c) => !court || c.court === court)
      .filter((c) => !s || `${c.title} ${c.caseNo} ${c.type}`.toLowerCase().includes(s))
      .filter((c) => {
        if (when === 'today') return c.nextDate && daysFrom(c.nextDate) === 0;
        if (when === 'week') return c.nextDate && daysFrom(c.nextDate) >= 0 && daysFrom(c.nextDate) < 7;
        if (when === 'nodate') return !c.nextDate;
        return true;
      })
      .sort((a, b) => (a.nextDate || '9999').localeCompare(b.nextDate || '9999'));
  }, [cases, q, court, status, when]);

  const counts = Object.fromEntries(['All', ...STATUSES].map((s) => [s, s === 'All' ? cases.length : cases.filter((c) => c.status === s).length]));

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
            <option value="">All courts</option>{COURTS.map((c) => <option key={c}>{c}</option>)}
          </select>
          <div className="segmented" role="group" aria-label="Next date">
            {WHEN.map(([k, l]) => <button key={k} aria-pressed={when === k} onClick={() => setWhen(k)}>{l}</button>)}
          </div>
        </div>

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
                      <span className="sub"><span className="mono">{c.caseNo}</span> · {c.type} · for {c.client}</span>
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
          {list.length === 0 && <div className="empty"><Search /><p>No cases match these filters.</p></div>}
        </div>
        <div className="pagination"><span>Showing {list.length} of {cases.length} cases</span></div>
      </div>

      {form && (
        <CaseForm
          mode={form.mode}
          initial={form.initial}
          onClose={() => setForm(null)}
          onSave={(c) => { caseStore.upsert(c); setForm(null); toast(form.mode === 'update' ? 'Next date saved.' : 'Case saved.'); }}
        />
      )}
    </>
  );
}
