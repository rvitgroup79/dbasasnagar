import { useEffect, useRef, useState } from 'react';
import { Camera, Plus, Save, Trash2 } from 'lucide-react';
import { api, formData, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { daysFrom, fmtDate, iso, parse, today } from '../../lib/dates';
import { AppHead, Async, Drawer, useConfirm, useToast } from '../../components/ui';
import DateInput from '../../components/DateInput';

const FIELDS = ['name', 'designation', 'room', 'location'];
const LEAVE_PAGE_SIZE = 10; // leave entries per page in the Judges on leave list
const OFFICER_PAGE_SIZE = 10; // officers per page in the Judicial Officers list

export default function CourtsAdmin() {
  const toast = useToast();
  const { can } = useAuth();
  const canJudges = can('judges.edit');
  const canCal = can('calendar.edit');
  const [tab, setTab] = useState('judges');
  const judges = useApi('/judges');
  const [officerPage, setOfficerPage] = useState(1);
  const [leavePage, setLeavePage] = useState(1);
  const leaves = useApi(`/judges/leaves?when=all&page=${leavePage}&pageSize=${LEAVE_PAGE_SIZE}`);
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

  const upcomingLeaves = leaves.data?.upcoming ?? 0; // from today on, across all pages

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

        {tab === 'leave' && <LeaveTab q={leaves} page={leavePage} setPage={setLeavePage} officers={officers} canEdit={canJudges} />}
        {tab === 'judges' && (
          <Async state={judges}>
            {(d) => <OfficersTab groups={d.groups} page={officerPage} setPage={setOfficerPage} edits={edits} setEdits={setEdits} canEdit={canJudges} reload={judges.reload} />}
          </Async>
        )}
        {tab === 'lok' && <LokTab q={lok} canEdit={canCal} />}
      </div>
    </>
  );
}

