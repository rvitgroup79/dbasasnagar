import { useState } from 'react';
import { Link } from 'react-router';
import { Eye, ImagePlus, Pencil, Plus, Trash2 } from 'lucide-react';
import { api, formData, useApi } from '../../lib/api';
import { daysFrom, fmtDate } from '../../lib/dates';
import { AppHead, Async, Drawer, useConfirm, useToast } from '../../components/ui';

const KINDS = ['Meeting', 'Event', 'Lecture', 'Welfare', 'Court'];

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

      {form && <EventForm event={form} onClose={() => setForm(null)} onSaved={() => { setForm(null); q.reload(); }} />}
    </>
  );
}

function EventForm({ event, onClose, onSaved }) {
  const toast = useToast();
  const [cover, setCover] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const fields = {
      title: f.get('title').trim(),
      date: f.get('date'),
      kind: f.get('kind'),
      place: f.get('place').trim(),
      summary: f.get('summary').trim(),
      body: f.get('body'),
      published: f.get('published') === 'on',
      cover,
    };
    setBusy(true);
    try {
      if (event.id) await api.patch(`/events/${encodeURIComponent(event.id)}`, formData(fields));
      else await api.post('/events', formData(fields));
      toast(fields.published ? 'Saved and published on the website.' : 'Saved. Hidden from the website until published.');
      onSaved();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer title={event.id ? 'Edit news / event' : 'Add news / event'} onClose={onClose}
      footer={<><button className="btn" type="button" onClick={onClose}>Cancel</button><button className="btn btn--primary" type="submit" form="ev-form" disabled={busy}>{busy ? 'Saving…' : 'Publish'}</button></>}>
      <form id="ev-form" className="form-grid" onSubmit={submit}>
        <div className="field span-2"><label htmlFor="ev-t">Title</label><input id="ev-t" name="title" className="input" required maxLength={160} defaultValue={event.title} placeholder="e.g. Lecture on new criminal laws" /></div>
        <div className="field"><label htmlFor="ev-d">Date</label><input id="ev-d" name="date" className="input" type="date" required defaultValue={event.date} /></div>
        <div className="field"><label htmlFor="ev-k">Type</label><select id="ev-k" name="kind" className="select" defaultValue={event.kind || 'Event'}>{[...new Set([...KINDS, event.kind].filter(Boolean))].map((k) => <option key={k}>{k}</option>)}</select></div>
        <div className="field span-2"><label htmlFor="ev-p">Place & time</label><input id="ev-p" name="place" className="input" maxLength={160} defaultValue={event.place} placeholder="Bar Room, 2:00 pm" /></div>
        <div className="field span-2"><label htmlFor="ev-s">Short summary (shown on cards)</label><textarea id="ev-s" name="summary" className="textarea" rows={2} maxLength={500} defaultValue={event.summary} /></div>
        <div className="field span-2"><label htmlFor="ev-b">Full text</label><textarea id="ev-b" name="body" className="textarea" rows={6} defaultValue={event.body?.join('\n\n')} /><span className="field__hint">Leave a blank line between paragraphs.</span></div>
        <label className="dropzone span-2">
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setCover(e.target.files?.[0] || null)} />
          {!cover && event.cover ? <img src={event.cover} alt="" className="thumb" /> : <ImagePlus />}
          <strong>{cover ? cover.name : event.cover ? 'Replace cover photo' : 'Cover photo'}</strong><span>JPG or PNG — shown at the top of the page</span>
        </label>
        <label className="check span-2"><input type="checkbox" name="published" defaultChecked={event.published ?? true} /> Show on the website</label>
        <p className="muted span-2" style={{ fontSize: 'var(--fs-sm)', margin: 0 }}>To tell members on WhatsApp, use <Link to="/admin/announcements">Send WhatsApp / Notice</Link> with the type “Events”.</p>
      </form>
    </Drawer>
  );
}
