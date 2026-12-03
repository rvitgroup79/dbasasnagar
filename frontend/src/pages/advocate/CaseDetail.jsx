import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, CalendarCheck, Pencil, Trash2, X } from 'lucide-react';
import { api, useApi } from '../../lib/api';
import { fmtDate, relative } from '../../lib/dates';
import { ErrorState, Loading, StatusBadge, useConfirm, useToast } from '../../components/ui';
import CaseForm from './CaseForm';

export default function CaseDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const q = useApi(`/diary/cases/${id}`);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);

  if (q.data === undefined && q.loading) return <Loading />;
  if (q.error?.status === 404 || (!q.loading && !q.error && !q.data)) return <div className="card empty"><p>Case not found.</p><Link to="/diary/cases" className="btn">Back to diary</Link></div>;
  if (q.error && q.data === undefined) return <ErrorState error={q.error} onRetry={q.reload} />;
  const c = q.data;
  const history = c.history || [];

  const remove = async () => {
    if (!(await confirm({ message: `Delete ${c.caseNo} — ${c.title} and its hearing history from your diary?`, confirmLabel: 'Delete', danger: true }))) return;
    setBusy(true);
    try {
      await api.del(`/diary/cases/${c.id}`);
      toast('Case removed from diary.');
      nav('/diary/cases');
    } catch (err) {
      toast.error(err);
      setBusy(false);
    }
  };

  const removeHearing = async (h) => {
    if (!(await confirm({ message: `Remove the hearing of ${fmtDate(h.date)} from the history? The case dates are not changed.`, confirmLabel: 'Remove', danger: true }))) return;
    try {
      await api.del(`/diary/cases/${c.id}/hearings/${h.id}`);
      toast('Hearing removed from history.');
      q.reload();
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <>
      <Link to="/diary/cases" className="link-arrow" style={{ color: 'var(--muted)', marginBottom: 18 }}><ArrowLeft /> Back to My Cases</Link>
      <div className="app-head">
        <div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 8 }}>
            <span className="mono muted">{c.caseNo}</span><StatusBadge status={c.status} />
          </div>
          <h1>{c.title}</h1>
          <p>{[c.type, c.client && `appearing for ${c.client}`, c.court].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="toolbar">
          <button className="btn btn--ghost" onClick={remove} disabled={busy}><Trash2 /> {busy ? 'Deleting…' : 'Delete'}</button>
          <button className="btn" onClick={() => setForm('edit')}><Pencil /> Edit</button>
          {c.status !== 'Disposed' && <button className="btn btn--primary" onClick={() => setForm('update')}><CalendarCheck /> Update next date</button>}
        </div>
      </div>

      <div className="case-dates" style={{ marginBottom: 20 }}>
        <div><span>Pr. date</span><b>{fmtDate(c.prDate)}</b></div>
        <div className="is-next"><span>Next date</span><b>{c.nextDate ? fmtDate(c.nextDate) : '—'}</b>{c.nextDate && <small className="muted">{relative(c.nextDate)}</small>}</div>
        <div><span>Stage</span><b style={{ fontSize: '1.1rem' }}>{c.stage || '—'}</b></div>
      </div>

      <div className="split">
        <div className="card">
          <div className="card__head"><h3>Hearing history</h3><span className="muted">{history.length} entries</span></div>
          <div className="card__pad">
            <ol className="timeline">
              {c.nextDate && (
                <li className="is-next">
                  <time>{fmtDate(c.nextDate)} · upcoming</time>
                  <strong>{c.stage || 'Next hearing'}</strong>
                  <p>Listed before {c.court}.</p>
                </li>
              )}
              {history.map((h, i) => (
                <li key={h.id} className={i === 0 ? 'is-latest' : ''}>
                  <time>{fmtDate(h.date)}</time>
                  <button type="button" className="btn btn--ghost btn--sm btn--icon" style={{ float: 'right', width: 28, height: 28 }} onClick={() => removeHearing(h)} aria-label={`Remove hearing of ${fmtDate(h.date)}`} title="Remove this entry"><X /></button>
                  <strong>{h.purpose || 'Hearing'}</strong>
                  <p>{h.proceedings || '—'}</p>
                </li>
              ))}
            </ol>
            {!c.nextDate && history.length === 0 && <div className="empty">No hearings recorded yet. Use “Update next date” after each hearing.</div>}
          </div>
        </div>
        <div className="card">
          <div className="card__head"><h3>Case details</h3></div>
          <div className="card__pad">
            <dl className="kv" style={{ gridTemplateColumns: '120px 1fr' }}>
              <dt>Case no.</dt><dd className="mono">{c.caseNo}</dd>
              <dt>Type</dt><dd>{c.type || '—'}</dd>
              <dt>Court</dt><dd>{c.court}</dd>
              <dt>For</dt><dd>{c.client || '—'}</dd>
              <dt>Status</dt><dd><StatusBadge status={c.status} /></dd>
              {c.notes && <><dt>Notes</dt><dd style={{ whiteSpace: 'pre-line' }}>{c.notes}</dd></>}
            </dl>
            <hr className="divider" />
            <p className="muted" style={{ fontSize: 'var(--fs-xs)', margin: 0 }}>Other members can’t see your cases. Bar office admins given permission can see your cases and hearing dates, but never your private notes.</p>
          </div>
        </div>
      </div>

      {form && (
        <CaseForm mode={form} initial={c} onClose={() => setForm(null)}
          onSave={(x) => { q.setData(x); setForm(null); toast(form === 'update' ? 'Hearing recorded.' : 'Case updated.'); q.reload(); }} />
      )}
    </>
  );
}
