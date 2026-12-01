import { useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { lokAdalat } from '../../data/association';
import { allOfficers, officerById, officersSource } from '../../data/judicialOfficers';
import { daysFrom, fmtDate, iso, today } from '../../lib/dates';
import { judgeLeaves, leaveToday } from '../../data/admin';
import { AppHead, useToast } from '../../components/ui';

export default function CourtsAdmin() {
  const toast = useToast();
  const [tab, setTab] = useState('judges');
  const [rows, setRows] = useState(allOfficers);
  const [leaves, setLeaves] = useState(judgeLeaves);
  const addLeave = (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const o = officerById(f.get('officer'));
    setLeaves((l) => [{ id: `l${Date.now()}`, officer: o.id, name: o.name, designation: o.designation, room: o.room, from: f.get('from'), to: f.get('to') || f.get('from'), note: f.get('note'), by: 'Secretary' }, ...l]);
    e.target.reset();
    toast('Leave posted on the website. Members can be told on WhatsApp from Send WhatsApp / Notice.');
  };

  return (
    <>
      <AppHead title="Judicial Officers, Leave & Lok Adalat" sub="Judicial officers, judges on leave (posted by the Secretary) and National Lok Adalat dates shown on the website."
        actions={<button className="btn btn--primary" onClick={() => toast('Saved. The website is updated.')}><Save /> Save changes</button>} />
      <div className="card">
        <div className="tabs" role="tablist" style={{ padding: '0 12px' }}>
          <button role="tab" aria-selected={tab === 'judges'} onClick={() => setTab('judges')}>Judicial Officers<span className="count">{rows.length}</span></button>
          <button role="tab" aria-selected={tab === 'leave'} onClick={() => setTab('leave')}>Judges on leave<span className="count">{leaves.filter((l) => l.to >= iso(today())).length}</span></button>
          <button role="tab" aria-selected={tab === 'lok'} onClick={() => setTab('lok')}>National Lok Adalat<span className="count">{lokAdalat.length}</span></button>
        </div>

        {tab === 'leave' && (
          <>
            <form className="card__pad form-grid leave-form" onSubmit={addLeave}>
              <div className="field span-2"><label htmlFor="lv-c">Judicial officer</label><select id="lv-c" name="officer" className="select" required>{allOfficers.map((o) => <option key={o.id} value={o.id}>{o.name} — {o.designation}{o.room ? `, Room ${o.room}` : ''} ({o.station})</option>)}</select></div>
              <div className="field"><label htmlFor="lv-f">From</label><input id="lv-f" name="from" type="date" className="input" required defaultValue={iso(today())} /></div>
              <div className="field"><label htmlFor="lv-t">To</label><input id="lv-t" name="to" type="date" className="input" /></div>
              <div className="field span-2"><label htmlFor="lv-n">Note for advocates</label><input id="lv-n" name="note" className="input" placeholder="e.g. Link officer: ASJ – II, Room 103" /></div>
              <div className="span-2"><button className="btn btn--primary" type="submit"><Plus /> Post leave</button></div>
            </form>
            <div className="table-wrap">
              <table className="table table--stack">
                <thead><tr><th>Judicial officer</th><th>Dates</th><th>Note</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {leaves.map((l) => (
                    <tr key={l.id}>
                      <td data-label="Officer"><span className="strong">{l.name}</span><span className="sub">{l.designation}{l.room ? ` · Room ${l.room}` : ''} · posted by {l.by}</span></td>
                      <td data-label="Dates">{l.from === l.to ? fmtDate(l.from) : `${fmtDate(l.from)} – ${fmtDate(l.to)}`}</td>
                      <td data-label="Note">{l.note || '—'}</td>
                      <td data-label="Status">{leaveToday(l) ? <span className="badge badge--warn">On leave today</span> : l.to < iso(today()) ? <span className="badge badge--ink">Over</span> : <span className="badge badge--info">Upcoming</span>}</td>
                      <td data-label="" className="right"><button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Remove" onClick={() => setLeaves((x) => x.filter((y) => y.id !== l.id))}><Trash2 /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {tab === 'leave' ? null : tab === 'judges' ? (
          <>
            <div className="table-wrap">
              <table className="table table--stack">
                <thead><tr><th>Photo</th><th>Name</th><th>Designation</th><th>Room</th><th>Location</th><th /></tr></thead>
                <tbody>
                  {rows.map((j) => (
                    <tr key={j.id}>
                      <td data-label="">{j.photo ? <img src={j.photo} alt="" width="40" height="50" style={{ borderRadius: 4, objectFit: 'cover' }} /> : <span className="muted">—</span>}</td>
                      <td data-label="Name"><input className="input input--sm" defaultValue={j.name} aria-label="Name" /></td>
                      <td data-label="Designation"><input className="input input--sm" defaultValue={j.designation} aria-label="Designation" /></td>
                      <td data-label="Room" style={{ width: 90 }}><input className="input input--sm mono" defaultValue={j.room} aria-label="Court room" /></td>
                      <td data-label="Location"><input className="input input--sm" defaultValue={j.location} aria-label="Location" /></td>
                      <td data-label="" className="right"><button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Remove" onClick={() => setRows((r) => r.filter((x) => x.id !== j.id))}><Trash2 /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination"><button className="btn btn--ghost btn--sm" onClick={() => setRows((r) => [...r, { id: `o${Date.now()}`, name: '', designation: '', room: '', location: '' }])}><Plus /> Add an officer</button><span>Update after every transfer order — <a href={officersSource} target="_blank" rel="noreferrer">official list</a>.</span></div>
          </>
        ) : (
          <div className="card__pad" style={{ display: 'grid', gap: 12, maxWidth: 640 }}>
            {lokAdalat.map((l) => (
              <div key={l.date} style={{ display: 'grid', gridTemplateColumns: '120px 1fr auto', gap: 12, alignItems: 'center' }}>
                <strong>{l.no} Lok Adalat</strong>
                <input className="input" type="date" defaultValue={l.date} aria-label={`${l.no} Lok Adalat date`} />
                {daysFrom(l.date) < 0 ? <span className="badge badge--ink">Held</span> : <span className="badge badge--info">Scheduled</span>}
              </div>
            ))}
            <label className="check" style={{ marginTop: 8 }}><input type="checkbox" defaultChecked /> Show the next Lok Adalat in the homepage news strip</label>
          </div>
        )}
      </div>
    </>
  );
}
