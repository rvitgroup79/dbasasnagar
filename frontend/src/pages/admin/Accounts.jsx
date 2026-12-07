import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Filter, Pencil, Plus, RotateCcw, Save, Search, Trash2, Undo2, Upload } from 'lucide-react';
import { fmtDate, inr, iso, today } from '../../lib/dates';
import { api, download, formData, qs, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { AppHead, Async, Drawer, Modal, useConfirm, useToast } from '../../components/ui';
import { Legend, MonthBars } from './Dashboard';

const TEMPLATE_COLS = ['Date (DD-MM-YYYY)', 'Head', 'Particulars', 'Amount', 'Mode', 'Voucher No.'];
const kindLabel = (k) => (k === 'income' ? 'income' : 'expenditure');

/** Financial years to offer: the current one and the four before it. */
function fyOptions() {
  const d = today();
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return Array.from({ length: 5 }, (_, i) => y - i).map((s) => ({ value: String(s), label: `${s}–${String(s + 1).slice(2)}` }));
}
const lastDay = (ym) => iso(new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0));

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/** Upload dialog: the server reads the sheet and shows a preview with any row problems first. */
function UploadDialog({ kind, onClose, onDone }) {
  const toast = useToast();
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [skip, setSkip] = useState(false);

  const pick = async (f) => {
    if (!f) return;
    setFile(f); setPreview(null); setSkip(false);
    setBusy(true);
    try { setPreview(await api.post('/admin/accounts/import?preview=1', formData({ file: f, kind }))); } catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  const doImport = async () => {
    setBusy(true);
    try {
      const r = await api.post('/admin/accounts/import', formData({ file, kind, skipErrors: skip ? 'true' : undefined }));
      toast(`${r.rows} ${kindLabel(kind)} entries imported (${inr(r.total)})${r.skipped?.length ? `, ${r.skipped.length} rows skipped` : ''}.`);
      onDone();
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  const template = async () => { try { await download(`/admin/accounts/template?kind=${kind}`, `dba-${kindLabel(kind)}-template.xlsx`); } catch (err) { toast.error(err); } };
  const hasErrors = preview?.errors?.length > 0;

  return (
    <Modal
      title={`Upload ${kindLabel(kind)} sheet`}
      subtitle="Excel (.xlsx) or CSV in the agreed template format"
      onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--primary" disabled={!preview?.rows || busy || (hasErrors && !skip)} onClick={doImport}><Upload /> Import {preview?.rows ? `${preview.rows} entries` : 'entries'}</button></>}
    >
      <label
        className={`dropzone${over ? ' is-over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files?.[0]); }}
      >
        <input type="file" accept=".xlsx,.xls,.csv" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
        <FileSpreadsheet />
        <strong>{file ? file.name : 'Drop the sheet here or click to choose'}</strong>
        <span>Columns: {TEMPLATE_COLS.join(' · ')}</span>
      </label>
      <button className="btn btn--ghost btn--sm" style={{ marginTop: 10 }} onClick={template}><Download /> Download blank template</button>

      {busy && !preview && <p className="muted">Reading the sheet…</p>}
      {preview && (
        <div className="upload-preview">
          <div className="upload-preview__head"><CheckCircle2 /> Sheet read — {preview.rows} valid rows, total {inr(preview.total)}{preview.entries.length < preview.rows ? ` · first ${preview.entries.length} shown` : ''}</div>
          {preview.entries.length > 0 && (
            <div className="table-wrap" style={{ maxHeight: 260, overflow: 'auto' }}>
              <table className="table" style={{ fontSize: 12 }}>
                <thead><tr>{['Date', 'Head', 'Particulars', 'Amount'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
                <tbody>{preview.entries.map((r, i) => <tr key={i}><td className="mono">{fmtDate(r.date)}</td><td>{r.head}</td><td>{r.particulars}</td><td className="mono">{inr(r.amount)}</td></tr>)}</tbody>
              </table>
            </div>
          )}
          {hasErrors && (
            <div style={{ marginTop: 12 }}>
              <div className="upload-preview__head" style={{ color: 'var(--bad)' }}><AlertTriangle /> {preview.errors.length} row(s) have problems</div>
              {preview.errors.slice(0, 15).map((e) => <div key={e.row} className="muted" style={{ fontSize: 'var(--fs-xs)' }}>Row {e.row}: {e.message}</div>)}
              <label className="check" style={{ marginTop: 10 }}><input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} /> Skip rows with problems and import the rest</label>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function EntryDrawer({ entry, heads, onClose, onSaved }) {
  const toast = useToast();
  const [kind, setKind] = useState(entry?.kind ?? 'income');
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    setBusy(true);
    try {
      const body = { ...f, kind, amount: Number(f.amount) };
      if (entry) await api.patch(`/admin/accounts/${entry.id}`, body); else await api.post('/admin/accounts', body);
      toast(entry ? 'Entry updated.' : 'Entry added.');
      onSaved();
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  const list = heads?.[kind] ?? [];
  return (
    <Drawer title={entry ? 'Edit entry' : 'Add entry'} subtitle="A single income or expenditure entry" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--primary" form="entry-form" type="submit" disabled={busy}><Save /> Save</button></>}>
      <form id="entry-form" className="form-grid" onSubmit={save}>
        <div className="field"><label htmlFor="en-k">Type</label><select id="en-k" className="select" value={kind} onChange={(e) => setKind(e.target.value)}><option value="income">Income</option><option value="expense">Expenditure</option></select></div>
        <div className="field"><label htmlFor="en-d">Date</label><input id="en-d" name="date" className="input" type="date" defaultValue={entry?.date ?? iso(today())} required /></div>
        <div className="field span-2"><label htmlFor="en-h">Head</label><input id="en-h" name="head" className="input" list="en-heads" defaultValue={entry?.head ?? ''} required /><datalist id="en-heads">{list.map((h) => <option key={h} value={h} />)}</datalist></div>
        <div className="field span-2"><label htmlFor="en-p">Particulars</label><input id="en-p" name="particulars" className="input" defaultValue={entry?.particulars ?? ''} /></div>
        <div className="field"><label htmlFor="en-a">Amount (₹)</label><input id="en-a" name="amount" className="input mono" type="number" min="1" defaultValue={entry?.amount ?? ''} required /></div>
        <div className="field"><label htmlFor="en-m">Mode</label><input id="en-m" name="mode" className="input" list="en-modes" defaultValue={entry?.mode ?? ''} /><datalist id="en-modes">{(heads?.modes ?? []).map((m) => <option key={m} value={m} />)}</datalist></div>
        <div className="field"><label htmlFor="en-v">Voucher no.</label><input id="en-v" name="voucher" className="input mono" defaultValue={entry?.voucher ?? ''} /></div>
      </form>
    </Drawer>
  );
}

function Uploads({ canManage, onChange }) {
  const toast = useToast();
  const confirm = useConfirm();
  const q = useApi('/admin/accounts/imports');
  const [busy, setBusy] = useState(null);
  const undo = async (u) => {
    if (!(await confirm({ message: `Remove all ${u.rows} entries added by “${u.fileName}”?`, confirmLabel: 'Remove', danger: true }))) return;
    setBusy(u.id);
    try { await api.del(`/admin/accounts/imports/${u.id}`); toast(`Upload removed — ${u.rows} entries deleted.`); q.reload(); onChange(); } catch (err) { toast.error(err); } finally { setBusy(null); }
  };
  return (
    <div className="card" style={{ marginTop: 20 }}>
      <div className="card__head"><h3>Uploaded sheets</h3></div>
      <Async state={q}>
        {(rows) => (rows.length ? (
          <div className="table-wrap">
            <table className="table table--stack">
              <thead><tr><th>File</th><th>Type</th><th className="right">Entries</th><th>Uploaded</th><th /></tr></thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={u.id}>
                    <td data-label="" className="strong"><FileSpreadsheet size={14} /> {u.fileName}</td>
                    <td data-label="Type">{u.kind === 'income' ? 'Income' : 'Expenditure'}</td>
                    <td data-label="Entries" className="right mono">{u.rows}</td>
                    <td data-label="Uploaded">{u.at}<span className="sub">{u.uploadedBy}</span></td>
                    <td data-label="" className="right">{canManage && <button className="btn btn--ghost btn--sm" disabled={busy === u.id} onClick={() => undo(u)}><Undo2 /> Undo upload</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="empty"><FileSpreadsheet /><p>No sheets uploaded yet.</p></div>)}
      </Async>
    </div>
  );
}

export default function Accounts() {
  const toast = useToast();
  const confirm = useConfirm();
  const { can } = useAuth();
  const canManage = can('accounts.manage');
  const fys = fyOptions();
  const [fy, setFy] = useState(fys[0].value);
  const [kind, setKind] = useState('all');
  const [month, setMonth] = useState('');
  const [head, setHead] = useState('');
  const [mode, setMode] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [upload, setUpload] = useState(null);
  const [editing, setEditing] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [busy, setBusy] = useState(null);
  const [ver, setVer] = useState(0);
  const dq = useDebounced(q.trim());

  const summary = useApi(`/admin/accounts/summary?fy=${fy}`);
  const heads = useApi('/admin/accounts/heads');
  // A month or a date range overrides the financial year.
  const range = month ? { from: `${month}-01`, to: lastDay(month) } : (from || to) ? { from, to } : { fy };
  const filters = { kind: kind === 'all' ? '' : kind, head, mode, q: dq, ...range };
  const list = useApi(`/admin/accounts${qs({ ...filters, page })}`);
  useEffect(() => setPage(1), [fy, kind, month, head, mode, from, to, dq]);

  const months = summary.data?.months.map((m) => m.month) ?? [];
  const headList = kind === 'income' ? heads.data?.income : kind === 'expense' ? heads.data?.expense : [...(heads.data?.income ?? []), ...(heads.data?.expense ?? [])];
  const reset = () => { setMonth(''); setHead(''); setMode(''); setFrom(''); setTo(''); setQ(''); };
  const refresh = () => { list.reload(); summary.reload(); heads.reload(); setVer((v) => v + 1); };
  const exportXlsx = async () => {
    setExporting(true);
    try { await download(`/admin/accounts/export${qs(filters)}`, 'dba-accounts.xlsx'); } catch (err) { toast.error(err); } finally { setExporting(false); }
  };
  const remove = async (r) => {
    if (!(await confirm({ message: `Delete ${r.head} ${inr(r.amount)} on ${fmtDate(r.date)}?`, confirmLabel: 'Delete', danger: true }))) return;
    setBusy(r.id);
    try { await api.del(`/admin/accounts/${r.id}`); toast('Entry deleted.'); refresh(); } catch (err) { toast.error(err); } finally { setBusy(null); }
  };
  const t = list.data?.totals;
  const fyLabel = fys.find((x) => x.value === fy)?.label;

  return (
    <>
      <AppHead
        title="Income & Expenses"
        sub={`Income and expenditure for FY ${fyLabel}. ${canManage ? 'Upload monthly sheets from Excel.' : 'View only — the Treasurer uploads the sheets.'}`}
        actions={<>
          {canManage && <button className="btn" onClick={() => setUpload('income')}><Upload /> Income sheet</button>}
          {canManage && <button className="btn" onClick={() => setUpload('expense')}><Upload /> Expenditure sheet</button>}
          {canManage && <button className="btn" onClick={() => setEditing({})}><Plus /> Add entry</button>}
          <button className="btn btn--dark" onClick={exportXlsx} disabled={exporting}><Download /> Export</button>
        </>}
      />

      <div className="totals">
        <div><span><i style={{ background: 'var(--glass)' }} />Income</span><b className="amount-in">{t ? inr(t.income) : '…'}</b></div>
        <div><span><i style={{ background: 'var(--sandstone)' }} />Expenditure</span><b className="amount-out">{t ? inr(t.expense) : '…'}</b></div>
        <div><span>Balance (filtered)</span><b>{t ? inr(t.balance) : '…'}</b></div>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card__head"><h3>Month by month · FY {fyLabel}</h3><Legend /></div>
        <Async state={summary}>{(s) => <MonthBars months={s.months} />}</Async>
      </div>

      <div className="card">
        <div className="tabs" style={{ padding: '0 12px' }} role="tablist">
          {[['all', 'All entries'], ['income', 'Income'], ['expense', 'Expenditure']].map(([k, l]) => (
            <button key={k} role="tab" aria-selected={kind === k} onClick={() => { setKind(k); setHead(''); }}>{l}{kind === k && list.data && <span className="count">{list.data.total}</span>}</button>
          ))}
        </div>
        <div className="toolbar" style={{ padding: 16, borderBottom: '1px solid var(--line)', flexWrap: 'wrap' }}>
          <Filter size={16} className="muted" />
          <select className="select select--sm" style={{ width: 'auto' }} value={fy} onChange={(e) => { setFy(e.target.value); setMonth(''); }} aria-label="Financial year">
            {fys.map((x) => <option key={x.value} value={x.value}>FY {x.label}</option>)}
          </select>
          <select className="select select--sm" style={{ width: 'auto' }} value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month">
            <option value="">All months</option>
            {months.map((m) => <option key={m} value={m}>{new Date(`${m}-01T00:00:00`).toLocaleString('en-IN', { month: 'long', year: 'numeric' })}</option>)}
          </select>
          <select className="select select--sm" style={{ width: 'auto' }} value={head} onChange={(e) => setHead(e.target.value)} aria-label="Head">
            <option value="">All heads</option>{(headList ?? []).map((h) => <option key={h}>{h}</option>)}
          </select>
          <select className="select select--sm" style={{ width: 'auto' }} value={mode} onChange={(e) => setMode(e.target.value)} aria-label="Mode">
            <option value="">Any mode</option>{(heads.data?.modes ?? []).map((m) => <option key={m}>{m}</option>)}
          </select>
          <input className="input input--sm" style={{ width: 'auto' }} type="date" value={from} onChange={(e) => { setFrom(e.target.value); setMonth(''); }} aria-label="From date" />
          <span className="muted">to</span>
          <input className="input input--sm" style={{ width: 'auto' }} type="date" value={to} onChange={(e) => { setTo(e.target.value); setMonth(''); }} aria-label="To date" />
          <div className="input-icon"><Search /><input className="input input--sm" placeholder="Particulars or voucher" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search entries" /></div>
          <button className="btn btn--ghost btn--sm" onClick={reset}><RotateCcw /> Reset</button>
        </div>
        <Async state={list}>
          {(d) => (
            <>
              <div className="table-wrap">
                <table className="table table--stack table--wide">
                  <thead><tr><th>Date</th><th>Voucher</th><th>Head</th><th>Particulars</th><th>Mode</th><th className="right">Income</th><th className="right">Expenditure</th>{canManage && <th />}</tr></thead>
                  <tbody>
                    {d.items.map((r) => (
                      <tr key={r.id}>
                        <td data-label="Date" className="mono">{fmtDate(r.date)}</td>
                        <td data-label="Voucher" className="mono">{r.voucher}</td>
                        <td data-label="Head" className="strong">{r.head}</td>
                        <td data-label="Particulars">{r.particulars}</td>
                        <td data-label="Mode">{r.mode}</td>
                        <td data-label="Income" className="right mono amount-in">{r.kind === 'income' ? inr(r.amount) : ''}</td>
                        <td data-label="Expenditure" className="right mono amount-out">{r.kind === 'expense' ? inr(r.amount) : ''}</td>
                        {canManage && (
                          <td data-label="" className="right" style={{ whiteSpace: 'nowrap' }}>
                            <button className="btn btn--ghost btn--icon btn--sm" aria-label="Edit entry" onClick={() => setEditing(r)}><Pencil /></button>
                            <button className="btn btn--ghost btn--icon btn--sm" aria-label="Delete entry" disabled={busy === r.id} onClick={() => remove(r)}><Trash2 /></button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {d.items.length === 0 && <div className="empty"><Filter /><p>No entries match these filters.</p></div>}
              </div>
              <div className="pagination">
                <span>{d.total} entries</span>
                {d.pages > 1 && (
                  <div className="pages">
                    {Array.from({ length: d.pages }, (_, i) => i + 1)
                      .filter((n) => n === 1 || n === d.pages || Math.abs(n - d.page) <= 2)
                      .map((n) => <button key={n} aria-current={d.page === n ? 'page' : undefined} onClick={() => setPage(n)}>{n}</button>)}
                  </div>
                )}
              </div>
            </>
          )}
        </Async>
      </div>

      <Uploads key={ver} canManage={canManage} onChange={refresh} />

      {upload && <UploadDialog kind={upload} onClose={() => setUpload(null)} onDone={() => { setUpload(null); refresh(); }} />}
      {editing && <EntryDrawer entry={editing.id ? editing : null} heads={heads.data} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />}
    </>
  );
}
