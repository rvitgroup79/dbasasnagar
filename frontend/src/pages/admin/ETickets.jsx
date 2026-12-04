import { useRef, useState } from 'react';
import { CalendarDays, Download, IndianRupee, Pencil, Plus, Save, Ticket, Trash2, TrendingUp, X } from 'lucide-react';
import { fmtDate, inr, iso, today } from '../../lib/dates';
import { api, download, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { AppHead, Async, Drawer, Stat, useConfirm, useToast } from '../../components/ui';
import DateInput from '../../components/DateInput';

const rowTotal = (types, r) => types.reduce((s, t) => s + (r[t.id] ?? 0), 0);

const NEW_FIELDS = ['name', 'short', 'price'];
const sameText = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const blankRow = (key) => ({ key, name: '', short: '', price: '' });
const isBlank = (r) => !r.name.trim() && !r.short.trim() && !r.price.trim();

/** A price box's problem ('' = fine). New types cost at least ₹1; an existing price may be 0, as before. */
function priceProblem(text, min) {
  const v = text.trim();
  if (!v) return 'Enter the price in rupees, e.g. 25.';
  if (!/^\d+$/.test(v)) return 'Enter the price in whole rupees, e.g. 25.';
  if (Number(v) < min) return 'Enter a price of at least ₹1.';
  if (Number(v) > (min ? 100_000 : 100_000_000)) return min ? 'Use at most ₹1,00,000.' : 'Enter a smaller price.';
  return '';
}

/**
 * Problems with the new ticket types, keyed by the box's id (nt-<row>-name …). Rows left
 * completely blank are skipped. The server checks the same (and against types added meanwhile).
 */
function checkNewTypes(rows, types) {
  const errs = {};
  const filled = rows.filter((r) => !isBlank(r));
  filled.forEach((r, i) => {
    const id = (k) => `nt-${r.key}-${k}`;
    const name = r.name.trim();
    const short = r.short.trim() || name; // blank = the ticket name
    const earlier = filled.slice(0, i);
    if (!name) errs[id('name')] = 'Enter the ticket name.';
    else if (name.length > 80) errs[id('name')] = 'Use at most 80 characters.';
    else if (types.some((t) => sameText(t.name, name)) || earlier.some((o) => sameText(o.name, name))) errs[id('name')] = 'There is already a ticket type with this name.';
    if (short.length > 30) errs[id('short')] = r.short.trim() ? 'Use at most 30 characters.' : 'The ticket name is long: enter a short name of up to 30 characters for the sales tables.';
    else if (short && (types.some((t) => sameText(t.short, short)) || earlier.some((o) => sameText(o.short.trim() || o.name.trim(), short)))) {
      errs[id('short')] = r.short.trim() ? 'Another ticket type already uses this short name.' : `Another ticket type is shown as “${short}” in the tables: enter a different short name.`;
    }
    const p = priceProblem(r.price, 1);
    if (p) errs[id('price')] = p;
  });
  return errs;
}

function PricesDrawer({ types, onClose, onSaved, onAdded }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const nextKey = useRef(1);
  const [rows, setRows] = useState(() => (types.length ? [] : [blankRow(0)])); // new ticket types; one ready when there are none
  const [fieldErrors, setFieldErrors] = useState({});

  const clearError = (k) => fieldErrors[k] && setFieldErrors((errs) => { const n = { ...errs }; delete n[k]; return n; });
  // Mark the boxes and put the cursor in the first one, in the order they appear.
  const showFieldErrors = (errs) => {
    setFieldErrors(errs);
    const order = [...types.map((t) => `p-${t.id}`), ...rows.flatMap((r) => NEW_FIELDS.map((k) => `nt-${r.key}-${k}`))];
    const first = order.find((k) => errs[k]);
    requestAnimationFrame(() => document.getElementById(first)?.focus());
  };
  const invalid = (k) => (fieldErrors[k] ? { 'aria-invalid': true, 'aria-describedby': `${k}-err` } : {});
  const errorFor = (k) => fieldErrors[k] && <span id={`${k}-err`} className="field__error">{fieldErrors[k]}</span>;

  const setRow = (key, k, v) => { setRows((rs) => rs.map((r) => (r.key === key ? { ...r, [k]: v } : r))); clearError(`nt-${key}-${k}`); };
  const addRow = () => {
    const key = nextKey.current++;
    setRows((rs) => [...rs, blankRow(key)]);
    requestAnimationFrame(() => document.getElementById(`nt-${key}-name`)?.focus());
  };
  const removeRow = (key) => {
    setRows((rs) => rs.filter((r) => r.key !== key));
    setFieldErrors((errs) => Object.fromEntries(Object.entries(errs).filter(([k]) => !k.startsWith(`nt-${key}-`))));
  };

  const save = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const errs = {};
    for (const t of types) { const p = priceProblem(f.get(`p-${t.id}`) ?? '', 0); if (p) errs[`p-${t.id}`] = p; }
    Object.assign(errs, checkNewTypes(rows, types));
    if (Object.keys(errs).length) { showFieldErrors(errs); return; }
    const newRows = rows.filter((r) => !isBlank(r));
    const changed = types.filter((t) => Number(f.get(`p-${t.id}`)) !== t.price || Boolean(f.get(`a-${t.id}`)) !== t.active);
    if (!changed.length && !newRows.length) { onClose(); return; }
    setBusy(true);
    const added = [];
    try {
      for (const r of newRows) {
        try {
          added.push(await api.post('/admin/etickets/types', { name: r.name.trim(), short: r.short.trim(), price: Number(r.price) }));
          setRows((rs) => rs.filter((x) => x.key !== r.key)); // added: it moves up into the list once the page reloads them
        } catch (err) {
          // Problems with this type go under its boxes; anything else in a message. Types added before it stay added.
          const details = Array.isArray(err.details) ? err.details.filter((d) => NEW_FIELDS.includes(d.field)) : [];
          if (details.length) showFieldErrors(Object.fromEntries(details.reverse().map((d) => [`nt-${r.key}-${d.field}`, d.message])));
          else toast.error(err);
          if (added.length) { toast(`${added.map((t) => t.name).join(', ')} added.`); onAdded(); }
          return;
        }
      }
      for (const t of changed) await api.patch(`/admin/etickets/types/${t.id}`, { price: Number(f.get(`p-${t.id}`)), active: Boolean(f.get(`a-${t.id}`)) });
      const done = [added.length === 1 ? `${added[0].name} added` : added.length ? `${added.length} ticket types added` : '', changed.length ? 'ticket prices saved' : ''].filter(Boolean).join(' and ');
      toast(`${done.charAt(0).toUpperCase()}${done.slice(1)}.`);
      onSaved();
    } catch (err) {
      toast.error(err);
      if (added.length) onAdded();
    } finally { setBusy(false); }
  };

  const req = <span className="req" aria-hidden="true">*</span>;
  return (
    <Drawer title="Ticket types & prices" subtitle="New prices apply to sales recorded from now on." onClose={onClose}
      footer={<><button className="btn" type="button" onClick={onClose} disabled={busy}>Cancel</button><button className="btn btn--primary" form="price-form" type="submit" disabled={busy}><Save /> {busy ? 'Saving…' : 'Save'}</button></>}>
      <form id="price-form" className="form-grid" onSubmit={save} noValidate>
        {types.map((t) => (
          <div key={t.id} className="span-2 form-grid" style={{ gap: 8 }}>
            <div className="field span-2"><label htmlFor={`p-${t.id}`}>{t.name} (₹)</label><input id={`p-${t.id}`} name={`p-${t.id}`} className="input mono" type="number" min="0" inputMode="numeric" defaultValue={t.price} required onChange={() => clearError(`p-${t.id}`)} {...invalid(`p-${t.id}`)} />{errorFor(`p-${t.id}`)}</div>
            <label className="check span-2"><input type="checkbox" name={`a-${t.id}`} defaultChecked={t.active} /> On sale</label>
          </div>
        ))}
        {!types.length && <p className="muted span-2" style={{ margin: 0 }}>No ticket types yet. Add each kind of ticket sold at the Bar office counter, with its price, and press Save.</p>}

        {rows.map((r, i) => (
          <div key={r.key} className="span-2 ticket-new" role="group" aria-labelledby={`nt-${r.key}-title`}>
            <div className="ticket-new__head">
              <strong id={`nt-${r.key}-title`}>New ticket type{rows.length > 1 ? ` ${i + 1}` : ''}</strong>
              <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label="Remove this new ticket type" title="Remove" onClick={() => removeRow(r.key)}><X /></button>
            </div>
            <div className="form-grid">
              <div className="field span-2"><label htmlFor={`nt-${r.key}-name`}>Ticket name{req}</label>
                <input id={`nt-${r.key}-name`} className="input" maxLength={80} value={r.name} onChange={(e) => setRow(r.key, 'name', e.target.value)} placeholder="e.g. Vakalatnama ticket" {...invalid(`nt-${r.key}-name`)} />{errorFor(`nt-${r.key}-name`)}</div>
              <div className="field"><label htmlFor={`nt-${r.key}-short`}>Short name</label>
                <input id={`nt-${r.key}-short`} className="input" maxLength={30} value={r.short} onChange={(e) => setRow(r.key, 'short', e.target.value)} placeholder="e.g. Vakalatnama" {...invalid(`nt-${r.key}-short`)} />{errorFor(`nt-${r.key}-short`)}
                <span className="field__hint">Column heading in the sales tables. Leave blank to use the ticket name.</span></div>
              <div className="field"><label htmlFor={`nt-${r.key}-price`}>Price (₹){req}</label>
                <input id={`nt-${r.key}-price`} className="input mono" type="number" min="1" step="1" inputMode="numeric" value={r.price} onChange={(e) => setRow(r.key, 'price', e.target.value)} placeholder="e.g. 25" {...invalid(`nt-${r.key}-price`)} />{errorFor(`nt-${r.key}-price`)}</div>
            </div>
          </div>
        ))}
        <div className="span-2"><button type="button" className="btn btn--sm" onClick={addRow} disabled={busy}><Plus /> Add ticket type</button></div>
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
          const onSale = types.some((t) => t.active);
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
                    {!types.length && <p className="muted" style={{ margin: 0 }}>No ticket types set up yet.{can('etickets.manage') ? ' Add them with the Prices button.' : ' The Treasurer adds them with the Prices button.'}</p>}
                  </div>
                </div>
              </div>

              {adding && (
                <Drawer title="Record ticket sales" subtitle="Enter the day's counter sales. Adds to anything already entered for that day." onClose={() => setAdding(false)}
                  footer={<><button className="btn" onClick={() => setAdding(false)}>Cancel</button><button className="btn btn--primary" form="ticket-form" type="submit" disabled={busy || !onSale}><Plus /> Save</button></>}>
                  <form id="ticket-form" className="form-grid" onSubmit={(e) => save(e, types.filter((t) => t.active))}>
                    <div className="field span-2"><label htmlFor="t-date">Date</label><DateInput id="t-date" name="date" defaultValue={todayIso} max={todayIso} required /></div>
                    {!onSale && (
                      <p className="muted span-2" style={{ margin: 0 }}>
                        {types.length ? 'No ticket type is on sale.' : 'No ticket types are set up yet.'}{' '}
                        {can('etickets.manage') ? `${types.length ? 'Switch one on' : 'Add them'} with the Prices button first.` : 'The Treasurer sets them up with the Prices button.'}
                      </p>
                    )}
                    {types.filter((t) => t.active).map((t) => (
                      <div key={t.id} className="field span-2"><label htmlFor={`t-${t.id}`}>{t.name} ({inr(t.price)})</label><input id={`t-${t.id}`} name={t.id} className="input mono" type="number" min="0" inputMode="numeric" placeholder="0" /></div>
                    ))}
                  </form>
                </Drawer>
              )}
              {pricing && <PricesDrawer types={types} onClose={() => setPricing(false)} onSaved={() => { setPricing(false); refresh(); }} onAdded={refresh} />}
            </>
          );
        }}
      </Async>

      <RecentEntries canDelete={can('etickets.manage')} version={version} onChange={refresh} />
    </>
  );
}
