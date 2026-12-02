import { useState } from 'react';
import { CalendarDays, Download, IndianRupee, Pencil, Plus, Save, Ticket, Trash2, TrendingUp } from 'lucide-react';
import { fmtDate, inr, iso, today } from '../../lib/dates';
import { api, download, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { AppHead, Async, Drawer, Stat, useConfirm, useToast } from '../../components/ui';

const rowTotal = (types, r) => types.reduce((s, t) => s + (r[t.id] ?? 0), 0);

function PricesDrawer({ types, onClose, onSaved }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const changed = types.filter((t) => Number(f.get(`p-${t.id}`)) !== t.price || Boolean(f.get(`a-${t.id}`)) !== t.active);
    if (!changed.length) { onClose(); return; }
    setBusy(true);
    try {
      for (const t of changed) await api.patch(`/admin/etickets/types/${t.id}`, { price: Number(f.get(`p-${t.id}`)), active: Boolean(f.get(`a-${t.id}`)) });
      toast('Ticket prices saved.');
      onSaved();
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  return (
    <Drawer title="Ticket types & prices" subtitle="New prices apply to sales recorded from now on." onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--primary" form="price-form" type="submit" disabled={busy}><Save /> Save</button></>}>
      <form id="price-form" className="form-grid" onSubmit={save}>
        {types.map((t) => (
          <div key={t.id} className="span-2 form-grid" style={{ gap: 8 }}>
            <div className="field span-2"><label htmlFor={`p-${t.id}`}>{t.name} (₹)</label><input id={`p-${t.id}`} name={`p-${t.id}`} className="input mono" type="number" min="0" defaultValue={t.price} required /></div>
            <label className="check span-2"><input type="checkbox" name={`a-${t.id}`} defaultChecked={t.active} /> On sale</label>
          </div>
        ))}
      </form>
    </Drawer>
  );
}

function RecentEntries({ canDelete, version, onChange }) {
  const toast = useToast();
  const confirm = useConfirm();
  const from = iso(new Date(today().getTime() - 6 * 86400000));
  const q = useApi(`/admin/etickets/sales?from=${from}&v=${version}`);
  const [busy, setBusy] = useState(null);
  const remove = async (s) => {
    if (!(await confirm({ message: `Delete ${s.quantity} ${s.typeName} on ${fmtDate(s.date)}?`, confirmLabel: 'Delete', danger: true }))) return;
    setBusy(s.id);
    try { await api.del(`/admin/etickets/sales/${s.id}`); toast('Entry deleted.'); onChange(); } catch (err) { toast.error(err); } finally { setBusy(null); }
  };
  return (
    <div className="card" style={{ marginTop: 20 }}>
      <div className="card__head"><h3>Entries · last 7 days</h3></div>
      <Async state={q}>
        {(rows) => (rows.length ? (
          <div className="table-wrap">
            <table className="table table--stack">
              <thead><tr><th>Date</th><th>Ticket</th><th className="right">Quantity</th><th className="right">Amount</th><th>Recorded</th>{canDelete && <th />}</tr></thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id}>
                    <td data-label="Date" style={{ whiteSpace: 'nowrap' }}>{fmtDate(s.date)}</td>
                    <td data-label="Ticket">{s.typeName}</td>
                    <td data-label="Quantity" className="right mono">{s.quantity}</td>
                    <td data-label="Amount" className="right mono">{inr(s.amount)}</td>
                    <td data-label="Recorded">{s.by || '—'}<span className="sub">{s.at}</span></td>
                    {canDelete && <td data-label="" className="right"><button className="btn btn--ghost btn--icon btn--sm" aria-label="Delete entry" disabled={busy === s.id} onClick={() => remove(s)}><Trash2 /></button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="empty"><Ticket /><p>No sales entered in the last 7 days.</p></div>)}
      </Async>
    </div>
  );
}

export default function ETickets() {
  const toast = useToast();
  const { can } = useAuth();
  const [version, setVersion] = useState(0);
  const summary = useApi(`/admin/etickets/summary?days=30&v=${version}`);
  const [adding, setAdding] = useState(false);
  const [pricing, setPricing] = useState(false);
  const [busy, setBusy] = useState(false);
  const todayIso = iso(today());
  const refresh = () => setVersion((v) => v + 1);

  const exportXlsx = async () => { try { await download('/admin/etickets/export', 'dba-etickets.xlsx'); } catch (err) { toast.error(err); } };

  const save = async (e, types) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const items = types.map((t) => ({ type: t.id, quantity: Number(f.get(t.id) || 0) })).filter((i) => i.quantity > 0);
    if (!items.length) { toast.error('Enter the number sold for at least one ticket type.'); return; }
    setBusy(true);
    try {
      const r = await api.post('/admin/etickets/sales', { date: f.get('date'), items });
      setAdding(false);
      toast(`${r.tickets} tickets (${inr(r.amount)}) recorded for ${fmtDate(r.date)}.`);
      refresh();
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };

  return (
    <>
      <AppHead title="E-Ticket Management" sub="Tickets sold at the Bar office counter — daily sales, totals and amount collected."
        actions={<>
          <button className="btn" onClick={exportXlsx}><Download /> Export Excel</button>
          {can('etickets.manage') && <button className="btn" onClick={() => setPricing(true)}><Pencil /> Prices</button>}
          {can('etickets.record') && <button className="btn btn--primary" onClick={() => setAdding(true)}><Plus /> Record sales</button>}
        </>} />

      <Async state={summary}>
        {(s) => {
          const types = s.types;
          const last30 = s.daily.reduce((a, r) => ({ tickets: a.tickets + rowTotal(types, r), amount: a.amount + r.amount }), { tickets: 0, amount: 0 });
          const byType = Object.fromEntries(s.thisMonthByType.map((b) => [b.type, b]));
          return (
            <>
              <div className="grid grid-4" style={{ marginBottom: 20 }}>
                <Stat icon={Ticket} label="Sold today" value={s.today.tickets.toLocaleString('en-IN')} foot={inr(s.today.amount)} />
                <Stat icon={CalendarDays} label="Sold this month" value={s.thisMonth.tickets.toLocaleString('en-IN')} foot={inr(s.thisMonth.amount)} />
                <Stat icon={TrendingUp} label="Last 30 days" value={last30.tickets.toLocaleString('en-IN')} foot={`${inr(last30.amount)} · ${s.daily.length} working days`} />
                <Stat icon={IndianRupee} label="Total sold (all time)" value={s.allTime.tickets.toLocaleString('en-IN')} foot={inr(s.allTime.amount)} />
              </div>

              <div className="tickets-layout">
                <div className="card">
                  <div className="card__head"><h3>Daily sales</h3></div>
                  <div className="table-wrap">
                    <table className="table table--stack">
                      <thead><tr><th>Date</th>{types.map((t) => <th key={t.id} className="right">{t.short}</th>)}<th className="right">Total</th><th className="right">Amount</th></tr></thead>
                      <tbody>
                        {s.daily.slice(0, 14).map((r) => (
                          <tr key={r.date}>
                            <td data-label="Date" style={{ whiteSpace: 'nowrap' }}>{fmtDate(r.date)}</td>
                            {types.map((t) => <td key={t.id} data-label={t.short} className="right mono">{r[t.id] ?? 0}</td>)}
                            <td data-label="Total" className="right mono strong">{rowTotal(types, r)}</td>
                            <td data-label="Amount" className="right mono">{inr(r.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!s.daily.length && <div className="empty"><Ticket /><p>No sales recorded in the last 30 days.</p></div>}
                  </div>
                </div>
                <div className="card">
                  <div className="card__head"><h3>By ticket type · this month</h3></div>
                  <div className="card__pad" style={{ display: 'grid', gap: 14 }}>
                    {types.map((t) => {
                      const b = byType[t.id] ?? { tickets: 0, amount: 0 };
                      return (
                        <div key={t.id}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}><strong>{t.name}{!t.active && <span className="muted"> (not on sale)</span>}</strong><span className="mono">{b.tickets.toLocaleString('en-IN')}</span></div>
                          <div className="muted" style={{ fontSize: 'var(--fs-sm)' }}>{inr(t.price)} each · {inr(b.amount)}</div>
                          <div className="meter" style={{ marginTop: 6 }}><span style={{ width: `${(b.tickets / Math.max(1, s.thisMonth.tickets)) * 100}%` }} /></div>
                        </div>
                      );
                    })}
                    {!types.length && <p className="muted" style={{ margin: 0 }}>No ticket types set up yet.</p>}
                  </div>
                </div>
              </div>

              {adding && (
                <Drawer title="Record ticket sales" subtitle="Enter the day's counter sales. Adds to anything already entered for that day." onClose={() => setAdding(false)}
                  footer={<><button className="btn" onClick={() => setAdding(false)}>Cancel</button><button className="btn btn--primary" form="ticket-form" type="submit" disabled={busy}><Plus /> Save</button></>}>
                  <form id="ticket-form" className="form-grid" onSubmit={(e) => save(e, types.filter((t) => t.active))}>
                    <div className="field span-2"><label htmlFor="t-date">Date</label><input id="t-date" name="date" className="input" type="date" defaultValue={todayIso} max={todayIso} required /></div>
                    {types.filter((t) => t.active).map((t) => (
                      <div key={t.id} className="field span-2"><label htmlFor={`t-${t.id}`}>{t.name} ({inr(t.price)})</label><input id={`t-${t.id}`} name={t.id} className="input mono" type="number" min="0" inputMode="numeric" placeholder="0" /></div>
                    ))}
                  </form>
                </Drawer>
              )}
              {pricing && <PricesDrawer types={types} onClose={() => setPricing(false)} onSaved={() => { setPricing(false); refresh(); }} />}
            </>
          );
        }}
      </Async>

      <RecentEntries canDelete={can('etickets.manage')} version={version} onChange={refresh} />
    </>
  );
}
