import { useMemo, useState } from 'react';
import { COURTS, CASE_STATUSES } from '../../config/constants';
import { Drawer, useToast } from '../../components/ui';
import { api, useApi } from '../../lib/api';
import { iso, today } from '../../lib/dates';

/** Fixed courts plus any other court this advocate has used. */
export function useCourts(extra) {
  const q = useApi('/diary/courts');
  return useMemo(() => {
    const set = new Set([...COURTS, ...(q.data || [])]);
    if (extra) set.add(extra);
    return [...set];
  }, [q.data, extra]);
}

/**
 * Add / edit a case, or record a hearing ("update" mode):
 * the old Next date becomes the Pr. date and a new Next date is entered.
 * Saves through the API and calls onSave(savedCase).
 */
export default function CaseForm({ initial, mode = 'edit', onSave, onClose }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const blank = { caseNo: '', type: '', title: '', client: '', court: COURTS[0], prDate: '', nextDate: '', stage: '', status: 'Active', notes: '' };
  const [f, setF] = useState(() => {
    if (mode === 'update' && initial) return { ...initial, prDate: initial.nextDate || iso(today()), nextDate: '', proceedings: '' };
    return { ...blank, ...initial };
  });
  const courts = useCourts(initial?.court);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      let saved;
      if (mode === 'update') {
        saved = await api.post(`/diary/cases/${initial.id}/next-date`, {
          hearingDate: f.prDate,
          purpose: initial.stage || null,
          proceedings: f.proceedings || null,
          nextDate: f.status === 'Disposed' ? null : f.nextDate || null,
          nextPurpose: f.stage || null,
          court: f.court,
          status: f.status,
        });
      } else {
        const body = {
          caseNo: f.caseNo, type: f.type || null, title: f.title, client: f.client || null, court: f.court,
          prDate: f.prDate || null, nextDate: f.status === 'Disposed' ? null : f.nextDate || null,
          stage: f.stage || null, status: f.status, notes: f.notes || null,
        };
        saved = initial?.id ? await api.patch(`/diary/cases/${initial.id}`, body) : await api.post('/diary/cases', body);
      }
      await onSave(saved);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  const title = mode === 'update' ? 'Update next date' : initial?.id ? 'Edit case' : 'Add a case';
  const subtitle = mode === 'update' ? `${initial.caseNo} · ${initial.title}` : 'Fields marked * are required';

  return (
    <Drawer
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      footer={<><button className="btn" onClick={onClose} disabled={busy}>Cancel</button><button className="btn btn--primary" form="case-form" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></>}
    >
      <form id="case-form" onSubmit={submit} className="form-grid">
        {mode !== 'update' && (
          <>
            <div className="field span-2"><label htmlFor="cf-title">Case title<span className="req">*</span></label><input id="cf-title" className="input" required value={f.title} onChange={set('title')} placeholder="Party A vs. Party B" /></div>
            <div className="field"><label htmlFor="cf-no">Case no.<span className="req">*</span></label><input id="cf-no" className="input mono" required value={f.caseNo} onChange={set('caseNo')} placeholder="CS/1182/2024" /></div>
            <div className="field"><label htmlFor="cf-type">Case type</label><input id="cf-type" className="input" value={f.type || ''} onChange={set('type')} placeholder="Civil Suit" /></div>
            <div className="field"><label htmlFor="cf-client">Appearing for</label><input id="cf-client" className="input" value={f.client || ''} onChange={set('client')} placeholder="Plaintiff / Accused…" /></div>
          </>
        )}
        <div className={`field${mode === 'update' ? ' span-2' : ''}`}>
          <label htmlFor="cf-court">Court<span className="req">*</span></label>
          <select id="cf-court" className="select" value={f.court} onChange={set('court')}>{courts.map((c) => <option key={c}>{c}</option>)}</select>
        </div>
        <div className="field"><label htmlFor="cf-pr">{mode === 'update' ? 'Hearing date' : 'Pr. date (previous)'}<span className="req">*</span></label><input id="cf-pr" className="input" type="date" required value={f.prDate || ''} onChange={set('prDate')} /></div>
        <div className="field"><label htmlFor="cf-next">Next date</label><input id="cf-next" className="input" type="date" value={f.nextDate || ''} onChange={set('nextDate')} disabled={f.status === 'Disposed'} /></div>
        <div className="field"><label htmlFor="cf-stage">{mode === 'update' ? 'Next date for (stage / purpose)' : 'Stage / purpose'}</label><input id="cf-stage" className="input" value={f.stage || ''} onChange={set('stage')} placeholder="Evidence, arguments…" /></div>
        <div className="field"><label htmlFor="cf-status">Case status<span className="req">*</span></label>
          <select id="cf-status" className="select" value={f.status} onChange={set('status')}>{CASE_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        </div>
        {mode === 'update' && (
          <div className="field span-2"><label htmlFor="cf-proc">What happened today (one line is enough)</label><textarea id="cf-proc" className="textarea" value={f.proceedings} onChange={set('proceedings')} placeholder="e.g. PW-2 cross-examined. Adjourned for remaining evidence." /></div>
        )}
        {mode !== 'update' && (
          <div className="field span-2"><label htmlFor="cf-notes">Private notes</label><textarea id="cf-notes" className="textarea" rows={3} value={f.notes || ''} onChange={set('notes')} placeholder="Only you can see these." /></div>
        )}
      </form>
    </Drawer>
  );
}
