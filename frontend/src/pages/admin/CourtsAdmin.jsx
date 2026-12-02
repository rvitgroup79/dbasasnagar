import { useState } from 'react';
import { Camera, Plus, Save, Trash2 } from 'lucide-react';
import { api, formData, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { daysFrom, fmtDate, iso, today } from '../../lib/dates';
import { AppHead, Async, Drawer, useConfirm, useToast } from '../../components/ui';

const STATIONS = ['SAS Nagar', 'Kharar', 'Dera Bassi'];
const FIELDS = ['name', 'designation', 'room', 'location'];

export default function CourtsAdmin() {
  const toast = useToast();
  const { can } = useAuth();
  const canJudges = can('judges.edit');
  const canCal = can('calendar.edit');
  const [tab, setTab] = useState('judges');
  const judges = useApi('/judges');
  const leaves = useApi('/judges/leaves?when=all');
  const lok = useApi('/lok-adalat');

  const officers = (judges.data?.groups ?? []).flatMap((g) => g.officers);
  const [edits, setEdits] = useState({});
  const [saving, setSaving] = useState(false);
  const dirtyIds = Object.keys(edits).filter((id) => {
    const o = officers.find((x) => x.id === id);
    return o && FIELDS.some((k) => k in edits[id] && (edits[id][k] ?? '') !== (o[k] ?? ''));
  });

  const saveOfficers = async () => {
    if (!dirtyIds.length) { toast('No changes to save.'); return; }
    setSaving(true);
    let done = 0;
    try {
      for (const id of dirtyIds) {
        await api.patch(`/judges/${encodeURIComponent(id)}`, edits[id]);
        done += 1;
        setEdits((e) => { const n = { ...e }; delete n[id]; return n; });
      }
      toast('Saved. The website is updated.');
    } catch (err) {
      toast.error(done ? `${done} saved, then: ${err.message}` : err);
    } finally {
      setSaving(false);
      judges.reload();
    }
  };

  const upcomingLeaves = (leaves.data ?? []).filter((l) => l.to >= iso(today())).length;

  return (
    <>
      <AppHead title="Judicial Officers, Leave & Lok Adalat" sub="Judicial officers, judges on leave (posted by the Secretary) and National Lok Adalat dates shown on the website."
        actions={tab === 'judges' && canJudges && <button className="btn btn--primary" disabled={saving || !dirtyIds.length} onClick={saveOfficers}><Save /> {saving ? 'Saving…' : 'Save changes'}</button>} />
      <div className="card">
        <div className="tabs" role="tablist" style={{ padding: '0 12px' }}>
          <button role="tab" aria-selected={tab === 'judges'} onClick={() => setTab('judges')}>Judicial Officers<span className="count">{officers.length}</span></button>
          <button role="tab" aria-selected={tab === 'leave'} onClick={() => setTab('leave')}>Judges on leave<span className="count">{upcomingLeaves}</span></button>
          <button role="tab" aria-selected={tab === 'lok'} onClick={() => setTab('lok')}>National Lok Adalat<span className="count">{lok.data?.length ?? 0}</span></button>
        </div>

        {tab === 'leave' && <LeaveTab q={leaves} officers={officers} canEdit={canJudges} />}
        {tab === 'judges' && (
          <Async state={judges}>
            {(d) => <OfficersTab groups={d.groups} source={d.source} edits={edits} setEdits={setEdits} canEdit={canJudges} reload={judges.reload} />}
          </Async>
        )}
        {tab === 'lok' && <LokTab q={lok} canEdit={canCal} />}
      </div>
    </>
  );
}

function OfficersTab({ groups, source, edits, setEdits, canEdit, reload }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(null);
  const [adding, setAdding] = useState(false);
  const val = (o, k) => (edits[o.id] && k in edits[o.id] ? edits[o.id][k] : o[k]) ?? '';
  const set = (o, k) => (e) => setEdits((x) => ({ ...x, [o.id]: { ...x[o.id], [k]: e.target.value } }));

  const photo = async (o, e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(o.id);
    try {
      await api.patch(`/judges/${encodeURIComponent(o.id)}`, formData({ photo: file }));
      toast('Photo updated.');
      reload();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  const remove = async (o) => {
    if (!(await confirm({ message: `Remove ${o.name} from the list (e.g. after a transfer)? Past leave records are kept.`, confirmLabel: 'Remove', danger: true }))) return;
    setBusy(o.id);
    try {
      await api.del(`/judges/${encodeURIComponent(o.id)}`);
      toast('Removed from the website list.');
      reload();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      {groups.length === 0 ? <div className="empty"><p>No judicial officers listed yet.</p></div> : (
        <div className="table-wrap">
          <table className="table table--stack">
            <thead><tr><th>Photo</th><th>Name</th><th>Designation</th><th>Room</th><th>Location</th><th /></tr></thead>
            {groups.map((g) => (
              <tbody key={g.group}>
                <tr><td colSpan={6} className="strong" style={{ background: 'var(--paper, transparent)', fontSize: 'var(--fs-sm)' }}>{g.group}</td></tr>
                {g.officers.map((j) => (
                  <tr key={j.id}>
                    <td data-label="">
                      <label style={{ cursor: canEdit ? 'pointer' : 'default', display: 'inline-flex' }} title={canEdit ? 'Change photo' : undefined}>
                        {canEdit && <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy === j.id} onChange={(e) => photo(j, e)} />}
                        {j.photo ? <img src={j.photo} alt="" width="40" height="50" style={{ borderRadius: 4, objectFit: 'cover' }} /> : canEdit ? <span className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }}><Camera /></span> : <span className="muted">—</span>}
                      </label>
                    </td>
                    <td data-label="Name"><input className="input input--sm" value={val(j, 'name')} onChange={set(j, 'name')} disabled={!canEdit} aria-label="Name" /></td>
                    <td data-label="Designation"><input className="input input--sm" value={val(j, 'designation')} onChange={set(j, 'designation')} disabled={!canEdit} aria-label="Designation" /></td>
                    <td data-label="Room" style={{ width: 90 }}><input className="input input--sm mono" value={val(j, 'room')} onChange={set(j, 'room')} disabled={!canEdit} aria-label="Court room" /></td>
                    <td data-label="Location"><input className="input input--sm" value={val(j, 'location')} onChange={set(j, 'location')} disabled={!canEdit} aria-label="Location" /></td>
                    <td data-label="" className="right">{canEdit && <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Remove" disabled={busy === j.id} onClick={() => remove(j)}><Trash2 /></button>}</td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      )}
      <div className="pagination">
        {canEdit ? <button className="btn btn--ghost btn--sm" onClick={() => setAdding(true)}><Plus /> Add an officer</button> : <span />}
        <span>Update after every transfer order{source ? <> — <a href={source} target="_blank" rel="noreferrer">official list</a></> : ''}.</span>
      </div>
      {adding && <OfficerForm groups={groups.map((g) => g.group)} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />}
    </>
  );
}

function OfficerForm({ groups, onClose, onSaved }) {
  const toast = useToast();
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const fields = Object.fromEntries(['name', 'designation', 'room', 'location', 'group', 'station'].map((k) => [k, f.get(k).trim()]));
    setBusy(true);
    try {
      await api.post('/judges', formData({ ...fields, photo: file }));
      toast('Judicial officer added to the website list.');
      onSaved();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer title="Add judicial officer" onClose={onClose}
      footer={<><button className="btn" type="button" onClick={onClose}>Cancel</button><button className="btn btn--primary" type="submit" form="jo-form" disabled={busy}>{busy ? 'Saving…' : 'Add'}</button></>}>
      <form id="jo-form" className="form-grid" onSubmit={submit}>
        <div className="field span-2"><label htmlFor="jo-n">Name</label><input id="jo-n" name="name" className="input" required maxLength={120} placeholder="e.g. Sh. Full Name" /></div>
        <div className="field span-2"><label htmlFor="jo-d">Designation</label><input id="jo-d" name="designation" className="input" required maxLength={160} placeholder="e.g. Civil Judge (Jr. Div.)" /></div>
        <div className="field"><label htmlFor="jo-r">Court room</label><input id="jo-r" name="room" className="input mono" maxLength={20} /></div>
        <div className="field"><label htmlFor="jo-l">Location</label><input id="jo-l" name="location" className="input" maxLength={120} placeholder="e.g. Block B, 1st floor" /></div>
        <div className="field"><label htmlFor="jo-g">Group</label>
          <input id="jo-g" name="group" className="input" list="jo-groups" required maxLength={160} defaultValue={groups[0] ?? ''} />
          <datalist id="jo-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
        </div>
        <div className="field"><label htmlFor="jo-s">Station</label><select id="jo-s" name="station" className="select">{STATIONS.map((s) => <option key={s}>{s}</option>)}</select></div>
        <label className="dropzone span-2">
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          <Camera /><strong>{file ? file.name : 'Photo (optional)'}</strong><span>JPG or PNG</span>
        </label>
      </form>
    </Drawer>
  );
}

function LeaveTab({ q, officers, canEdit }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const addLeave = async (e) => {
    e.preventDefault();
    const form = e.target;
    const f = new FormData(form);
    const body = { officer: f.get('officer'), from: f.get('from'), to: f.get('to') || f.get('from'), note: f.get('note').trim() };
    setBusy(true);
    try {
      await api.post('/judges/leaves', body);
      form.reset();
      toast('Leave posted on the website. Members can be told on WhatsApp from Send WhatsApp / Notice.');
      q.reload();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (l) => {
    if (!(await confirm({ message: `Remove the leave entry for ${l.name}?`, confirmLabel: 'Remove', danger: true }))) return;
    setBusyId(l.id);
    try {
      await api.del(`/judges/leaves/${l.id}`);
      toast('Leave removed from the website.');
      q.setData((list) => list.filter((x) => x.id !== l.id));
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyId(null);
    }
  };

  const t = iso(today());
  return (
    <>
      {canEdit && (
        <form className="card__pad form-grid leave-form" onSubmit={addLeave}>
          <div className="field span-2"><label htmlFor="lv-c">Judicial officer</label>
            <select id="lv-c" name="officer" className="select" required>{officers.map((o) => <option key={o.id} value={o.id}>{o.name} — {o.designation}{o.room ? `, Room ${o.room}` : ''} ({o.station})</option>)}</select>
          </div>
          <div className="field"><label htmlFor="lv-f">From</label><input id="lv-f" name="from" type="date" className="input" required defaultValue={t} /></div>
          <div className="field"><label htmlFor="lv-t">To</label><input id="lv-t" name="to" type="date" className="input" /></div>
          <div className="field span-2"><label htmlFor="lv-n">Note for advocates</label><input id="lv-n" name="note" className="input" maxLength={500} placeholder="e.g. Link officer: ASJ – II, Room 103" /></div>
          <div className="span-2"><button className="btn btn--primary" type="submit" disabled={busy || !officers.length}><Plus /> {busy ? 'Posting…' : 'Post leave'}</button></div>
        </form>
      )}
      <Async state={q}>
        {(leaves) => (leaves.length === 0 ? <div className="empty"><p>No leave has been posted.</p></div> : (
          <div className="table-wrap">
            <table className="table table--stack">
              <thead><tr><th>Judicial officer</th><th>Dates</th><th>Note</th><th>Status</th><th /></tr></thead>
              <tbody>
                {[...leaves].sort((a, b) => b.from.localeCompare(a.from)).map((l) => (
                  <tr key={l.id}>
                    <td data-label="Officer"><span className="strong">{l.name}</span><span className="sub">{l.designation}{l.room ? ` · Room ${l.room}` : ''} · posted by {l.by}</span></td>
                    <td data-label="Dates">{l.from === l.to ? fmtDate(l.from) : `${fmtDate(l.from)} – ${fmtDate(l.to)}`}</td>
                    <td data-label="Note">{l.note || '—'}</td>
                    <td data-label="Status">{l.today ? <span className="badge badge--warn">On leave today</span> : l.to < t ? <span className="badge badge--ink">Over</span> : <span className="badge badge--info">Upcoming</span>}</td>
                    <td data-label="" className="right">{canEdit && <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Remove" disabled={busyId === l.id} onClick={() => remove(l)}><Trash2 /></button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </Async>
    </>
  );
}

function LokTab({ q, canEdit }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [busyId, setBusyId] = useState(null);
  const [adding, setAdding] = useState(false);

  const run = async (id, fn, msg) => {
    setBusyId(id);
    try { await fn(); toast(msg); q.reload(); } catch (err) { toast.error(err); q.reload(); } finally { setBusyId(null); }
  };

  const change = (l, date) => {
    if (!date || date === l.date) return;
    run(l.id, () => api.patch(`/lok-adalat/${l.id}`, { date }), `${l.no} Lok Adalat moved to ${fmtDate(date)}.`);
  };
  const remove = async (l) => {
    if (!(await confirm({ message: `Remove the ${l.no} Lok Adalat (${fmtDate(l.date)})?`, confirmLabel: 'Remove', danger: true }))) return;
    run(l.id, () => api.del(`/lok-adalat/${l.id}`), 'Lok Adalat date removed.');
  };
  const add = async (e) => {
    e.preventDefault();
    const form = e.target;
    const f = new FormData(form);
    setAdding(true);
    try {
      await api.post('/lok-adalat', { no: f.get('no').trim(), date: f.get('date') });
      form.reset();
      toast('Lok Adalat date added to the website.');
      q.reload();
    } catch (err) {
      toast.error(err);
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="card__pad" style={{ display: 'grid', gap: 12, maxWidth: 640 }}>
      <Async state={q}>
        {(list) => (list.length === 0 ? <p className="muted" style={{ margin: 0 }}>No Lok Adalat dates entered.</p> : list.map((l) => (
          <div key={l.id} style={{ display: 'grid', gridTemplateColumns: '120px 1fr auto auto', gap: 12, alignItems: 'center' }}>
            <strong>{l.no} Lok Adalat</strong>
            <input className="input" type="date" defaultValue={l.date} key={l.date} disabled={!canEdit || busyId === l.id} onBlur={(e) => change(l, e.target.value)} aria-label={`${l.no} Lok Adalat date`} />
            {daysFrom(l.date) < 0 ? <span className="badge badge--ink">Held</span> : <span className="badge badge--info">Scheduled</span>}
            {canEdit ? <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Remove" disabled={busyId === l.id} onClick={() => remove(l)}><Trash2 /></button> : <span />}
          </div>
        )))}
      </Async>
      {canEdit && (
        <form onSubmit={add} style={{ display: 'grid', gridTemplateColumns: '120px 1fr auto', gap: 12, alignItems: 'end', marginTop: 8 }}>
          <div className="field"><label htmlFor="la-no">No.</label><input id="la-no" name="no" className="input" required maxLength={10} placeholder="e.g. 1st" /></div>
          <div className="field"><label htmlFor="la-d">Date</label><input id="la-d" name="date" type="date" className="input" required /></div>
          <button className="btn btn--primary" type="submit" disabled={adding}><Plus /> {adding ? 'Adding…' : 'Add date'}</button>
        </form>
      )}
      <p className="muted" style={{ fontSize: 'var(--fs-sm)', margin: 0 }}>Changing a date saves as soon as you leave the date box.</p>
    </div>
  );
}
