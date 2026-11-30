import { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Download, FileSpreadsheet, Filter, RotateCcw, Upload } from 'lucide-react';
import { EXPENSE_HEADS, INCOME_HEADS, ledger } from '../../data/misc';
import { fmtDate, inr } from '../../lib/dates';
import { AppHead, Modal, useToast } from '../../components/ui';
import { Legend, MonthBars } from './Dashboard';

const TEMPLATE_COLS = ['Date (DD-MM-YYYY)', 'Head', 'Particulars', 'Amount', 'Mode', 'Voucher No.'];

function downloadTemplate(kind) {
  const heads = kind === 'income' ? INCOME_HEADS : EXPENSE_HEADS;
  const csv = [TEMPLATE_COLS.join(','), `01-12-2026,${heads[0]},Example entry,1000,UPI,${kind === 'income' ? 'R' : 'V'}-001`].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = `${kind}-sheet-template.csv`;
  a.click();
}

/** Upload dialog. CSV is previewed in the browser; .xlsx is parsed by the Python API after upload. */
function UploadDialog({ kind, onClose, onDone }) {
  const input = useRef(null);
  const [file, setFile] = useState(null);
  const [rows, setRows] = useState(null);
  const [over, setOver] = useState(false);

  const pick = async (f) => {
    if (!f) return;
    setFile(f);
    if (f.name.toLowerCase().endsWith('.csv')) {
      const text = await f.text();
      setRows(text.trim().split(/\r?\n/).slice(1, 6).map((l) => l.split(',')));
    } else {
      setRows(ledger.filter((r) => r.kind === kind).slice(0, 4).map((r) => [fmtDate(r.date), r.head, r.particulars, r.amount, r.mode, r.voucher]));
    }
  };

  return (
    <Modal
      title={`Upload ${kind === 'income' ? 'income' : 'expenditure'} sheet`}
      subtitle="Excel (.xlsx) or CSV in the agreed template format"
      onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--primary" disabled={!file} onClick={onDone}><Upload /> Import entries</button></>}
    >
      <label
        className={`dropzone${over ? ' is-over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files?.[0]); }}
      >
        <input ref={input} type="file" accept=".xlsx,.xls,.csv" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
        <FileSpreadsheet />
        <strong>{file ? file.name : 'Drop the sheet here or click to choose'}</strong>
        <span>Columns: {TEMPLATE_COLS.join(' · ')}</span>
      </label>
      <button className="btn btn--ghost btn--sm" style={{ marginTop: 10 }} onClick={() => downloadTemplate(kind)}><Download /> Download blank template</button>

      {rows && (
        <div className="upload-preview">
          <div className="upload-preview__head"><CheckCircle2 /> Sheet read — first {rows.length} rows shown</div>
          <div className="table-wrap">
            <table className="table" style={{ fontSize: 12 }}>
              <thead><tr>{['Date', 'Head', 'Particulars', 'Amount'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>{rows.map((r, i) => <tr key={i}><td className="mono">{r[0]}</td><td>{r[1]}</td><td>{r[2]}</td><td className="mono">{r[3]}</td></tr>)}</tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function Accounts() {
  const toast = useToast();
  const [kind, setKind] = useState('all');
  const [month, setMonth] = useState('');
  const [head, setHead] = useState('');
  const [mode, setMode] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [upload, setUpload] = useState(null);

  const months = [...new Set(ledger.map((r) => r.date.slice(0, 7)))].sort();
  const modes = [...new Set(ledger.map((r) => r.mode))].sort();
  const heads = kind === 'income' ? INCOME_HEADS : kind === 'expense' ? EXPENSE_HEADS : [...INCOME_HEADS, ...EXPENSE_HEADS];

  const rows = useMemo(() => ledger
    .filter((r) => kind === 'all' || r.kind === kind)
    .filter((r) => !month || r.date.startsWith(month))
    .filter((r) => !head || r.head === head)
    .filter((r) => !mode || r.mode === mode)
    .filter((r) => (!from || r.date >= from) && (!to || r.date <= to))
    .sort((a, b) => b.date.localeCompare(a.date)), [kind, month, head, mode, from, to]);

  const inc = rows.filter((r) => r.kind === 'income').reduce((s, r) => s + r.amount, 0);
  const exp = rows.filter((r) => r.kind === 'expense').reduce((s, r) => s + r.amount, 0);
  const reset = () => { setMonth(''); setHead(''); setMode(''); setFrom(''); setTo(''); };

  return (
    <>
      <AppHead
        title="Income & Expenses"
        sub="Income and expenditure for FY 2026–27. Upload monthly sheets from Excel."
        actions={<>
          <button className="btn" onClick={() => setUpload('income')}><Upload /> Income sheet</button>
          <button className="btn" onClick={() => setUpload('expense')}><Upload /> Expenditure sheet</button>
          <button className="btn btn--dark"><Download /> Export</button>
        </>}
      />

      <div className="totals">
        <div><span><i style={{ background: 'var(--glass)' }} />Income</span><b className="amount-in">{inr(inc)}</b></div>
        <div><span><i style={{ background: 'var(--sandstone)' }} />Expenditure</span><b className="amount-out">{inr(exp)}</b></div>
        <div><span>Balance (filtered)</span><b>{inr(inc - exp)}</b></div>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card__head"><h3>Month by month</h3><Legend /></div>
        <MonthBars rows={rows} />
      </div>

      <div className="card">
        <div className="tabs" style={{ padding: '0 12px' }} role="tablist">
          {[['all', 'All entries'], ['income', 'Income'], ['expense', 'Expenditure']].map(([k, l]) => (
            <button key={k} role="tab" aria-selected={kind === k} onClick={() => { setKind(k); setHead(''); }}>{l}<span className="count">{ledger.filter((r) => k === 'all' || r.kind === k).length}</span></button>
          ))}
        </div>
        <div className="toolbar" style={{ padding: 16, borderBottom: '1px solid var(--line)' }}>
          <Filter size={16} className="muted" />
          <select className="select select--sm" style={{ width: 'auto' }} value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month">
            <option value="">All months</option>
            {months.map((m) => <option key={m} value={m}>{new Date(`${m}-01`).toLocaleString('en-IN', { month: 'long', year: 'numeric' })}</option>)}
          </select>
          <select className="select select--sm" style={{ width: 'auto' }} value={head} onChange={(e) => setHead(e.target.value)} aria-label="Head">
            <option value="">All heads</option>{heads.map((h) => <option key={h}>{h}</option>)}
          </select>
          <select className="select select--sm" style={{ width: 'auto' }} value={mode} onChange={(e) => setMode(e.target.value)} aria-label="Mode">
            <option value="">Any mode</option>{modes.map((m) => <option key={m}>{m}</option>)}
          </select>
          <input className="input input--sm" style={{ width: 'auto' }} type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
          <span className="muted">to</span>
          <input className="input input--sm" style={{ width: 'auto' }} type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
          <button className="btn btn--ghost btn--sm" onClick={reset}><RotateCcw /> Reset</button>
        </div>
        <div className="table-wrap">
          <table className="table table--stack">
            <thead><tr><th>Date</th><th>Voucher</th><th>Head</th><th>Particulars</th><th>Mode</th><th className="right">Income</th><th className="right">Expenditure</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td data-label="Date" className="mono">{fmtDate(r.date)}</td>
                  <td data-label="Voucher" className="mono">{r.voucher}</td>
                  <td data-label="Head" className="strong">{r.head}</td>
                  <td data-label="Particulars">{r.particulars}</td>
                  <td data-label="Mode">{r.mode}</td>
                  <td data-label="Income" className="right mono amount-in">{r.kind === 'income' ? inr(r.amount) : ''}</td>
                  <td data-label="Expenditure" className="right mono amount-out">{r.kind === 'expense' ? inr(r.amount) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <div className="empty"><Filter /><p>No entries match these filters.</p></div>}
        </div>
        <div className="pagination"><span>{rows.length} entries</span></div>
      </div>

      {upload && <UploadDialog kind={upload} onClose={() => setUpload(null)} onDone={() => { setUpload(null); toast('Sheet imported. Entries will appear after server validation.'); }} />}
    </>
  );
}
