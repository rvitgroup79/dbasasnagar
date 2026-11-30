import { useState } from 'react';
import { COURTS, STATUSES } from '../../data/cases';
import { Drawer } from '../../components/ui';
import { iso, today } from '../../lib/dates';

/**
 * Add / edit a case, or record a hearing ("update" mode):
 * the old Next date becomes the Pr. date and a new Next date is entered.
 */
export default function CaseForm({ initial, mode = 'edit', onSave, onClose }) {
  const blank = { caseNo: '', type: '', title: '', client: '', court: COURTS[0], prDate: '', nextDate: '', stage: '', status: 'Active', history: [] };
  const [f, setF] = useState(() => {
    if (mode === 'update' && initial) return { ...initial, prDate: initial.nextDate || iso(today()), nextDate: '', proceedings: '' };
    return { ...blank, ...initial };
  });
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const submit = (e) => {
    e.preventDefault();
    const out = { ...f, id: f.id || `c${Date.now()}` };
    if (mode === 'update') {
      out.history = [{ date: f.prDate, purpose: f.stage, proceedings: f.proceedings || '—' }, ...(initial.history || [])];
      delete out.proceedings;
    }
    if (out.status === 'Disposed') out.nextDate = null;
    onSave(out);
  };

  const title = mode === 'update' ? 'Update next date' : initial?.id ? 'Edit case' : 'Add a case';
  const subtitle = mode === 'update' ? `${initial.caseNo} · ${initial.title}` : 'Fields marked * are required';

  return (
    <Drawer
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--primary" form="case-form" type="submit">Save</button></>}
    >
      <form id="case-form" onSubmit={submit} className="form-grid">
        {mode !== 'update' && (
          <>
            <div className="field span-2"><label htmlFor="cf-title">Case title<span className="req">*</span></label><input id="cf-title" className="input" required value={f.title} onChange={set('title')} placeholder="Party A vs. Party B" /></div>
            <div className="field"><label htmlFor="cf-no">Case no.<span className="req">*</span></label><input id="cf-no" className="input mono" required value={f.caseNo} onChange={set('caseNo')} placeholder="CS/1182/2024" /></div>
            <div className="field"><label htmlFor="cf-type">Case type</label><input id="cf-type" className="input" value={f.type} onChange={set('type')} placeholder="Civil Suit" /></div>
            <div className="field"><label htmlFor="cf-client">Appearing for</label><input id="cf-client" className="input" value={f.client} onChange={set('client')} placeholder="Plaintiff / Accused…" /></div>
          </>
        )}
        <div className={`field${mode === 'update' ? ' span-2' : ''}`}>
          <label htmlFor="cf-court">Court<span className="req">*</span></label>
          <select id="cf-court" className="select" value={f.court} onChange={set('court')}>{COURTS.map((c) => <option key={c}>{c}</option>)}</select>
        </div>
        <div className="field"><label htmlFor="cf-pr">Pr. date (previous)<span className="req">*</span></label><input id="cf-pr" className="input" type="date" required value={f.prDate || ''} onChange={set('prDate')} /></div>
        <div className="field"><label htmlFor="cf-next">Next date</label><input id="cf-next" className="input" type="date" value={f.nextDate || ''} onChange={set('nextDate')} /></div>
        <div className="field"><label htmlFor="cf-stage">Stage / purpose</label><input id="cf-stage" className="input" value={f.stage} onChange={set('stage')} placeholder="Evidence, arguments…" /></div>
        <div className="field"><label htmlFor="cf-status">Case status<span className="req">*</span></label>
          <select id="cf-status" className="select" value={f.status} onChange={set('status')}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        </div>
        {mode === 'update' && (
          <div className="field span-2"><label htmlFor="cf-proc">What happened today (one line is enough)</label><textarea id="cf-proc" className="textarea" value={f.proceedings} onChange={set('proceedings')} placeholder="e.g. PW-2 cross-examined. Adjourned for remaining evidence." /></div>
        )}
      </form>
    </Drawer>
  );
}
