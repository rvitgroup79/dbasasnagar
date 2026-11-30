import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, CalendarCheck, Pencil, Trash2 } from 'lucide-react';
import { useCases, caseStore } from '../../lib/store';
import { fmtDate, relative } from '../../lib/dates';
import { StatusBadge, useToast } from '../../components/ui';
import CaseForm from './CaseForm';

export default function CaseDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const c = useCases().find((x) => x.id === id);
  const [form, setForm] = useState(null);

  if (!c) return <div className="card empty"><p>Case not found.</p><Link to="/diary/cases" className="btn">Back to diary</Link></div>;

  return (
    <>
      <Link to="/diary/cases" className="link-arrow" style={{ color: 'var(--muted)', marginBottom: 18 }}><ArrowLeft /> Back to My Cases</Link>
      <div className="app-head">
        <div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 8 }}>
            <span className="mono muted">{c.caseNo}</span><StatusBadge status={c.status} />
          </div>
          <h1>{c.title}</h1>
          <p>{c.type} · appearing for {c.client} · {c.court}</p>
        </div>
        <div className="toolbar">
          <button className="btn btn--ghost" onClick={() => { caseStore.remove(c.id); toast('Case removed from diary.'); nav('/diary/cases'); }}><Trash2 /> Delete</button>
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
          <div className="card__head"><h3>Hearing history</h3><span className="muted">{c.history.length} entries</span></div>
          <div className="card__pad">
            <ol className="timeline">
              {c.nextDate && (
                <li className="is-next">
                  <time>{fmtDate(c.nextDate)} · upcoming</time>
                  <strong>{c.stage}</strong>
                  <p>Listed before {c.court}.</p>
                </li>
              )}
              {c.history.map((h, i) => (
                <li key={h.date + i} className={i === 0 ? 'is-latest' : ''}>
                  <time>{fmtDate(h.date)}</time>
                  <strong>{h.purpose}</strong>
                  <p>{h.proceedings}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
        <div className="card">
          <div className="card__head"><h3>Case details</h3></div>
          <div className="card__pad">
            <dl className="kv" style={{ gridTemplateColumns: '120px 1fr' }}>
              <dt>Case no.</dt><dd className="mono">{c.caseNo}</dd>
              <dt>Type</dt><dd>{c.type}</dd>
              <dt>Court</dt><dd>{c.court}</dd>
              <dt>For</dt><dd>{c.client}</dd>
              <dt>Status</dt><dd><StatusBadge status={c.status} /></dd>
            </dl>
            <hr className="divider" />
            <p className="muted" style={{ fontSize: 'var(--fs-xs)', margin: 0 }}>Your diary is private. Neither the Bar office nor other members can see your cases.</p>
          </div>
        </div>
      </div>

      {form && (
        <CaseForm mode={form} initial={c} onClose={() => setForm(null)}
          onSave={(x) => { caseStore.upsert(x); setForm(null); toast(form === 'update' ? 'Hearing recorded.' : 'Case updated.'); }} />
      )}
    </>
  );
}
