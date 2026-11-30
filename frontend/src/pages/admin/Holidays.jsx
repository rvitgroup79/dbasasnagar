import { useState } from 'react';
import { CalendarPlus, Pencil, Trash2, Upload } from 'lucide-react';
import { holidays as seed, HOLIDAY_TYPES } from '../../data/holidays';
import { fmtDate, fmtDay } from '../../lib/dates';
import { AppHead, Drawer, useToast } from '../../components/ui';

export default function Holidays() {
  const toast = useToast();
  const [list, setList] = useState(seed);
  const [year, setYear] = useState('2026');
  const [adding, setAdding] = useState(false);
  const years = [...new Set(seed.map((h) => h.date.slice(0, 4)))];

  const save = (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    setList((x) => [...x, { date: f.get('date'), end: f.get('end') || undefined, name: f.get('name'), type: f.get('type') }].sort((a, b) => a.date.localeCompare(b.date)));
    setAdding(false);
    toast('Holiday added to the public calendar.');
  };

  return (
    <>
      <AppHead title="Court Holidays" sub="Published on the public website and the advocates' week view."
        actions={<><button className="btn"><Upload /> Import High Court list</button><button className="btn btn--primary" onClick={() => setAdding(true)}><CalendarPlus /> Add holiday</button></>} />

      <div className="card">
        <div className="tabs" style={{ padding: '0 12px' }} role="tablist">
          {years.map((y) => <button key={y} role="tab" aria-selected={year === y} onClick={() => setYear(y)}>{y}<span className="count">{list.filter((h) => h.date.startsWith(y)).length}</span></button>)}
        </div>
        <div className="table-wrap">
          <table className="table table--stack">
            <thead><tr><th>Date</th><th>Day</th><th>Holiday</th><th>Type</th><th /></tr></thead>
            <tbody>
              {list.filter((h) => h.date.startsWith(year)).map((h) => (
                <tr key={h.date + h.name}>
                  <td data-label="Date" className="mono">{fmtDate(h.date)}{h.end && ` – ${fmtDate(h.end)}`}</td>
                  <td data-label="Day">{h.end ? 'Range' : fmtDay(h.date)}</td>
                  <td data-label="Holiday" className="strong">{h.name}</td>
                  <td data-label="Type"><span className={`badge badge--${HOLIDAY_TYPES[h.type].tone}`}>{HOLIDAY_TYPES[h.type].label}</span></td>
                  <td data-label="" className="right" style={{ whiteSpace: 'nowrap' }}>
                    <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Edit"><Pencil /></button>
                    <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Delete" onClick={() => setList((x) => x.filter((y) => y !== h))}><Trash2 /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {adding && (
        <Drawer title="Add holiday" onClose={() => setAdding(false)}
          footer={<><button className="btn" onClick={() => setAdding(false)}>Cancel</button><button className="btn btn--primary" form="hol-form" type="submit">Add</button></>}>
          <form id="hol-form" className="form-grid" onSubmit={save}>
            <div className="field span-2"><label htmlFor="h-n">Name</label><input id="h-n" name="name" className="input" required placeholder="e.g. Guru Gobind Singh Jayanti" /></div>
            <div className="field"><label htmlFor="h-d">Date</label><input id="h-d" name="date" type="date" className="input" required /></div>
            <div className="field"><label htmlFor="h-e">End date (for vacations)</label><input id="h-e" name="end" type="date" className="input" /></div>
            <div className="field span-2"><label htmlFor="h-t">Type</label><select id="h-t" name="type" className="select">{Object.entries(HOLIDAY_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
          </form>
        </Drawer>
      )}
    </>
  );
}
