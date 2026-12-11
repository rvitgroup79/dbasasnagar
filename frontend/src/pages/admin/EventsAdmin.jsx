import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { Eye, ImagePlus, Pencil, Plus, Trash2 } from 'lucide-react';
import { api, formData, useApi } from '../../lib/api';
import { daysFrom, fmtDate, today } from '../../lib/dates';
import { AppHead, Async, Drawer, useConfirm, useToast } from '../../components/ui';
import DateInput from '../../components/DateInput';

const KINDS = ['Meeting', 'Event', 'Lecture', 'Welfare', 'Court'];

// The same rules (and messages) as the API (backend routes/site.js), checked here first so
// each problem shows under its own field.
const EVENT_FIELDS = ['title', 'date', 'kind', 'place', 'summary', 'body', 'cover']; // form order: the first problem gets the cursor
const TITLE_MSG = 'Enter the title, e.g. Lecture on new criminal laws.';
const REAL_DATE = 'Enter a real date as dd/mm/yyyy, e.g. 15/12/2026.';
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/; // DateInput gives YYYY-MM-DD, or the typed text if it is not a real date
const YEAR = today().getFullYear();
const DATE_MIN = `${YEAR - 100}-01-01`; // the calendar's range (DateInput's own default)
const DATE_MAX = `${YEAR + 10}-12-31`;
const PHOTO_TYPES = ['jpg', 'jpeg', 'png', 'webp'];
const PHOTO_MAX_MB = 8;
const dmy = (s) => s.split('-').reverse().join('/');
const titleKey = (s) => s.trim().replace(/\s+/g, ' ').toLowerCase();

function photoProblem(file) {
  const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '';
  if (!PHOTO_TYPES.includes(ext)) return 'Choose a JPG, PNG or WebP image.';
  if (file.size > PHOTO_MAX_MB * 1024 * 1024) return `This photo is ${(file.size / 1024 / 1024).toFixed(1)} MB. Use one under ${PHOTO_MAX_MB} MB.`;
  if (!file.size) return 'This file is empty. Choose another photo.';
  return null;
}

/** → { field: message } */
function checkEvent(f, cover, events, selfId) {
  const e = {};
  if (!/[\p{L}\p{N}]/u.test(f.title)) e.title = TITLE_MSG;
  else if (f.title.length > 160) e.title = 'Use at most 160 characters.';
  if (!f.date) e.date = 'Choose the date.';
  else if (!ISO_DATE.test(f.date)) e.date = REAL_DATE;
  else if (f.date < DATE_MIN || f.date > DATE_MAX) e.date = `Choose a date between ${dmy(DATE_MIN)} and ${dmy(DATE_MAX)}.`;
  if (!e.title && !e.date) {
    const same = events.find((x) => x.id !== selfId && x.date === f.date && titleKey(x.title) === titleKey(f.title));
    if (same) e.title = `“${same.title}” on ${dmy(f.date)} is already listed. Change the title or the date, or edit that one.`;
  }
  if (f.place.length > 160) e.place = 'Use at most 160 characters.';
  if (f.summary.length > 500) e.summary = 'Use at most 500 characters.';
  const photo = cover && photoProblem(cover);
  if (photo) e.cover = photo;
  return e;
}

