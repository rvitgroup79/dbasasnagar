import { CreditCard, Download, FileSpreadsheet, MessageCircle, PieChart, Users, Wallet } from 'lucide-react';
import { members, PRACTICE_AREAS } from '../../data/members';
import { ledger, EXPENSE_HEADS } from '../../data/misc';
import { inr } from '../../lib/dates';
import { AppHead, useToast } from '../../components/ui';

const REPORTS = [
  { icon: Users, title: 'Members register', text: 'All members with enrolment no., chamber, mobile and status.' },
  { icon: CreditCard, title: 'Subscription defaulters', text: 'Members with dues pending, amount and months.' },
  { icon: Wallet, title: 'Income & expenditure statement', text: 'Month-wise statement for the financial year.' },
  { icon: FileSpreadsheet, title: 'Collections register', text: 'Every receipt — online and at the counter.' },
  { icon: MessageCircle, title: 'WhatsApp delivery report', text: 'Messages sent, delivered and read per announcement.' },
  { icon: PieChart, title: 'Voter list', text: 'Members eligible to vote (dues cleared) for elections.' },
];

export default function Reports() {
  const toast = useToast();
  const byArea = PRACTICE_AREAS.map((a) => [a, members.filter((m) => m.area === a).length]).sort((a, b) => b[1] - a[1]);
  const maxA = byArea[0][1];
  const expByHead = EXPENSE_HEADS.map((h) => [h, ledger.filter((l) => l.head === h).reduce((s, l) => s + l.amount, 0)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
  const maxE = expByHead[0][1];

  return (
    <>
      <AppHead title="Reports" sub="Download registers and statements as Excel or PDF." />
      <div className="report-grid">
        {REPORTS.map((r) => (
          <div key={r.title} className="card report">
            <span className="task__icon"><r.icon /></span>
            <div><strong>{r.title}</strong><p>{r.text}</p></div>
            <div className="toolbar">
              <button className="btn btn--sm" onClick={() => toast(`${r.title} — Excel download (sample).`)}><Download /> Excel</button>
              <button className="btn btn--sm btn--ghost" onClick={() => toast(`${r.title} — PDF download (sample).`)}>PDF</button>
            </div>
          </div>
        ))}
      </div>
      <div className="grid grid-2" style={{ marginTop: 20 }}>
        <div className="card">
          <div className="card__head"><h3>Members by practice area</h3><span className="muted">{members.length} members</span></div>
          <div className="card__pad hbars">
            {byArea.map(([a, n]) => (
              <div key={a} className="hbar"><span>{a}</span><i style={{ width: `${(n / maxA) * 100}%` }} /><b className="mono">{n}</b></div>
            ))}
          </div>
        </div>
        <div className="card">
          <div className="card__head"><h3>Expenditure by head</h3><span className="muted">FY 2026–27</span></div>
          <div className="card__pad hbars">
            {expByHead.map(([h, v]) => (
              <div key={h} className="hbar hbar--out"><span>{h}</span><i style={{ width: `${(v / maxE) * 100}%` }} /><b className="mono">{inr(v)}</b></div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
