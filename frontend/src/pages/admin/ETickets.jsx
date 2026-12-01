import { useState } from 'react';
import { CalendarDays, Download, IndianRupee, Plus, Ticket, TrendingUp } from 'lucide-react';
import { ticketSales, ticketTypes } from '../../data/admin';
import { fmtDate, inr, iso, today } from '../../lib/dates';
import { AppHead, Drawer, Stat, useToast } from '../../components/ui';

const total = (rows, id) => rows.reduce((s, r) => s + r[id], 0);
const count = (rows) => ticketTypes.reduce((s, t) => s + total(rows, t.id), 0);
const amount = (rows) => ticketTypes.reduce((s, t) => s + total(rows, t.id) * t.price, 0);

export default function ETickets() {
  const toast = useToast();
  const [rows, setRows] = useState(ticketSales);
  const [adding, setAdding] = useState(false);
  const todayIso = iso(today());
  const todays = rows.filter((r) => r.date === todayIso);
  const month = rows.filter((r) => r.date.slice(0, 7) === todayIso.slice(0, 7));

  const save = (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const entry = { date: f.get('date'), ...Object.fromEntries(ticketTypes.map((t) => [t.id, Number(f.get(t.id) || 0)])) };
    setRows((r) => [entry, ...r.filter((x) => x.date !== entry.date)].sort((a, b) => b.date.localeCompare(a.date)));
    setAdding(false);
    toast(`${count([entry])} tickets recorded for ${fmtDate(entry.date)}.`);
  };

  return (
    <>
      <AppHead title="E-Ticket Management" sub="Tickets sold at the Bar office counter — daily sales, totals and amount collected."
        actions={<><button className="btn"><Download /> Export Excel</button><button className="btn btn--primary" onClick={() => setAdding(true)}><Plus /> Record sales</button></>} />

      <div className="grid grid-4" style={{ marginBottom: 20 }}>
        <Stat icon={Ticket} label="Sold today" value={count(todays).toLocaleString('en-IN')} foot={inr(amount(todays))} />
        <Stat icon={CalendarDays} label="Sold this month" value={count(month).toLocaleString('en-IN')} foot={inr(amount(month))} />
        <Stat icon={TrendingUp} label="Total sold (last 30 days)" value={count(rows).toLocaleString('en-IN')} foot={`${rows.length} working days`} />
        <Stat icon={IndianRupee} label="Amount collected (30 days)" value={inr(amount(rows))} foot="Deposited to the DBA account" />
      </div>

      <div className="tickets-layout">
        <div className="card">
          <div className="card__head"><h3>Daily sales</h3></div>
          <div className="table-wrap">
            <table className="table table--stack">
              <thead><tr><th>Date</th>{ticketTypes.map((t) => <th key={t.id} className="right">{t.short}</th>)}<th className="right">Total</th><th className="right">Amount</th></tr></thead>
              <tbody>
                {rows.slice(0, 14).map((r) => (
                  <tr key={r.date}>
                    <td data-label="Date" style={{ whiteSpace: 'nowrap' }}>{fmtDate(r.date)}</td>
                    {ticketTypes.map((t) => <td key={t.id} data-label={t.short} className="right mono">{r[t.id]}</td>)}
                    <td data-label="Total" className="right mono strong">{count([r])}</td>
                    <td data-label="Amount" className="right mono">{inr(amount([r]))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="card">
          <div className="card__head"><h3>By ticket type · this month</h3></div>
          <div className="card__pad" style={{ display: 'grid', gap: 14 }}>
            {ticketTypes.map((t) => {
              const n = total(month, t.id);
              return (
                <div key={t.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}><strong>{t.name}</strong><span className="mono">{n.toLocaleString('en-IN')}</span></div>
                  <div className="muted" style={{ fontSize: 'var(--fs-sm)' }}>{inr(t.price)} each · {inr(n * t.price)}</div>
                  <div className="meter" style={{ marginTop: 6 }}><span style={{ width: `${(n / Math.max(1, count(month))) * 100}%` }} /></div>
                </div>
              );
            })}
            <p className="sample-note" style={{ margin: 0 }}>Ticket types and prices are samples — the Treasurer sets them in Site Settings.</p>
          </div>
        </div>
      </div>

      {adding && (
        <Drawer title="Record ticket sales" subtitle="Enter the day's counter sales." onClose={() => setAdding(false)}
          footer={<><button className="btn" onClick={() => setAdding(false)}>Cancel</button><button className="btn btn--primary" form="ticket-form" type="submit"><Plus /> Save</button></>}>
          <form id="ticket-form" className="form-grid" onSubmit={save}>
            <div className="field span-2"><label htmlFor="t-date">Date</label><input id="t-date" name="date" className="input" type="date" defaultValue={todayIso} required /></div>
            {ticketTypes.map((t) => (
              <div key={t.id} className="field span-2"><label htmlFor={`t-${t.id}`}>{t.name} ({inr(t.price)})</label><input id={`t-${t.id}`} name={t.id} className="input mono" type="number" min="0" inputMode="numeric" placeholder="0" /></div>
            ))}
          </form>
        </Drawer>
      )}
    </>
  );
}