export default function EventsAdmin() {
  const toast = useToast();
  const confirm = useConfirm();
  const q = useApi('/events?all=1');
  const [form, setForm] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const remove = async (e) => {
    if (!(await confirm({ message: `Delete “${e.title}”? It will be removed from the website.`, confirmLabel: 'Delete', danger: true }))) return;
    setBusyId(e.id);
    try {
      await api.del(`/events/${encodeURIComponent(e.id)}`);
      toast('Deleted.');
      q.setData((list) => list.filter((x) => x.id !== e.id));
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <AppHead title="News & Events" sub="Shown on the homepage and the News & Events page."
        actions={<button className="btn btn--primary" onClick={() => setForm({})}><Plus /> Add news / event</button>} />
      <div className="card">
        <Async state={q}>
          {(list) => (list.length === 0 ? (
            <div className="empty"><p>No news or events yet. Add the first one.</p></div>
          ) : (
            <div className="table-wrap">
              <table className="table table--stack">
                <thead><tr><th>Event</th><th>Date</th><th>Type</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {list.map((e) => (
                    <tr key={e.id}>
                      <td data-label=""><div className="member-cell">{e.cover ? <img src={e.cover} alt="" className="thumb" /> : <span className="thumb" style={{ background: 'var(--line)' }} />}<span><span className="strong">{e.title}</span><span className="sub">{e.place}</span></span></div></td>
                      <td data-label="Date" className="mono">{fmtDate(e.date)}</td>
                      <td data-label="Type">{e.kind && <span className="badge badge--sandstone badge--plain">{e.kind}</span>}</td>
                      <td data-label="Status">{!e.published ? <span className="badge badge--ink">Hidden</span> : daysFrom(e.date) >= 0 ? <span className="badge badge--info">Upcoming</span> : <span className="badge badge--ok">Published</span>}</td>
                      <td data-label="" className="right" style={{ whiteSpace: 'nowrap' }}>
                        <Link to={`/events/${e.id}`} className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="View"><Eye /></Link>
                        <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Edit" onClick={() => setForm(e)}><Pencil /></button>
                        <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Delete" disabled={busyId === e.id} onClick={() => remove(e)}><Trash2 /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </Async>
      </div>

      {form && <EventForm event={form} events={q.data ?? []} onClose={() => setForm(null)} onSaved={() => { setForm(null); q.reload(); }} />}
    </>
  );
}

function EventForm({ event, events, onClose, onSaved }) {
  const toast = useToast();
  const [date, setDate] = useState(event.date ?? '');
  const [cover, setCover] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const formRef = useRef(null);

  const clearError = (k) => fieldErrors[k] && setFieldErrors((errs) => { const n = { ...errs }; delete n[k]; return n; });
  // Mark the fields and put the cursor in the first one (for the date: its text box).
  const showFieldErrors = (errs) => {
    setFieldErrors(errs);
    const first = EVENT_FIELDS.find((k) => errs[k]);
    requestAnimationFrame(() => {
      let el = formRef.current?.elements.namedItem(first);
      if (el?.type === 'hidden') el = el.parentElement.querySelector('input:not([type=hidden])');
      el?.focus?.();
    });
  };
  const invalid = (k) => (fieldErrors[k] ? { 'aria-invalid': true, 'aria-describedby': `ev-err-${k}` } : {});
  const errorFor = (k) => fieldErrors[k] && <span id={`ev-err-${k}`} className="field__error">{fieldErrors[k]}</span>;
  const chooseCover = (e) => {
    const chosen = e.target.files?.[0] || null;
    e.target.value = ''; // so the same file can be chosen again after Remove
    setCover(chosen);
    const problem = chosen && photoProblem(chosen);
    if (problem) setFieldErrors((errs) => ({ ...errs, cover: problem })); else clearError('cover');
  };
  const removeCover = () => { setCover(null); clearError('cover'); };

  const submit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const fields = {
      title: f.get('title').trim(),
      date,
      kind: f.get('kind'),
      place: f.get('place').trim(),
      summary: f.get('summary').trim(),
      body: f.get('body'),
      published: f.get('published') === 'on',
      cover,
    };
    const errs = checkEvent(fields, cover, events, event.id);
    if (Object.keys(errs).length) { showFieldErrors(errs); return; }
    setBusy(true);
    try {
      if (event.id) await api.patch(`/events/${encodeURIComponent(event.id)}`, formData(fields));
      else await api.post('/events', formData(fields));
      toast(fields.published ? 'Saved and published on the website.' : 'Saved. Hidden from the website until published.');
      onSaved();
    } catch (err) {
      // Field problems (and "already listed") go under their fields; a refused photo under the photo; anything else in a toast.
      const details = Array.isArray(err.details) ? err.details : [];
      if (details.length && details.every((d) => EVENT_FIELDS.includes(d.field))) {
        const errs2 = {};
        details.forEach((d) => { errs2[d.field] ??= d.message; });
        showFieldErrors(errs2);
      } else if (!details.length && cover && /file/i.test(err.message)) {
        showFieldErrors({ cover: err.message });
      } else {
        toast.error(err);
      }
    } finally {
      setBusy(false);
    }
  };

  const req = <span className="req" aria-hidden="true">*</span>;
  return (
    <Drawer title={event.id ? 'Edit news / event' : 'Add news / event'} subtitle="Fields marked * are required" onClose={onClose}
      footer={<><button className="btn" type="button" onClick={onClose} disabled={busy}>Cancel</button><button className="btn btn--primary" type="submit" form="ev-form" disabled={busy}>{busy ? 'Saving…' : 'Publish'}</button></>}>
      <form id="ev-form" ref={formRef} className="form-grid" onSubmit={submit} noValidate>
        <div className="field span-2"><label htmlFor="ev-t">Title{req}</label>
          <input id="ev-t" name="title" className="input" required maxLength={160} defaultValue={event.title} placeholder="e.g. Lecture on new criminal laws" onChange={() => clearError('title')} {...invalid('title')} />
          {errorFor('title')}
        </div>
        <div className="field"><label htmlFor="ev-d">Date{req}</label>
          <DateInput id="ev-d" name="date" required value={date} min={DATE_MIN} max={DATE_MAX} onChange={(v) => { setDate(v); clearError('date'); clearError('title'); }} {...invalid('date')} />
          {errorFor('date')}
        </div>
        <div className="field"><label htmlFor="ev-k">Type</label><select id="ev-k" name="kind" className="select" defaultValue={event.kind || 'Event'}>{[...new Set([...KINDS, event.kind].filter(Boolean))].map((k) => <option key={k}>{k}</option>)}</select></div>
        <div className="field span-2"><label htmlFor="ev-p">Place & time</label>
          <input id="ev-p" name="place" className="input" maxLength={160} defaultValue={event.place} placeholder="Bar Room, 2:00 pm" onChange={() => clearError('place')} {...invalid('place')} />
          {errorFor('place')}
        </div>
        <div className="field span-2"><label htmlFor="ev-s">Short summary (shown on cards)</label>
          <textarea id="ev-s" name="summary" className="textarea" rows={2} maxLength={500} defaultValue={event.summary} onChange={() => clearError('summary')} {...invalid('summary')} />
          {errorFor('summary')}
        </div>
        <div className="field span-2"><label htmlFor="ev-b">Full text</label><textarea id="ev-b" name="body" className="textarea" rows={6} defaultValue={event.body?.join('\n\n')} /><span className="field__hint">Leave a blank line between paragraphs.</span></div>
        <div className="field span-2">
          <label className={`dropzone${fieldErrors.cover ? ' dropzone--invalid' : ''}`}>
            <input type="file" name="cover" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" className="sr-only" onChange={chooseCover} {...invalid('cover')} />
            {!cover && event.cover ? <img src={event.cover} alt="" className="thumb" /> : <ImagePlus />}
            <strong>{cover ? cover.name : event.cover ? 'Replace cover photo' : 'Cover photo'}</strong><span>JPG, PNG or WebP · up to {PHOTO_MAX_MB} MB · shown at the top of the page</span>
          </label>
          {errorFor('cover')}
          {cover && <button type="button" className="link-btn" style={{ alignSelf: 'flex-start', padding: 0, fontSize: 'var(--fs-sm)' }} onClick={removeCover}>{event.cover ? 'Keep the current photo' : 'Remove photo'}</button>}
        </div>
        <label className="check span-2"><input type="checkbox" name="published" defaultChecked={event.published ?? true} /> Show on the website</label>
        <p className="muted span-2" style={{ fontSize: 'var(--fs-sm)', margin: 0 }}>When this is first shown on the website, members who turned notifications on are told, once. To tell members on WhatsApp, use <Link to="/admin/announcements">Send WhatsApp / Notice</Link> with the type “Events”.</p>
      </form>
    </Drawer>
  );
}
