import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { CalendarCheck, Download, Pencil, Plus, Printer, Search, Trash2 } from 'lucide-react';
import { CASE_STATUSES as STATUSES } from '../../config/constants';
import { site } from '../../config/site';
import { api, qs, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { addDays, daysFrom, fmtDate, iso, relative, today } from '../../lib/dates';
import { adv } from '../../lib/format';
import { AppHead, Async, StatusBadge, useConfirm, useToast } from '../../components/ui';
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

/** The tab of cases whose next date has passed without being updated (not disposed). */
const UNDATED = 'Undated';
/** The status shown for a case: Undated while its next date has passed and was not updated (not disposed). */
const shownStatus = (c, t) => (c.status !== 'Disposed' && c.nextDate && c.nextDate < t ? UNDATED : c.status);

export default function CaseDiary() {
  const toast = useToast();
  const confirm = useConfirm();
  const { user } = useAuth();
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [court, setCourt] = useState('');
  const [status, setStatus] = useState('All');
  const [when, setWhen] = useState('all');
  const [form, setForm] = useState(null); // { mode, initial }
  const [deleting, setDeleting] = useState(null); // id of the case being deleted

  // Search as you type, without a request per keystroke.
  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  // While this page is open, printing (the Print button or Ctrl+P) prints only the case list sheet.
  useEffect(() => {
    document.body.classList.add('print-cases');
    return () => document.body.classList.remove('print-cases');
  }, []);

  const t = iso(today());
  const range = when === 'today' ? { from: t, to: t } : when === 'week' ? { from: t, to: iso(addDays(today(), 6)) } : {};
  const undated = status === UNDATED; // next date passed and not updated
  const casesQ = useApi(`/diary/cases${qs({ q: search, court, status: status === 'All' || undated ? '' : status, undated: undated ? 1 : '', ...range, noDate: when === 'nodate' ? 1 : '' })}`);
  const overviewQ = useApi('/diary/overview');
  const courts = useCourts();
  const list = casesQ.data || [];
  const c0 = overviewQ.data?.counts || {};
  const counts = { ...Object.fromEntries(['All', ...STATUSES].map((s) => [s, s === 'All' ? c0.total ?? '' : c0[s.toLowerCase()] ?? 0])), [UNDATED]: c0.undated ?? 0 };
  const refresh = () => { casesQ.reload(); overviewQ.reload(); };

  // Same as Delete on the case page: the case and its hearing history go.
  const remove = async (c) => {
    if (!(await confirm({ message: `Delete ${c.caseNo} — ${c.title} and its hearing history from your diary?`, confirmLabel: 'Delete', danger: true }))) return;
    setDeleting(c.id);
    try {
      await api.del(`/diary/cases/${c.id}`);
      toast('Case removed from diary.');
      refresh();
    } catch (err) {
      toast.error(err);
    } finally {
      setDeleting(null);
    }
  };
  // The filters in use, written out on the printed list.
  const filters = [
    status !== 'All' && (undated ? 'Undated (next date passed)' : status),
    when !== 'all' && WHEN.find(([k]) => k === when)?.[1],
    court && `Court: ${court}`,
    search && `Search “${search}”`,
  ].filter(Boolean);

  const print = () => {
    const title = document.title;
    document.title = `My cases - ${adv(user?.name || '')} - ${fmtDate(t)}`; // the file name when saved as PDF
    window.addEventListener('afterprint', () => { document.title = title; }, { once: true });
    window.print();
  };

  return (
    <>
      <AppHead
        title="My Cases"
        sub="Every matter with its previous date, court, status and next date. Sorted by next date."
        actions={<>
          <button className="btn" onClick={print} disabled={!list.length} title={list.length ? 'Print or save the cases shown as PDF' : 'No cases to print'}><Printer /> Print</button>
          <button className="btn" onClick={() => exportCsv(list)}><Download /> Export</button>
          <button className="btn btn--primary" onClick={() => setForm({ mode: 'edit' })}><Plus /> Add case</button>
        </>}
      />

      <div className="card">
        <div className="tabs" role="tablist" style={{ padding: '0 12px' }}>
          {['All', ...STATUSES, UNDATED].map((s) => (
            <button key={s} role="tab" aria-selected={status === s} onClick={() => setStatus(s)}
              title={s === UNDATED ? 'Cases whose next date has passed and was not updated' : undefined}>
              {s}<span className={`count${s === UNDATED && counts[s] ? ' count--due' : ''}`}>{counts[s]}</span>
            </button>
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
          <table className="table table--stack table--wide">
            <thead>
              <tr><th>Court</th><th>Case title</th><th>Case status</th><th>Pr. Date</th><th>Next date</th><th className="right">Actions</th></tr>
            </thead>
            <tbody>
              {list.map((c) => {
                const n = c.nextDate ? daysFrom(c.nextDate) : null;
                return (
                  <tr key={c.id}>
                    <td data-label="Court">{c.court}</td>
                    <td data-label="">
                      <Link to={`/diary/cases/${c.id}`} className="row-link">{c.title}</Link>
                      <span className="sub"><span className="mono">{c.caseNo}</span>{c.type && ` · ${c.type}`}{c.client && ` · for ${c.client}`}</span>
                    </td>
                    <td data-label="Status"><StatusBadge status={shownStatus(c, t)} /><span className="sub">{c.stage}</span></td>
                    <td data-label="Pr. Date" className="mono">{c.prDate ? fmtDate(c.prDate) : '—'}</td>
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
                      <button className="btn btn--ghost btn--sm btn--icon" style={{ width: 34 }} onClick={() => remove(c)} disabled={deleting === c.id} aria-label="Delete case" title="Delete case"><Trash2 /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {list.length === 0 && <div className="empty"><Search /><p>{c0.total === 0 ? 'Your diary is empty. Add your first case.' : undated && !search && !court && when === 'all' ? 'No undated cases: every next date is up to date.' : 'No cases match these filters.'}</p></div>}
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

      {createPortal(<CaseSheet cases={list} filters={filters} user={user} printed={fmtDate(t)} />, document.body)}
    </>
  );
}

/** The printed case list (hidden on screen): the cases shown with the current filters, on A4 landscape. */
function CaseSheet({ cases, filters, user, printed }) {
  const t = iso(today());
  return (
    <div className="case-sheet">
      <header className="case-sheet__head">
        <img src="/logo.svg" alt="" />
        <div>
          <strong>{site.product}</strong>
          <span>{site.association}, {site.district}</span>
        </div>
        <div className="case-sheet__who">
          <strong>{adv(user?.name || '')}</strong>
          <span>{[user?.enrolment && `Enrolment no. ${user.enrolment}`, user?.chamber].filter(Boolean).join(' · ')}</span>
        </div>
      </header>
      <h1>My cases</h1>
      <p className="case-sheet__lede">{filters.length ? `Showing: ${filters.join(' · ')}` : 'All cases'} — sorted by next date</p>
      <table>
        <thead><tr><th>No.</th><th>Court</th><th>Case</th><th>Status / stage</th><th>Pr. date</th><th>Next date</th></tr></thead>
        <tbody>
          {cases.map((c, i) => (
            <tr key={c.id}>
              <td>{i + 1}</td>
              <td>{c.court}</td>
              <td><strong>{c.title}</strong><span>{[c.caseNo, c.type, c.client && `for ${c.client}`].filter(Boolean).join(' · ')}</span></td>
              <td>{shownStatus(c, t)}{c.stage && <span>{c.stage}</span>}</td>
              <td className="mono">{c.prDate ? fmtDate(c.prDate) : '—'}</td>
              <td className="mono">
                {c.nextDate ? <>{fmtDate(c.nextDate)}{daysFrom(c.nextDate) < 7 && <span>{relative(c.nextDate)}</span>}</> : '—'}
              </td>
            </tr>
          ))}
          {cases.length === 0 && <tr><td colSpan={6} className="case-sheet__empty">No cases match these filters.</td></tr>}
        </tbody>
      </table>
      <footer className="case-sheet__foot">
        <span>Total {cases.length} {cases.length === 1 ? 'case' : 'cases'}</span>
        <span>Printed on {printed} · {site.domain}</span>
      </footer>
    </div>
  );
}
