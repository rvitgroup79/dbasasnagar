import { useState } from 'react';
import { AlertTriangle, CalendarPlus, Check, Download, FileSpreadsheet, Pencil, Trash2, Upload } from 'lucide-react';
import { api, download, formData, useApi } from '../../lib/api';
import { HOLIDAY_TYPES } from '../../config/constants';
import { fmtDate, fmtDay } from '../../lib/dates';
import { AppHead, Async, Drawer, Modal, useConfirm, useToast } from '../../components/ui';

export default function Holidays() {
  const toast = useToast();
  const confirm = useConfirm();
  const q = useApi('/holidays');
  const thisYear = String(new Date().getFullYear());
  const [year, setYear] = useState(thisYear);
  const [form, setForm] = useState(null);
  const [importing, setImporting] = useState(false);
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
        actions={<><button className="btn" onClick={() => setImporting(true)}><Upload /> Import High Court list</button><button className="btn btn--primary" onClick={() => setForm({})}><CalendarPlus /> Add holiday</button></>} />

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
      {importing && <ImportHolidays onClose={() => setImporting(false)} onDone={(rows) => { setImporting(false); if (rows[0]) setYear(rows[0].date.slice(0, 4)); q.reload(); }} />}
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

/**
 * Import the High Court's yearly holiday list from Excel / CSV (backend: POST /holidays/import).
 * "Check sheet" shows every row first; nothing is added until "Import".
 */
function ImportHolidays({ onClose, onDone }) {
  const toast = useToast();
  const [file, setFile] = useState(null);
  const [check, setCheck] = useState(null);
  const [busy, setBusy] = useState(false);

  const run = async (dryRun) => {
    setBusy(true);
    try {
      const res = await api.post(`/holidays/import${dryRun ? '?dryRun=1' : ''}`, formData({ file }));
      if (dryRun) setCheck(res);
      else {
        toast(`${res.created} ${res.created === 1 ? 'holiday' : 'holidays'} added to the calendar${res.skipped.length ? `; ${res.skipped.length} skipped` : ''}.`);
        onDone(res.rows);
      }
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };
  const template = async () => { try { await download('/holidays/import/template', 'dba-holidays-template.xlsx'); } catch (err) { toast.error(err); } };
  const n = check?.created ?? 0;

  return (
    <Modal title="Import the High Court holiday list" subtitle="From an Excel or CSV sheet" onClose={onClose}
      footer={<><button className="btn" onClick={onClose} disabled={busy}>Cancel</button>
        {!check
          ? <button className="btn btn--primary" disabled={!file || busy} onClick={() => run(true)}><FileSpreadsheet /> {busy ? 'Checking…' : 'Check sheet'}</button>
          : <button className="btn btn--primary" disabled={busy || !n} onClick={() => run(false)}><Upload /> {busy ? 'Importing…' : `Import ${n} ${n === 1 ? 'holiday' : 'holidays'}`}</button>}</>}>
      <p style={{ margin: '0 0 14px' }}>Copy the High Court’s notification into the template, one row per holiday, then upload it here. You’ll see every row before anything is added.</p>
      <label className="dropzone">
        <input type="file" accept=".xlsx,.csv" className="sr-only" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setCheck(null); }} />
        <FileSpreadsheet />
        <strong>{file ? file.name : 'Click to choose the Excel file'}</strong>
        <span>Date · End date (vacations) · Holiday · Type</span>
      </label>
      <button className="btn btn--ghost btn--sm" style={{ marginTop: 10 }} onClick={template}><Download /> Download blank template</button>

      {check && (
        <div className="upload-preview">
          <div className="upload-preview__head"><Check /> {n} to add · {check.skipped.length} skipped · {check.errors.length} {check.errors.length === 1 ? 'row' : 'rows'} with problems</div>
          {check.rows.length > 0 && (
            <div style={{ maxHeight: 260, overflow: 'auto' }}>
              <table className="table table--compact">
                <thead><tr><th>Row</th><th>Date</th><th>Holiday</th><th>Type</th></tr></thead>
                <tbody>
                  {check.rows.map((h) => (
                    <tr key={h.row}>
                      <td className="mono muted">{h.row}</td>
                      <td className="mono">{fmtDate(h.date)}{h.end && <span className="sub">to {fmtDate(h.end)}</span>}</td>
                      <td>{h.name}{h.sameDay.length > 0 && <span className="sub">Also on this date: {h.sameDay.join(', ')}</span>}</td>
                      <td>{h.type.charAt(0).toUpperCase() + h.type.slice(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {(check.errors.length > 0 || check.skipped.length > 0) && (
            <div style={{ display: 'grid', gap: 4, padding: '10px 14px', borderTop: '1px solid var(--line)', fontSize: 'var(--fs-xs)' }}>
              {check.errors.map((x) => <div key={`e${x.row}`} style={{ color: 'var(--bad)' }}>Row {x.row}: {x.message}</div>)}
              {check.skipped.map((x) => <div key={`s${x.row}`} className="muted">Row {x.row}: {x.name} ({fmtDate(x.date)}) — {x.reason}, skipped.</div>)}
            </div>
          )}
        </div>
      )}
      {check?.errors.length > 0 && (
        <div className="note" style={{ marginTop: 12 }}><AlertTriangle /><span>Rows with problems are not imported. Fix them in the sheet and choose it again, or import the other rows now and add the rest one by one.</span></div>
      )}
    </Modal>
  );
}
