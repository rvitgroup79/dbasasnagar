import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CreditCard, Download, FileSpreadsheet, FileText, MessageCircle, PieChart, Users, Wallet } from 'lucide-react';
import { api, download, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { fmtDate, inr, iso, today } from '../../lib/dates';
import { useOffice } from '../../lib/office';
import { site } from '../../config/site';
import { AppHead, Async, useToast } from '../../components/ui';

// Reports: each one downloads as Excel, or opens as a printable A4 report (PDF button → the
// print window → "Save as PDF"). Both come from the same server route: the Excel file, or
// the same rows with ?format=json for the printed version.

const fyStart = () => { const d = today(); return d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; };
const fyLabel = () => `${fyStart()}–${String(fyStart() + 1).slice(2)}`;
const asOn = () => `as on ${fmtDate(iso(today()))}`;

// path: the export route (a function when it depends on the date). file: the download's name
// (the date is added). sub: the line under the printed title. unit: what one row is.
// pdfKeys: the columns printed, when not all of them (the Excel file always has every column).
const REPORTS = [
  { id: 'members', icon: Users, title: 'Members register', text: 'All members with enrolment no., chamber, mobile and status.', path: '/admin/members/export?status=current', file: 'dba-members-register', sub: () => `All members, active and suspended, ${asOn()}`, unit: ['member', 'members'] },
  { id: 'defaulters', icon: CreditCard, title: 'Subscription defaulters', text: 'Members with dues pending and the date they are paid up to.', path: '/admin/members/export?dues=pending', file: 'dba-subscription-defaulters', sub: () => `Approved members with subscription dues pending, ${asOn()}`, unit: ['member', 'members'], pdfKeys: ['name', 'enrolment', 'type', 'mobile', 'chamber', 'status', 'paidUntil', 'dues'] },
  { id: 'accounts', icon: Wallet, title: 'Income & expenditure statement', text: 'Every entry for the financial year, with totals and balance.', path: () => `/admin/accounts/export?fy=${fyStart()}`, file: 'dba-income-expenditure', sub: () => `Financial year ${fyLabel()} (1 April – 31 March)`, unit: ['entry', 'entries'], perm: 'accounts.view' },
  { id: 'collections', icon: FileSpreadsheet, title: 'Collections register', text: 'Every receipt — online and at the counter.', path: '/admin/subscriptions/payments/export?status=PAID', file: 'dba-collections-register', sub: () => `Subscription receipts, online and at the counter, ${asOn()}`, unit: ['receipt', 'receipts'], perm: 'subscriptions.view' },
  { id: 'whatsapp', icon: MessageCircle, title: 'WhatsApp delivery report', text: 'Each WhatsApp notice: who it went to, and how many messages were sent or failed.', path: '/notices/whatsapp-report', file: 'dba-whatsapp-report', sub: () => `WhatsApp broadcasts, newest first, ${asOn()}`, unit: ['broadcast', 'broadcasts'], perm: 'notices.post' },
  { id: 'voters', icon: PieChart, title: 'Voter list', text: 'Approved members eligible to vote (dues cleared) for elections.', path: '/admin/members/export?status=APPROVED&dues=paid', file: 'dba-voter-list', sub: () => `Approved members with dues cleared (and life members), ${asOn()}`, unit: ['member', 'members'], pdfKeys: ['name', 'enrolment', 'year', 'since', 'type', 'chamber', 'paidUntil', 'dues'] },
];

const pathOf = (r) => (typeof r.path === 'function' ? r.path() : r.path);
const jsonPath = (r) => { const p = pathOf(r); return `${p}${p.includes('?') ? '&' : '?'}format=json`; };

/** A value as printed: amounts in rupees, dates as 04 Dec 2026, counts with Indian commas. */
function cell(col, v) {
  if (v === null || v === undefined || v === '') return '';
  if (col.type === 'money') return inr(v);
  if (col.type === 'date') return /^\d{4}-\d{2}-\d{2}$/.test(v) ? fmtDate(v) : v;
  if (col.type === 'number') return Number(v).toLocaleString('en-IN');
  const text = String(v);
  // An email address may wrap after its "@" (words are never split in the middle).
  const at = text.indexOf('@');
  return at > 0 ? <>{text.slice(0, at + 1)}<wbr />{text.slice(at + 1)}</> : text;
}

/** The printable report: letterhead, title, the table (with any totals) and a footer. Only seen when printing. */
function ReportSheet({ report, data, sub }) {
  const { addressLines, phone, email } = useOffice();
  const cols = report.pdfKeys ? report.pdfKeys.map((k) => data.columns.find((c) => c.key === k)).filter(Boolean) : data.columns;
  const right = (c) => c.type === 'money' || c.type === 'number';
  const n = data.rows.length;
  return (
    <div className="report-sheet" aria-hidden="true">
      <header className="report-sheet__head">
        <img src="/logo.svg" alt="" />
        <div>
          <strong>{site.association}</strong>
          <span className="report-sheet__pa pa" lang="pa">ਜ਼ਿਲ੍ਹਾ ਬਾਰ ਐਸੋਸੀਏਸ਼ਨ, ਐਸ.ਏ.ਐਸ. ਨਗਰ</span>
          <span>{addressLines.join(', ') || 'S.A.S. Nagar (Mohali), Punjab'}</span>
          {(phone || email) && <span>{[phone && `Phone ${phone}`, email].filter(Boolean).join(' · ')}</span>}
        </div>
      </header>
      <div className="report-sheet__title"><h1>{report.title}</h1><p>{sub}</p></div>
      {n === 0 ? <p className="report-sheet__empty">Nothing to show: there are no {report.unit[1]} in this report yet.</p> : (
        <table>
          <thead><tr><th className="sn">#</th>{cols.map((c) => <th key={c.key} className={right(c) ? 'num' : undefined}>{c.header}</th>)}</tr></thead>
          <tbody>
            {data.rows.map((r, i) => (
              <tr key={i}><td className="sn">{i + 1}</td>{cols.map((c) => <td key={c.key} className={right(c) ? 'num' : c.type === 'date' ? 'date' : undefined}>{cell(c, r[c.key])}</td>)}</tr>
            ))}
            {(data.totals ?? []).map((t, i) => (
              <tr key={`t${i}`} className="is-total"><td className="sn" />{cols.map((c) => <td key={c.key} className={right(c) ? 'num' : undefined}>{cell(c, t[c.key])}</td>)}</tr>
            ))}
          </tbody>
        </table>
      )}
      <footer className="report-sheet__foot">
        <span>{n.toLocaleString('en-IN')} {report.unit[n === 1 ? 0 : 1]}</span>
        <span>Printed on {fmtDate(iso(today()))} · {site.domain}</span>
      </footer>
    </div>
  );
}

function HBars({ rows, tone }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="muted" style={{ margin: 0 }}>Nothing to show yet.</p>;
  return rows.map((r) => (
    <div key={r.label} className={`hbar${tone === 'out' ? ' hbar--out' : ''}`}><span>{r.label}</span><i style={{ width: `${(r.value / max) * 100}%` }} /><b className="mono">{r.text ?? r.value}</b></div>
  ));
}

export default function Reports() {
  const toast = useToast();
  const { can } = useAuth();
  const q = useApi('/admin/reports');
  const [busy, setBusy] = useState(null); // 'members-xlsx', 'members-pdf' …
  const [sheet, setSheet] = useState(null); // the report being printed: { report, data, sub }

  const excel = async (r) => {
    setBusy(`${r.id}-xlsx`);
    const name = `${r.file}-${iso(today())}.xlsx`;
    try { await download(pathOf(r), name, { name }); } catch (err) { toast.error(err); } finally { setBusy(null); }
  };
  const pdf = async (r) => {
    setBusy(`${r.id}-pdf`);
    try { setSheet({ report: r, data: await api.get(jsonPath(r)), sub: r.sub() }); } catch (err) { toast.error(err); } finally { setBusy(null); }
  };

  // With a report loaded: print only it (A4 landscape), named for the PDF file, once the fonts
  // are ready; put the page back when the print window closes.
  useEffect(() => {
    if (!sheet) return undefined;
    const title = document.title;
    document.title = `${sheet.report.title} - ${site.shortName} - ${iso(today())}`; // the file name when saved as PDF
    document.body.classList.add('print-report');
    const done = () => setSheet(null);
    window.addEventListener('afterprint', done);
    let cancelled = false;
    document.fonts.ready.then(() => { if (!cancelled) window.print(); });
    return () => {
      cancelled = true;
      window.removeEventListener('afterprint', done);
      document.body.classList.remove('print-report');
      document.title = title;
    };
  }, [sheet]);

  return (
    <>
      <AppHead title="Reports" sub="Download registers and statements as Excel, or as PDF (opens the print window — choose “Save as PDF”)." />
      <div className="report-grid">
        {REPORTS.filter((r) => (!r.perm || can(r.perm)) && (r.id !== 'whatsapp' || q.data?.whatsappLive)).map((r) => (
          <div key={r.id} className="card report">
            <span className="task__icon"><r.icon /></span>
            <div><strong>{r.title}</strong><p>{r.text}</p></div>
            <div className="toolbar">
              <button className="btn btn--sm" disabled={busy === `${r.id}-xlsx`} onClick={() => excel(r)}><Download /> {busy === `${r.id}-xlsx` ? 'Preparing…' : 'Excel'}</button>
              <button className="btn btn--sm btn--ghost" disabled={busy === `${r.id}-pdf`} onClick={() => pdf(r)} title="Opens the print window: choose “Save as PDF”"><FileText /> {busy === `${r.id}-pdf` ? 'Preparing…' : 'PDF'}</button>
            </div>
          </div>
        ))}
      </div>
      {sheet && createPortal(<ReportSheet {...sheet} />, document.body)}
      <Async state={q}>
        {(d) => (
          <>
            <div className="grid grid-2" style={{ marginTop: 20 }}>
              <div className="card">
                <div className="card__head"><h3>Members by practice area</h3><span className="muted">{d.members.total} members</span></div>
                <div className="card__pad hbars"><HBars rows={d.members.byArea.map((a) => ({ label: a.area, value: a.count }))} /></div>
              </div>
              <div className="card">
                <div className="card__head"><h3>Membership &amp; dues</h3><span className="muted">Approved members</span></div>
                <div className="card__pad hbars">
                  <HBars rows={[
                    { label: 'Regular', value: d.members.regular },
                    { label: 'Provisional', value: d.members.provisional },
                    { label: 'Paid up', value: d.members.paidUp },
                  ]} />
                  <HBars tone="out" rows={[{ label: 'Dues pending', value: d.members.duesPending }]} />
                </div>
              </div>
            </div>
            {(d.accounts || d.collections) && (
              <div className="grid grid-2" style={{ marginTop: 20 }}>
                {d.accounts && (
                  <div className="card">
                    <div className="card__head"><h3>Expenditure by head</h3><span className="muted">FY {d.accounts.fy}</span></div>
                    <div className="card__pad hbars"><HBars tone="out" rows={d.accounts.heads.filter((h) => h.kind === 'expense').map((h) => ({ label: h.head, value: h.amount, text: inr(h.amount) }))} /></div>
                  </div>
                )}
                {d.accounts && (
                  <div className="card">
                    <div className="card__head"><h3>Income by head</h3><span className="muted">FY {d.accounts.fy}</span></div>
                    <div className="card__pad hbars"><HBars rows={d.accounts.heads.filter((h) => h.kind === 'income').map((h) => ({ label: h.head, value: h.amount, text: inr(h.amount) }))} /></div>
                  </div>
                )}
                {d.collections && (
                  <div className="card">
                    <div className="card__head"><h3>Subscription collections by month</h3><span className="muted">Last 12 months</span></div>
                    <div className="card__pad hbars">
                      <HBars rows={d.collections.map((c) => ({ label: new Date(`${c.month}-01T00:00:00`).toLocaleString('en-IN', { month: 'short', year: 'numeric' }), value: c.amount, text: `${inr(c.amount)} · ${c.count}` }))} />
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </Async>
    </>
  );
}
