import { useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react';
import { api, useApi } from '../../lib/api';
import { forgetCourts } from '../../lib/courts';
import { Async, Drawer, useConfirm, useToast } from '../../components/ui';

/**
 * Admin → Website Content → Courts: the courts members choose from in their e-Diary (backend: /api/admin/courts).
 * Unlike the other tabs, each change is saved at once.
 */
export default function CaseCourts() {
  const toast = useToast();
  const confirm = useConfirm();
  const q = useApi('/admin/courts');
  const [form, setForm] = useState(null); // {} = a new court, or the court being edited
  const [busy, setBusy] = useState(null); // a court id, or 'order'

  /** One change: `change` saves it and updates the list. If it is refused, the list is loaded again. */
  const run = async (key, change) => {
    setBusy(key);
    try {
      await change();
      forgetCourts();
    } catch (err) {
      toast.error(err);
      q.reload();
    } finally {
      setBusy(null);
    }
  };

  const move = (list, i, by) => {
    const next = [...list];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    q.setData(next); // shown at once, then saved
    run('order', async () => q.setData(await api.put('/admin/courts/order', { ids: next.map((c) => c.id) })));
  };

  const toggle = (c) => run(c.id, async () => {
    const saved = await api.patch(`/admin/courts/${c.id}`, { active: !c.active });
    q.setData((list) => list.map((x) => (x.id === c.id ? saved : x)));
    toast(saved.active ? `“${saved.name}” is shown in the case form again.` : `“${saved.name}” is hidden from the case form.`);
  });

  const remove = async (c) => {
    if (!(await confirm({ title: 'Delete this court?', message: `“${c.name}” will be removed from the list. Cases already in this court keep its name. To stop offering it for now, hide it instead.`, confirmLabel: 'Delete', danger: true }))) return;
    run(c.id, async () => {
      await api.del(`/admin/courts/${c.id}`);
      q.setData((list) => list.filter((x) => x.id !== c.id));
      toast('Court deleted.');
    });
  };

  const saved = (court, isNew) => {
    q.setData((list) => (isNew ? [...list, court] : list.map((x) => (x.id === court.id ? court : x))));
    forgetCourts();
    setForm(null);
    toast(isNew ? `“${court.name}” added.` : 'Court saved.');
  };

  return (
    <>
      <div className="card__head">
        <span className="muted">The courts members choose from when they add a case to their e-Diary, in this order. Changes here are saved at once.</span>
        <button type="button" className="btn btn--sm btn--primary" onClick={() => setForm({})}><Plus /> Add court</button>
      </div>
      <Async state={q}>
        {(list) => (
          <div className="table-wrap">
            <table className="table table--stack legal-links">
              <thead><tr><th>Court</th><th>Case form</th><th /></tr></thead>
              <tbody>
                {list.map((c, i) => (
                  <tr key={c.id} className={c.active ? undefined : 'is-hidden'}>
                    <td data-label=""><strong>{c.name}</strong></td>
                    <td data-label="Case form">{c.active ? <span className="badge badge--ok">Shown</span> : <span className="badge badge--ink">Hidden</span>}</td>
                    <td data-label="" className="right">
                      <span className="legal-links__tools">
                        <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={`Move ${c.name} up`} title="Move up" disabled={i === 0 || busy === 'order'} onClick={() => move(list, i, -1)}><ArrowUp /></button>
                        <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={`Move ${c.name} down`} title="Move down" disabled={i === list.length - 1 || busy === 'order'} onClick={() => move(list, i, 1)}><ArrowDown /></button>
                        <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={c.active ? `Hide ${c.name}` : `Show ${c.name}`} title={c.active ? 'Hide from the case form' : 'Show in the case form'} disabled={busy === c.id} onClick={() => toggle(c)}>{c.active ? <EyeOff /> : <Eye />}</button>
                        <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={`Edit ${c.name}`} title="Edit" onClick={() => setForm(c)}><Pencil /></button>
                        <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={`Delete ${c.name}`} title="Delete" disabled={busy === c.id} onClick={() => remove(c)}><Trash2 /></button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Async>
      {form && <CourtDrawer court={form} onClose={() => setForm(null)} onSaved={saved} />}
    </>
  );
}

function CourtDrawer({ court, onClose, onSaved }) {
  const toast = useToast();
  const isNew = !court.id;
  const [error, setError] = useState(''); // under the name
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const body = { name: f.get('name'), active: f.get('active') === 'on' };
    setBusy(true);
    setError('');
    try {
      onSaved(isNew ? await api.post('/admin/courts', body) : await api.patch(`/admin/courts/${court.id}`, body), isNew);
    } catch (err) {
      const problem = Array.isArray(err.details) && err.details.find((d) => d.field === 'name');
      if (problem) {
        setError(problem.message);
        document.getElementById('ct-name')?.focus();
      } else toast.error(err);
      setBusy(false);
    }
  };

  return (
    <Drawer title={isNew ? 'Add court' : 'Edit court'} subtitle="e-Diary case form" onClose={onClose}
      footer={<><button className="btn" type="button" onClick={onClose}>Cancel</button><button className="btn btn--primary" type="submit" form="ct-form" disabled={busy}>{busy ? 'Saving…' : isNew ? 'Add court' : 'Save'}</button></>}>
      <form id="ct-form" className="form-grid" onSubmit={submit} noValidate>
        <div className="field span-2">
          <label htmlFor="ct-name">Name of the court<span className="req" aria-hidden="true">*</span></label>
          <input id="ct-name" name="name" className="input" maxLength={120} defaultValue={court.name} autoFocus autoComplete="off" placeholder="e.g. JMIC – Court No. 4" onChange={() => setError('')}
            aria-invalid={error ? true : undefined} aria-describedby={error ? 'ct-name-err' : undefined} />
          {error ? <span id="ct-name-err" className="field__error">{error}</span>
            : !isNew && <span className="field__hint">Cases already in members’ diaries keep the name they were saved with.</span>}
        </div>
        <label className="check span-2"><input type="checkbox" name="active" defaultChecked={court.active ?? true} /> Show in the case form</label>
      </form>
    </Drawer>
  );
}
