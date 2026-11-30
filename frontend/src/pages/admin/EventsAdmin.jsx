import { useState } from 'react';
import { Link } from 'react-router';
import { Eye, ImagePlus, Pencil, Plus, Trash2 } from 'lucide-react';
import { events as seed } from '../../data/association';
import { daysFrom, fmtDate } from '../../lib/dates';
import { AppHead, Drawer, useToast } from '../../components/ui';

export default function EventsAdmin() {
  const toast = useToast();
  const [list, setList] = useState([...seed].sort((a, b) => b.date.localeCompare(a.date)));
  const [form, setForm] = useState(null);

  return (
    <>
      <AppHead title="News & Events" sub="Shown on the homepage and the News & Events page."
        actions={<button className="btn btn--primary" onClick={() => setForm({})}><Plus /> Add news / event</button>} />
      <div className="card">
        <div className="table-wrap">
          <table className="table table--stack">
            <thead><tr><th>Event</th><th>Date</th><th>Type</th><th>Status</th><th /></tr></thead>
            <tbody>
              {list.map((e) => (
                <tr key={e.id}>
                  <td data-label=""><div className="member-cell"><img src={e.cover} alt="" className="thumb" /><span><span className="strong">{e.title}</span><span className="sub">{e.place}</span></span></div></td>
                  <td data-label="Date" className="mono">{fmtDate(e.date)}</td>
                  <td data-label="Type"><span className="badge badge--sandstone badge--plain">{e.kind}</span></td>
                  <td data-label="Status">{daysFrom(e.date) >= 0 ? <span className="badge badge--info">Upcoming</span> : <span className="badge badge--ok">Published</span>}</td>
                  <td data-label="" className="right" style={{ whiteSpace: 'nowrap' }}>
                    <Link to={`/events/${e.id}`} className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="View"><Eye /></Link>
                    <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Edit" onClick={() => setForm(e)}><Pencil /></button>
                    <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Delete" onClick={() => setList((x) => x.filter((y) => y.id !== e.id))}><Trash2 /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {form && (
        <Drawer title={form.id ? 'Edit news / event' : 'Add news / event'} onClose={() => setForm(null)}
          footer={<><button className="btn" onClick={() => setForm(null)}>Cancel</button><button className="btn btn--primary" onClick={() => { setForm(null); toast('Saved and published on the website.'); }}>Publish</button></>}>
          <div className="form-grid">
            <div className="field span-2"><label>Title</label><input className="input" defaultValue={form.title} placeholder="e.g. Lecture on new criminal laws" /></div>
            <div className="field"><label>Date</label><input className="input" type="date" defaultValue={form.date} /></div>
            <div className="field"><label>Type</label><select className="select" defaultValue={form.kind || 'Event'}><option>Meeting</option><option>Event</option><option>Lecture</option><option>Welfare</option><option>Court</option></select></div>
            <div className="field span-2"><label>Place & time</label><input className="input" defaultValue={form.place} placeholder="Bar Room, 2:00 pm" /></div>
            <div className="field span-2"><label>Short summary (shown on cards)</label><textarea className="textarea" rows={2} defaultValue={form.summary} /></div>
            <div className="field span-2"><label>Full text</label><textarea className="textarea" rows={6} defaultValue={form.body?.join('\n\n')} /></div>
            <label className="dropzone span-2"><input type="file" accept="image/*" className="sr-only" /><ImagePlus /><strong>Cover photo</strong><span>JPG or PNG — shown at the top of the page</span></label>
            <label className="check span-2"><input type="checkbox" defaultChecked /> Also send to members on WhatsApp</label>
          </div>
        </Drawer>
      )}
    </>
  );
}
