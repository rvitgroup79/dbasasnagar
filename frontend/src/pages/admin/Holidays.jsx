import { useState } from 'react';
import { CalendarPlus, Pencil, Trash2, Upload } from 'lucide-react';
import { api, useApi } from '../../lib/api';
import { HOLIDAY_TYPES } from '../../config/constants';
import { fmtDate, fmtDay } from '../../lib/dates';
import { AppHead, Async, Drawer, useConfirm, useToast } from '../../components/ui';

export default function Holidays() {
  const toast = useToast();
  const confirm = useConfirm();
  const q = useApi('/holidays');
  const thisYear = String(new Date().getFullYear());
  const [year, setYear] = useState(thisYear);
  const [form, setForm] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const remove = async (h) => {
    if (!(await confirm({ message: `Delete “${h.name}” (${fmtDate(h.date)}) from the calendar?`, confirmLabel: 'Delete', danger: true }))) return;
    setBusyId(h.id);
    try {
      await api.del(`/holidays/${h.id}`);
      toast('Holiday removed from the public calendar.');
      q.setData((list) => list.filter((x) => x.id !== h.id));
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <AppHead title="Court Holidays" sub="Published on the public website and the advocates' week view."
        actions={<><button className="btn" onClick={() => toast('Importing the High Court list is not available yet — please add holidays one by one.')}><Upload /> Import High Court list</button><button className="btn btn--primary" onClick={() => setForm({})}><CalendarPlus /> Add holiday</button></>} />

      <div className="card">
        <Async state={q}>
          {(list) => {
            const years = [...new Set([thisYear, String(Number(thisYear) + 1), ...list.map((h) => h.date.slice(0, 4))])].sort();
            const rows = list.filter((h) => h.date.startsWith(year));
            return (
              <>
                <div className="tabs" style={{ padding: '0 12px' }} role="tablist">
                  {years.map((y) => <button key={y} role="tab" aria-selected={year === y} onClick={() => setYear(y)}>{y}<span className="count">{list.filter((h) => h.date.startsWith(y)).length}</span></button>)}
                </div>
                {rows.length === 0 ? (
                  <div className="empty"><p>No holidays entered for {year} yet.</p></div>
                ) : (
                  <div className="table-wrap">
                    <table className="table table--stack">
                      <thead><tr><th>Date</th><th>Day</th><th>Holiday</th><th>Type</th><th /></tr></thead>
                      <tbody>
                        {rows.map((h) => {
                          const t = HOLIDAY_TYPES[h.type] || { label: h.type, tone: 'ink' };
                          return (
                            <tr key={h.id}>
                              <td data-label="Date" className="mono">{fmtDate(h.date)}{h.end && ` – ${fmtDate(h.end)}`}</td>
                              <td data-label="Day">{h.end ? 'Range' : fmtDay(h.date)}</td>
                              <td data-label="Holiday" className="strong">{h.name}</td>
                              <td data-label="Type"><span className={`badge badge--${t.tone}`}>{t.label}</span></td>
                              <td data-label="" className="right" style={{ whiteSpace: 'nowrap' }}>
                                <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Edit" onClick={() => setForm(h)}><Pencil /></button>
                                <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Delete" disabled={busyId === h.id} onClick={() => remove(h)}><Trash2 /></button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            );
          }}
        </Async>
      </div>

      {form && <HolidayForm holiday={form} onClose={() => setForm(null)} onSaved={(h) => { setForm(null); setYear(h.date.slice(0, 4)); q.reload(); }} />}
    </>
  );
}

function HolidayForm({ holiday, onClose, onSaved }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const body = { name: f.get('name').trim(), date: f.get('date'), end: f.get('end') || null, type: f.get('type') };
    if (body.end && body.end < body.date) { toast.error('The end date cannot be before the start date.'); return; }
    setBusy(true);
    try {
      const h = holiday.id ? await api.patch(`/holidays/${holiday.id}`, body) : await api.post('/holidays', body);
      toast(holiday.id ? 'Holiday updated.' : 'Holiday added to the public calendar.');
      onSaved(h);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer title={holiday.id ? 'Edit holiday' : 'Add holiday'} onClose={onClose}
      footer={<><button className="btn" type="button" onClick={onClose}>Cancel</button><button className="btn btn--primary" form="hol-form" type="submit" disabled={busy}>{busy ? 'Saving…' : holiday.id ? 'Save' : 'Add'}</button></>}>
      <form id="hol-form" className="form-grid" onSubmit={save}>
        <div className="field span-2"><label htmlFor="h-n">Name</label><input id="h-n" name="name" className="input" required maxLength={160} defaultValue={holiday.name} placeholder="e.g. Guru Gobind Singh Jayanti" /></div>
        <div className="field"><label htmlFor="h-d">Date</label><input id="h-d" name="date" type="date" className="input" required defaultValue={holiday.date} /></div>
        <div className="field"><label htmlFor="h-e">End date (for vacations)</label><input id="h-e" name="end" type="date" className="input" defaultValue={holiday.end || ''} /></div>
        <div className="field span-2"><label htmlFor="h-t">Type</label><select id="h-t" name="type" className="select" defaultValue={holiday.type || 'gazetted'}>{Object.entries(HOLIDAY_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
      </form>
    </Drawer>
  );
}