function OfficersTab({ groups, page, setPage, edits, setEdits, canEdit, reload }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(null);
  const [adding, setAdding] = useState(false);
  const [showId, setShowId] = useState(null); // an officer just added: open the page they are on
  const val = (o, k) => (edits[o.id] && k in edits[o.id] ? edits[o.id][k] : o[k]) ?? '';

  // Pages are made here from the full list, which this screen needs anyway (leave form, name check,
  // Save changes). Unsaved edits are kept per officer, so they stay while moving between pages.
  const all = groups.flatMap((g) => g.officers);
  const pages = Math.max(1, Math.ceil(all.length / OFFICER_PAGE_SIZE));
  const current = Math.min(page, pages); // the last officer of the last page removed: show the page before
  const start = (current - 1) * OFFICER_PAGE_SIZE;
  const shown = all.slice(start, start + OFFICER_PAGE_SIZE);
  const pageGroups = []; // this page's officers under their group headings
  for (const o of shown) {
    let g = pageGroups.at(-1);
    if (g?.group !== o.group) pageGroups.push((g = { group: o.group, continued: !pageGroups.length && all[start - 1]?.group === o.group, officers: [] }));
    g.officers.push(o);
  }
  useEffect(() => { if (page > pages) setPage(pages); }, [page, pages, setPage]);
  useEffect(() => {
    if (!showId) return;
    const i = all.findIndex((o) => o.id === showId);
    if (i >= 0) { setPage(Math.floor(i / OFFICER_PAGE_SIZE) + 1); setShowId(null); } // once the reloaded list has them
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showId, groups]);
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
            {pageGroups.map((g) => (
              <tbody key={g.group}>
                <tr><td colSpan={6} className="strong" style={{ background: 'var(--paper, transparent)', fontSize: 'var(--fs-sm)' }}>{g.group}{g.continued && <span className="muted" style={{ fontWeight: 400 }}> (continued)</span>}</td></tr>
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
      {all.length > 0 && <Pager d={{ items: shown, total: all.length, page: current, pageSize: OFFICER_PAGE_SIZE, pages }} setPage={setPage} label="officers" />}
      <div className="pagination">
        {canEdit ? <button className="btn btn--ghost btn--sm" onClick={() => setAdding(true)}><Plus /> Add an officer</button> : <span />}
      </div>
      {adding && <OfficerForm officers={all} onClose={() => setAdding(false)} onSaved={(o) => { setAdding(false); setShowId(o?.id ?? null); reload(); }} />}
    </>
  );
}

// The same rules (and messages) as the API (backend routes/judges.js), checked here first so
// every problem shows under its own field at once.
const OFFICER_MSG = {
  name: 'Enter the officer’s name, e.g. Sh. Harpreet Singh.',
  designation: 'Enter the designation, e.g. Civil Judge (Jr. Div.).',
  group: 'Choose the group.',
  room: 'Use only letters, numbers, spaces and / - .',
};
const ROOM_RE = /^[A-Za-z0-9 ./-]+$/;
const PHOTO_TYPES = ['jpg', 'jpeg', 'png', 'webp'];
const PHOTO_MAX_MB = 8;
/** The only station offered when adding a judicial officer. */
const ADD_STATION = 'SAS Nagar';
const OFFICER_FIELDS = ['name', 'designation', 'group', 'station', 'room', 'location', 'photo']; // form order: the first problem gets the cursor
/** "Sh. Harpreet Singh" → "harpreet-singh" — how the API compares names (Sh./Smt./Ms./Mr./Dr., case and punctuation ignored). */
const officerKey = (name) => name.toLowerCase().replace(/^(sh|smt|ms|mr|dr)\.?\s+/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function photoProblem(file) {
  const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '';
  if (!PHOTO_TYPES.includes(ext)) return 'Choose a JPG, PNG or WebP image.';
  if (file.size > PHOTO_MAX_MB * 1024 * 1024) return `This photo is ${(file.size / 1024 / 1024).toFixed(1)} MB. Use one under ${PHOTO_MAX_MB} MB.`;
  return null;
}

/** → { field: message } */
function checkOfficer(f, file, officers) {
  const e = {};
  const v = (k) => String(f[k] ?? '').trim();
  const named = (k, max) => {
    if (!v(k) || !/\p{L}/u.test(v(k))) e[k] = OFFICER_MSG[k];
    else if (v(k).length > max) e[k] = `Use at most ${max} characters.`;
  };
  named('name', 120);
  const key = officerKey(v('name'));
  const same = !e.name && key && officers.find((o) => officerKey(o.name) === key);
  if (same) e.name = `${same.name} (${same.designation}) is already in the list.`;
  named('designation', 160);
  if (!v('group')) e.group = OFFICER_MSG.group;
  if (!v('station')) e.station = 'Choose the station.';
  if (v('room').length > 20) e.room = 'Use at most 20 characters.';
  else if (v('room') && !ROOM_RE.test(v('room'))) e.room = OFFICER_MSG.room;
  if (v('location').length > 120) e.location = 'Use at most 120 characters.';
  const photo = file && photoProblem(file);
  if (photo) e.photo = photo;
  return e;
}

function OfficerForm({ officers, onClose, onSaved }) {
  const toast = useToast();
  const groupsQ = useApi('/judges/groups'); // CourtGroup table
  const groups = groupsQ.data?.groups;
  const stationsQ = useApi('/judges/stations'); // CourtStation table
  // New officers are added to SAS Nagar only. The other stations' officers stay on the public list.
  const all = stationsQ.data?.stations;
  const stations = all && (all.some((s) => s.name === ADD_STATION) ? all.filter((s) => s.name === ADD_STATION) : all);
  const [f, setF] = useState({ name: '', designation: '', room: '', location: '', group: '', station: '' }); // station '' = the first in the list
  const [file, setFile] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const formRef = useRef(null);
  const station = f.station || stations?.[0]?.name || '';

  const clearError = (k) => fieldErrors[k] && setFieldErrors((errs) => { const n = { ...errs }; delete n[k]; return n; });
  const set = (k) => (e) => { const value = e.target.value; setF((x) => ({ ...x, [k]: value })); clearError(k); };
  const choosePhoto = (e) => {
    const chosen = e.target.files?.[0] || null;
    e.target.value = ''; // so the same file can be chosen again after Remove
    setFile(chosen);
    const problem = chosen && photoProblem(chosen);
    if (problem) setFieldErrors((errs) => ({ ...errs, photo: problem })); else clearError('photo');
  };
  const removePhoto = () => { setFile(null); clearError('photo'); };
  // Mark the fields and put the cursor in the first one.
  const showFieldErrors = (errs) => {
    setFieldErrors(errs);
    const first = OFFICER_FIELDS.find((k) => errs[k]);
    requestAnimationFrame(() => formRef.current?.elements.namedItem(first)?.focus?.());
  };
  const invalid = (k) => (fieldErrors[k] ? { 'aria-invalid': true, 'aria-describedby': `jo-err-${k}` } : {});
  const errorFor = (k) => fieldErrors[k] && <span id={`jo-err-${k}`} className="field__error">{fieldErrors[k]}</span>;

  const submit = async (e) => {
    e.preventDefault();
    const fields = Object.fromEntries(Object.entries({ ...f, station }).map(([k, v]) => [k, v.trim()]));
    const errs = checkOfficer(fields, file, officers);
    if (Object.keys(errs).length) { showFieldErrors(errs); return; }
    setBusy(true);
    try {
      const added = await api.post('/judges', formData({ ...fields, photo: file }));
      toast('Judicial officer added to the website list.');
      onSaved(added);
    } catch (err) {
      // Field problems (and "already in the list") go under their fields; anything else in a toast.
      const details = Array.isArray(err.details) ? err.details : [];
      if (details.length && details.every((d) => OFFICER_FIELDS.includes(d.field))) {
        const errs2 = {};
        details.forEach((d) => { errs2[d.field] ??= d.message; });
        showFieldErrors(errs2);
      } else if (!details.length && file && /file/i.test(err.message)) {
        showFieldErrors({ photo: err.message }); // the upload itself was refused (type or size)
      } else {
        toast.error(err);
      }
    } finally {
      setBusy(false);
    }
  };

  const req = <span className="req" aria-hidden="true">*</span>;
  return (
    <Drawer title="Add judicial officer" subtitle="Fields marked * are required" onClose={onClose}
      footer={<><button className="btn" type="button" onClick={onClose} disabled={busy}>Cancel</button><button className="btn btn--primary" type="submit" form="jo-form" disabled={busy || !stations?.length || !groups?.length}>{busy ? 'Saving…' : 'Add'}</button></>}>
      <form id="jo-form" ref={formRef} className="form-grid" onSubmit={submit} noValidate>
        <div className="field span-2"><label htmlFor="jo-n">Name{req}</label>
          <input id="jo-n" name="name" className="input" required maxLength={120} placeholder="e.g. Sh. Harpreet Singh" value={f.name} onChange={set('name')} {...invalid('name')} />
          {errorFor('name')}
        </div>
        <div className="field span-2"><label htmlFor="jo-d">Designation{req}</label>
          <input id="jo-d" name="designation" className="input" required maxLength={160} placeholder="e.g. Civil Judge (Jr. Div.)" value={f.designation} onChange={set('designation')} {...invalid('designation')} />
          {errorFor('designation')}
        </div>
        <div className="field span-2"><label htmlFor="jo-g">Group{req}</label>
          <select id="jo-g" name="group" className="select" required value={f.group} onChange={set('group')} {...invalid('group')}
            {...(!fieldErrors.group && groupsQ.error && { 'aria-describedby': 'jo-g-msg' })}>
            <option value="" disabled>{groupsQ.error ? 'Groups could not be loaded' : !groups ? 'Loading groups…' : groups.length ? 'Choose a group…' : 'No groups available'}</option>
            {groups?.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
          {errorFor('group') || (groupsQ.error
            ? <span id="jo-g-msg" className="field__error">Could not load the groups. Close this and try again.</span>
            : <span className="field__hint">The heading the officer is listed under on the website.</span>)}
        </div>
        <div className="field"><label htmlFor="jo-s">Station{req}</label>
          <select id="jo-s" name="station" className="select" required value={station} onChange={set('station')} {...invalid('station')}
            {...(!fieldErrors.station && stationsQ.error && { 'aria-describedby': 'jo-s-msg' })}>
            {!stations?.length && <option value="" disabled>{stationsQ.error ? 'Stations could not be loaded' : stations ? 'No stations available' : 'Loading stations…'}</option>}
            {stations?.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
          </select>
          {errorFor('station') || (stationsQ.error && <span id="jo-s-msg" className="field__error">Could not load the stations. Close this and try again.</span>)}
        </div>
        <div className="field"><label htmlFor="jo-r">Court room</label>
          <input id="jo-r" name="room" className="input mono" maxLength={20} placeholder="e.g. 7 or 12-A" value={f.room} onChange={set('room')} {...invalid('room')} />
          {errorFor('room')}
        </div>
        <div className="field span-2"><label htmlFor="jo-l">Location</label>
          <input id="jo-l" name="location" className="input" maxLength={120} placeholder="e.g. Block B, 1st floor" value={f.location} onChange={set('location')} {...invalid('location')} />
          {errorFor('location')}
        </div>
        <div className="field span-2">
          <span className="field__label">Photo (optional)</span>
          <label className={`dropzone${fieldErrors.photo ? ' dropzone--invalid' : ''}`}>
            <input type="file" name="photo" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" className="sr-only" onChange={choosePhoto} {...invalid('photo')} />
            <Camera /><strong>{file ? file.name : 'Choose a photo'}</strong><span>JPG, PNG or WebP · up to {PHOTO_MAX_MB} MB</span>
          </label>
          {errorFor('photo')}
          {file && <button type="button" className="link-btn" style={{ alignSelf: 'flex-start', padding: 0, fontSize: 'var(--fs-sm)' }} onClick={removePhoto}>Remove photo</button>}
        </div>
      </form>
    </Drawer>
  );
}

// Judges' leave form: the same rules as the API (backend routes/judges.js), shown under each field.
const LEAVE_FIELDS = ['officer', 'from', 'to', 'note']; // form order: the first problem gets the cursor
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/; // DateInput gives YYYY-MM-DD, or the typed text if it is not a real date
const REAL_DATE = 'Enter a real date as dd/mm/yyyy, e.g. 15/12/2026.';
const dmy = (s) => s.split('-').reverse().join('/');
const leaveDays = (from, to) => Math.round((parse(to) - parse(from)) / 86400000) + 1;

/** → { field: message } */
function checkLeave({ officer, from, to }) {
  const e = {};
  if (!officer) e.officer = 'Choose the judicial officer.';
  if (!from) e.from = 'Enter the first day of leave.';
  else if (!ISO_DATE.test(from)) e.from = REAL_DATE;
  if (to && !ISO_DATE.test(to)) e.to = REAL_DATE;
  else if (to && ISO_DATE.test(from) && to < from) e.to = `Can’t be before the From date (${dmy(from)}).`;
  return e;
}

function LeaveTab({ q, page, setPage, officers, canEdit }) {
  const toast = useToast();
  const confirm = useConfirm();
  const t = iso(today());
  const [from, setFrom] = useState(t);
  const [to, setTo] = useState(''); // empty = a one-day leave
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const formRef = useRef(null);

  // A page left empty (its last entry removed, here or by another admin): go back to the last page.
  useEffect(() => {
    if (q.data && !q.data.items.length && q.data.page > 1) setPage(Math.max(1, q.data.pages));
  }, [q.data, setPage]);

  const clearError = (k) => fieldErrors[k] && setFieldErrors((errs) => { const n = { ...errs }; delete n[k]; return n; });
  // Mark the fields and put the cursor in the first one (for a date: its text box).
  const showFieldErrors = (errs) => {
    setFieldErrors(errs);
    const first = LEAVE_FIELDS.find((k) => errs[k]);
    requestAnimationFrame(() => {
      let el = formRef.current?.elements.namedItem(first);
      if (el?.type === 'hidden') el = el.parentElement.querySelector('input:not([type=hidden])');
      el?.focus?.();
    });
  };
  const invalid = (k) => (fieldErrors[k] ? { 'aria-invalid': true, 'aria-describedby': `lv-err-${k}` } : {});
  const errorFor = (k) => fieldErrors[k] && <span id={`lv-err-${k}`} className="field__error">{fieldErrors[k]}</span>;

  const addLeave = async (e) => {
    e.preventDefault();
    const form = e.target;
    const f = new FormData(form);
    const officer = f.get('officer') || '';
    const errs = checkLeave({ officer, from, to });
    if (Object.keys(errs).length) { showFieldErrors(errs); return; }
    const body = { officer, from, to: to || from, note: f.get('note').trim() };
    setBusy(true);
    try {
      await api.post('/judges/leaves', body);
      form.reset();
      setFrom(t);
      setTo('');
      setFieldErrors({});
      toast('Leave posted on the website. Members can be emailed from Send Notice.');
      if (page === 1) q.reload(); else setPage(1); // latest dates are on page 1
    } catch (err) {
      const details = Array.isArray(err.details) ? err.details : [];
      if (details.length && details.every((d) => LEAVE_FIELDS.includes(d.field))) {
        const errs2 = {};
        details.forEach((d) => { errs2[d.field] ??= d.message; });
        showFieldErrors(errs2);
      } else {
        toast.error(err);
      }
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
      q.reload(); // the next entry moves up into this page, and the counts change
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyId(null);
    }
  };

  const req = <span className="req" aria-hidden="true">*</span>;
  const range = ISO_DATE.test(from) && ISO_DATE.test(to) && to >= from ? leaveDays(from, to) : 0;
  return (
    <>
      {canEdit && (
        <form ref={formRef} className="card__pad form-grid leave-form" onSubmit={addLeave} noValidate>
          <div className="field span-2"><label htmlFor="lv-c">Judicial officer{req}</label>
            {/* No officer is chosen at first (nor after posting), so an extra click cannot post leave for whoever is first in the list. */}
            <select id="lv-c" name="officer" className="select" required defaultValue="" onChange={() => clearError('officer')} {...invalid('officer')}>
              <option value="" disabled>Choose a judicial officer…</option>
              {officers.map((o) => <option key={o.id} value={o.id}>{o.name} — {o.designation}{o.room ? `, Room ${o.room}` : ''} ({o.station})</option>)}
            </select>
            {errorFor('officer')}
          </div>
          <div className="field"><label htmlFor="lv-f">From{req}</label>
            <DateInput id="lv-f" name="from" required value={from} onChange={(v) => { setFrom(v); clearError('from'); clearError('to'); }} {...invalid('from')} />
            {errorFor('from')}
          </div>
          <div className="field"><label htmlFor="lv-t">To</label>
            <DateInput id="lv-t" name="to" value={to} onChange={(v) => { setTo(v); clearError('to'); }} min={ISO_DATE.test(from) ? from : undefined} {...invalid('to')} />
            {errorFor('to') || <span className="field__hint">{range ? `${range} ${range === 1 ? 'day' : 'days'}, ${dmy(from)} to ${dmy(to)}` : 'Leave empty if it is one day.'}</span>}
          </div>
          <div className="field span-2"><label htmlFor="lv-n">Note for advocates</label><input id="lv-n" name="note" className="input" maxLength={500} placeholder="e.g. Link officer: ASJ – II, Room 103" /></div>
          <div className="span-2"><button className="btn btn--primary" type="submit" disabled={busy || !officers.length}><Plus /> {busy ? 'Posting…' : 'Post leave'}</button></div>
        </form>
      )}
      <Async state={q}>
        {(d) => (d.total === 0 ? <div className="empty"><p>No leave has been posted.</p></div> : (
          <>
            <div className="table-wrap">
              <table className="table table--stack">
                <thead><tr><th>Judicial officer</th><th>Dates</th><th>Note</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {d.items.map((l) => (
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
            <Pager d={d} loading={q.loading} setPage={setPage} label="leave entries" />
          </>
        ))}
      </Async>
    </>
  );
}

/** "Showing 11–20 of 45 …" and the page numbers (first, last, and two either side of this one), as on Members. */
function Pager({ d, loading, setPage, label }) {
  const first = d.items.length ? (d.page - 1) * d.pageSize + 1 : 0;
  const last = d.items.length ? first + d.items.length - 1 : 0;
  return (
    <div className="pagination">
      <span aria-live="polite">{loading ? 'Loading…' : `Showing ${first}–${last} of ${d.total} ${label}`}</span>
      {d.pages > 1 && (
        <div className="pages">
          {Array.from({ length: d.pages }, (_, i) => i + 1)
            .filter((n) => n === 1 || n === d.pages || Math.abs(n - d.page) <= 2)
            .map((n) => <button key={n} type="button" aria-label={`Page ${n}`} aria-current={d.page === n ? 'page' : undefined} onClick={() => setPage(n)}>{n}</button>)}
        </div>
      )}
    </div>
  );
}

// Lok Adalat "Add date" form: the same rules as the API (backend routes/site.js), shown under each field.
const LOK_FIELDS = ['no', 'date']; // form order: the first problem gets the cursor

/** → { field: message } */
function checkLok({ no, date }) {
  const e = {};
  if (!no) e.no = 'Enter which one, e.g. 1st.';
  if (!date) e.date = 'Choose the date.';
  else if (!ISO_DATE.test(date)) e.date = REAL_DATE;
  return e;
}

function LokTab({ q, canEdit }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [busyId, setBusyId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [newDate, setNewDate] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const formRef = useRef(null);

  /** → true when it worked */
  const run = async (id, fn, msg) => {
    setBusyId(id);
    try { await fn(); toast(msg); q.reload(); return true; } catch (err) { toast.error(err); q.reload(); return false; } finally { setBusyId(null); }
  };

  const change = (l, date) => run(l.id, () => api.patch(`/lok-adalat/${l.id}`, { date }), `${l.no} Lok Adalat moved to ${fmtDate(date)}.`);
  const remove = async (l) => {
    if (!(await confirm({ message: `Remove the ${l.no} Lok Adalat (${fmtDate(l.date)})?`, confirmLabel: 'Remove', danger: true }))) return;
    run(l.id, () => api.del(`/lok-adalat/${l.id}`), 'Lok Adalat date removed.');
  };

  const clearError = (k) => fieldErrors[k] && setFieldErrors((errs) => { const n = { ...errs }; delete n[k]; return n; });
  // Mark the fields and put the cursor in the first one (for the date: its text box).
  const showFieldErrors = (errs) => {
    setFieldErrors(errs);
    const first = LOK_FIELDS.find((k) => errs[k]);
    requestAnimationFrame(() => {
      let el = formRef.current?.elements.namedItem(first);
      if (el?.type === 'hidden') el = el.parentElement.querySelector('input:not([type=hidden])');
      el?.focus?.();
    });
  };
  const invalid = (k) => (fieldErrors[k] ? { 'aria-invalid': true, 'aria-describedby': `la-err-${k}` } : {});
  const errorFor = (k) => fieldErrors[k] && <span id={`la-err-${k}`} className="field__error">{fieldErrors[k]}</span>;

  const add = async (e) => {
    e.preventDefault();
    const form = e.target;
    const no = new FormData(form).get('no').trim();
    const errs = checkLok({ no, date: newDate });
    if (Object.keys(errs).length) { showFieldErrors(errs); return; }
    setAdding(true);
    try {
      await api.post('/lok-adalat', { no, date: newDate });
      form.reset();
      setNewDate('');
      setFieldErrors({});
      toast('Lok Adalat date added to the website.');
      q.reload();
    } catch (err) {
      const details = Array.isArray(err.details) ? err.details : [];
      if (details.length && details.every((d) => LOK_FIELDS.includes(d.field))) {
        const errs2 = {};
        details.forEach((d) => { errs2[d.field] ??= d.message; });
        showFieldErrors(errs2);
      } else {
        toast.error(err);
      }
    } finally {
      setAdding(false);
    }
  };

  const req = <span className="req" aria-hidden="true">*</span>;
  return (
    <div className="card__pad" style={{ display: 'grid', gap: 12, maxWidth: 640 }}>
      <Async state={q}>
        {(list) => (list.length === 0 ? <p className="muted" style={{ margin: 0 }}>No Lok Adalat dates entered.</p> : list.map((l) => (
          <LokRow key={l.id} l={l} canEdit={canEdit} busy={busyId === l.id} onDate={change} onRemove={remove} />
        )))}
      </Async>
      {canEdit && (
        <form ref={formRef} onSubmit={add} noValidate style={{ display: 'grid', gridTemplateColumns: '120px 1fr auto', gap: 12, alignItems: 'start', marginTop: 8 }}>
          <div className="field"><label htmlFor="la-no">No.{req}</label>
            <input id="la-no" name="no" className="input" required maxLength={10} placeholder="e.g. 1st" onChange={() => clearError('no')} {...invalid('no')} />
            {errorFor('no')}
          </div>
          <div className="field"><label htmlFor="la-d">Date{req}</label>
            <DateInput id="la-d" name="date" required value={newDate} onChange={(v) => { setNewDate(v); clearError('date'); }} {...invalid('date')} />
            {errorFor('date')}
          </div>
          {/* The empty label keeps the button level with the boxes when a message shows under one. */}
          <div className="field"><span className="field__label" aria-hidden="true">&nbsp;</span>
            <button className="btn btn--primary" type="submit" disabled={adding}><Plus /> {adding ? 'Adding…' : 'Add date'}</button>
          </div>
        </form>
      )}
      <p className="muted" style={{ fontSize: 'var(--fs-sm)', margin: 0 }}>Changing a date saves as soon as you leave the date box.</p>
    </div>
  );
}

/** One listed Lok Adalat. A changed date saves when the cursor leaves the date box (moving into its calendar does not count). */
function LokRow({ l, canEdit, busy, onDate, onRemove }) {
  const [date, setDate] = useState(l.date);
  const [saved, setSaved] = useState(l.date);
  const [error, setError] = useState('');
  if (saved !== l.date) { // the list reloaded with a new date: show it
    setSaved(l.date);
    setDate(l.date);
    setError('');
  }

  const onLeave = async (e) => {
    if (e.currentTarget.contains(e.relatedTarget)) return; // still inside: the calendar or its button
    if (date === l.date) return;
    if (!date) { setDate(l.date); return; } // emptied and left: keep the saved date
    if (!ISO_DATE.test(date)) { setError(REAL_DATE); return; }
    if (!(await onDate(l, date))) setDate(l.date); // not saved: show the date that is saved
  };

  const errId = `lok-err-${l.id}`;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr auto auto', gap: 12, alignItems: 'center' }}>
      <strong>{l.no} Lok Adalat</strong>
      <div onBlur={onLeave} style={{ minWidth: 0 }}>
        <DateInput
          value={date} onChange={(v) => { setDate(v); setError(''); }} disabled={!canEdit || busy}
          aria-label={`${l.no} Lok Adalat date`} {...(error ? { 'aria-invalid': true, 'aria-describedby': errId } : {})}
        />
      </div>
      {daysFrom(l.date) < 0 ? <span className="badge badge--ink">Held</span> : <span className="badge badge--info">Scheduled</span>}
      {canEdit ? <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Remove" disabled={busy} onClick={() => onRemove(l)}><Trash2 /></button> : <span />}
      {error && <span id={errId} className="field__error" style={{ gridColumn: '2 / -1', marginTop: -6 }}>{error}</span>}
    </div>
  );
}
