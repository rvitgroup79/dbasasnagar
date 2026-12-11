import { useRef, useState } from 'react';
import { CalendarDays, Download, HandCoins, IndianRupee, Pencil, Plus, Save, Ticket, Trash2, TrendingUp, Undo2, X } from 'lucide-react';
import { fmtDate, inr, iso, today } from '../../lib/dates';
import { api, download, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { AppHead, Async, Drawer, Stat, useConfirm, useToast } from '../../components/ui';
import DateInput from '../../components/DateInput';

const rowTotal = (types, r) => types.reduce((s, t) => s + (r[t.id] ?? 0), 0);

const FIELDS = ['name', 'short', 'price'];
const sameText = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
// The boxes of one ticket type. `id`: null until it is saved; `saved`: what the server has. A short name left blank is the ticket name.
const typeRow = (t) => ({ key: t.id, id: t.id, name: t.name, short: t.short === t.name ? '' : t.short, price: String(t.price), active: t.active, saved: t });
const blankRow = (key) => ({ key, id: null, name: '', short: '', price: '', active: true });
const isBlank = (r) => !r.id && !r.name.trim() && !r.short.trim() && !r.price.trim();
const typeOf = (r) => ({ name: r.name.trim(), short: r.short.trim() || r.name.trim(), price: Number(r.price), active: r.active });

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
 * Problems with the ticket types, keyed by the box's id (tt-<row>-name …). New rows left completely blank are skipped.
 * Two types can't have the same name or short name: the one lower in the list is marked.
 */
function checkTypes(rows) {
  const errs = {};
  const filled = rows.filter((r) => !isBlank(r));
  filled.forEach((r, i) => {
    const id = (k) => `tt-${r.key}-${k}`;
    const { name, short } = typeOf(r);
    const earlier = filled.slice(0, i).map(typeOf);
    if (!name) errs[id('name')] = 'Enter the ticket name.';
    else if (name.length > 80) errs[id('name')] = 'Use at most 80 characters.';
    else if (earlier.some((o) => sameText(o.name, name))) errs[id('name')] = 'There is already a ticket type with this name.';
    if (short.length > 30) errs[id('short')] = r.short.trim() ? 'Use at most 30 characters.' : 'The ticket name is long: enter a short name of up to 30 characters for the sales tables.';
    else if (short && earlier.some((o) => sameText(o.short, short))) {
      errs[id('short')] = r.short.trim() ? 'Another ticket type already uses this short name.' : `Another ticket type is shown as “${short}” in the tables: enter a different short name.`;
    }
    const p = priceProblem(r.price, r.id ? 0 : 1);
    if (p) errs[id('price')] = p;
  });
  return errs;
}

/** The President's ticket types: add, rename, change the price, take off sale. `onSaved(closed)`: load the page again. */
function TypesDrawer({ types, onClose, onSaved }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const nextKey = useRef(1);
  const [rows, setRows] = useState(() => (types.length ? types.map(typeRow) : [blankRow('new_0')])); // '_' is never in a type's own code
  const [fieldErrors, setFieldErrors] = useState({});

  // Mark the boxes and put the cursor in the first one, in the order they appear.
  const showFieldErrors = (errs) => {
    setFieldErrors(errs);
    const first = rows.flatMap((r) => FIELDS.map((k) => `tt-${r.key}-${k}`)).find((k) => errs[k]);
    requestAnimationFrame(() => document.getElementById(first)?.focus());
  };
  const invalid = (k) => (fieldErrors[k] ? { 'aria-invalid': true, 'aria-describedby': `${k}-err` } : {});
  const errorFor = (k) => fieldErrors[k] && <span id={`${k}-err`} className="field__error">{fieldErrors[k]}</span>;
  const withoutErrors = (match) => setFieldErrors((errs) => Object.fromEntries(Object.entries(errs).filter(([k]) => !match(k))));

  const setRow = (key, k, v) => { setRows((rs) => rs.map((r) => (r.key === key ? { ...r, [k]: v } : r))); withoutErrors((x) => x === `tt-${key}-${k}`); };
  const addRow = () => {
    const key = `new_${nextKey.current++}`;
    setRows((rs) => [...rs, blankRow(key)]);
    requestAnimationFrame(() => document.getElementById(`tt-${key}-name`)?.focus());
  };
  const removeRow = (key) => { setRows((rs) => rs.filter((r) => r.key !== key)); withoutErrors((k) => k.startsWith(`tt-${key}-`)); };

  const save = async (e) => {
    e.preventDefault();
    const errs = checkTypes(rows);
    if (Object.keys(errs).length) { showFieldErrors(errs); return; }
    const changed = rows.filter((r) => r.id && Object.entries(typeOf(r)).some(([k, v]) => r.saved[k] !== v));
    const added = rows.filter((r) => !r.id && !isBlank(r));
    if (!changed.length && !added.length) { onClose(); return; }
    setBusy(true);
    let done = 0;
    // The changes first: a new type may use a name that one of them gives up.
    for (const r of [...changed, ...added]) {
      try {
        const { name, short, price, active } = typeOf(r);
        const t = r.id ? await api.patch(`/admin/etickets/types/${r.id}`, { name, short, price, active }) : await api.post('/admin/etickets/types', { name, short, price });
        setRows((rs) => rs.map((x) => (x.key === r.key ? { ...typeRow(t), key: r.key } : x))); // saved, should a later one fail
        done += 1;
      } catch (err) {
        // Problems with this type go under its boxes; anything else in a message. Those before it stay saved.
        const details = Array.isArray(err.details) ? err.details.filter((d) => FIELDS.includes(d.field)) : [];
        if (details.length) showFieldErrors(Object.fromEntries(details.reverse().map((d) => [`tt-${r.key}-${d.field}`, d.message])));
        else toast.error(err);
        setBusy(false);
        if (done) onSaved(false);
        return;
      }
    }
    toast(!added.length ? 'Ticket types saved.' : added.length === 1 ? `${typeOf(added[0]).name} added.` : `${added.length} ticket types added.`);
    setBusy(false);
    onSaved(true);
  };

  const req = <span className="req" aria-hidden="true">*</span>;
  return (
    <Drawer title="Ticket types & prices" subtitle="New prices apply to sales recorded from now on. A new name also shows on earlier sales." onClose={onClose}
      footer={<><button className="btn" type="button" onClick={onClose} disabled={busy}>Cancel</button><button className="btn btn--primary" form="type-form" type="submit" disabled={busy}><Save /> {busy ? 'Saving…' : 'Save'}</button></>}>
      <form id="type-form" className="form-grid" onSubmit={save} noValidate>
        {!types.length && <p className="muted span-2" style={{ margin: 0 }}>No ticket types yet. Add each kind of ticket sold at the Bar office counter, with its price, and press Save.</p>}
        {types.length > 0 && <div className="span-2"><button type="button" className="btn btn--sm" onClick={addRow} disabled={busy}><Plus /> Add ticket type</button></div>}
        {rows.map((r) => {
          const id = (k) => `tt-${r.key}-${k}`;
          return (
            <div key={r.key} className="span-2 ticket-new" role="group" aria-labelledby={id('title')}>
              <div className="ticket-new__head">
                <strong id={id('title')}>{r.id ? r.saved.name : 'New ticket type'}</strong>
                {r.id
                  ? <label className="check"><input type="checkbox" checked={r.active} onChange={(e) => setRow(r.key, 'active', e.target.checked)} /> On sale</label>
                  : <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label="Remove this new ticket type" title="Remove" onClick={() => removeRow(r.key)}><X /></button>}
              </div>
              <div className="form-grid">
                <div className="field span-2"><label htmlFor={id('name')}>Ticket name{req}</label>
                  <input id={id('name')} className="input" maxLength={80} value={r.name} onChange={(e) => setRow(r.key, 'name', e.target.value)} placeholder="e.g. Vakalatnama ticket" {...invalid(id('name'))} />{errorFor(id('name'))}</div>
                <div className="field"><label htmlFor={id('short')}>Short name</label>
                  <input id={id('short')} className="input" maxLength={30} value={r.short} onChange={(e) => setRow(r.key, 'short', e.target.value)} placeholder="e.g. Vakalatnama" {...invalid(id('short'))} />{errorFor(id('short'))}
                  {!r.id && <span className="field__hint">Column heading in the sales tables. Leave blank to use the ticket name.</span>}</div>
                <div className="field"><label htmlFor={id('price')}>Price (₹){req}</label>
                  <input id={id('price')} className="input mono" type="number" min={r.id ? 0 : 1} step="1" inputMode="numeric" value={r.price} onChange={(e) => setRow(r.key, 'price', e.target.value)} placeholder="e.g. 25" {...invalid(id('price'))} />{errorFor(id('price'))}</div>
                {r.id && !r.active && <p className="field__hint span-2" style={{ margin: 0 }}>Not on sale: it can’t be sold or given any more, and is left out of the stock once none are left. Its earlier sales are kept.</p>}
              </div>
            </div>
          );
        })}
        {rows.some((r) => !r.id) && <div className="span-2"><button type="button" className="btn btn--sm" onClick={addRow} disabled={busy}><Plus /> Add another</button></div>}
      </form>
    </Drawer>
  );
}

const count = (n) => n.toLocaleString('en-IN');

/** What a Treasurer (from the summary) has of a ticket type: { given, sold, left }. */
const heldBy = (person, t) => person.stock.find((x) => x.type === t.id);

/**
 * One number for each ticket type: tickets sold, added to the stock, given to a Treasurer or taken back.
 *   people    ask which Treasurer first: those to choose from. With only one, it is chosen already. `nobody`: shown when there are none
 *   left      (type, person) → how many there are to sell, give or take back; without it there is no limit
 *   empty     (person) → what to say when there is nothing left
 *   note      also ask for a note
 *   onSave    ({ treasurerId, date, note, items })
 */
function QuantityDrawer({ title, subtitle, icon: Icon = Plus, saveLabel = 'Save', types, people, peopleLabel = 'Treasurer', nobody, left, empty, note, busy, onClose, onSave }) {
  const toast = useToast();
  const [who, setWho] = useState(people?.length === 1 ? people[0].id : '');
  const todayIso = iso(today());
  const person = people?.find((x) => x.id === who);
  const chosen = !people || Boolean(person);
  const most = (t) => (!left ? Infinity : chosen ? left(t, person) : 0);
  const ready = chosen && types.some((t) => most(t) > 0);
  const problem = !types.length ? 'No ticket type is on sale. The President sets them up under Ticket types.'
    : people && !people.length ? nobody
      : chosen && !ready ? empty(person) : '';
  const save = (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const items = types.map((t) => ({ type: t.id, quantity: Number(f.get(t.id) || 0) })).filter((i) => i.quantity > 0);
    if (!items.length) { toast.error('Enter the number for at least one ticket type.'); return; }
    onSave({ ...(person && { treasurerId: person.id }), date: f.get('date'), ...(note && { note: f.get('note') }), items });
  };
  return (
    <Drawer title={title} subtitle={subtitle} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--primary" form="ticket-form" type="submit" disabled={busy || !ready}><Icon /> {busy ? 'Saving…' : saveLabel}</button></>}>
      <form id="ticket-form" className="form-grid" onSubmit={save}>
        {people?.length > 0 && (
          <div className="field span-2"><label htmlFor="t-who">{peopleLabel}</label>
            <select id="t-who" className="select" value={who} onChange={(e) => setWho(e.target.value)} required>
              {people.length > 1 && <option value="">Choose the Treasurer</option>}
              {people.map((x) => <option key={x.id} value={x.id}>{x.name}{x.login ? ` (${x.login})` : ''}{x.current ? '' : ' — not a Treasurer now'}</option>)}
            </select>
          </div>
        )}
        {problem && <div className="note span-2"><Ticket /><span>{problem}</span></div>}
        <div className="field span-2"><label htmlFor="t-date">Date</label><DateInput id="t-date" name="date" defaultValue={todayIso} max={todayIso} required /></div>
        {types.map((t) => (
          <div key={t.id} className="field span-2">
            <label htmlFor={`t-${t.id}`}>{t.name} ({inr(t.price)})</label>
            <input id={`t-${t.id}`} name={t.id} className="input mono" type="number" min="0" max={left ? most(t) : 1_000_000} inputMode="numeric" placeholder="0" disabled={most(t) <= 0} aria-describedby={left && chosen ? `t-${t.id}-left` : undefined} />
            {left && chosen && <span id={`t-${t.id}-left`} className="field__hint">{most(t) > 0 ? `${count(most(t))} left` : 'None left'}</span>}
          </div>
        ))}
        {note && <div className="field span-2"><label htmlFor="t-note">Note (optional)</label><input id="t-note" name="note" className="input" maxLength={120} placeholder="e.g. Serial nos. 1001 to 2000" /></div>}
      </form>
    </Drawer>
  );
}

const Left = ({ n }) => (n > 0 ? count(n) : <span style={{ color: 'var(--bad)' }}>0</span>);
const TicketName = ({ t }) => <><strong>{t.name}</strong><span className="sub">{inr(t.price)} each{!t.active && ' · not on sale'}</span></>;
const SoldBefore = ({ n }) => n > 0 && <p className="muted card__pad" style={{ margin: 0, borderTop: '1px solid var(--line)', fontSize: 'var(--fs-xs)', paddingBlock: 12 }}>{count(n)} tickets sold before the stock was started are not counted in this table.</p>;

/** The whole stock, by ticket type. The President adds tickets and gives them to the Treasurers; sales are taken from those. */
function StockCard({ types, stock, soldBefore, canCreate, onAdd, onGive }) {
  const of = Object.fromEntries(stock.map((x) => [x.type, x]));
  const shown = types.filter((t) => t.active || of[t.id].total > of[t.id].sold); // not on sale: until none are left
  return (
    <div className="card" style={{ marginBottom: 20 }}>
      <div className="card__head">
        <h3>Ticket stock</h3>
        {canCreate
          ? <div className="queue-actions"><button className="btn btn--sm" onClick={onAdd}><Plus /> Add tickets</button><button className="btn btn--sm btn--dark" onClick={onGive}><HandCoins /> Give to Treasurer</button></div>
          : <span className="muted">The President sets the ticket types, adds tickets and gives them to the Treasurers</span>}
      </div>
      <div className="table-wrap">
        <table className="table table--stack">
          <thead><tr><th>Ticket</th><th className="right">Total</th><th className="right">Given</th><th className="right">Sold</th><th className="right">Left with President</th><th className="right">Left with Treasurers</th></tr></thead>
          <tbody>
            {shown.map((t) => (
              <tr key={t.id}>
                <td data-label="Ticket"><TicketName t={t} /></td>
                <td data-label="Total" className="right mono">{count(of[t.id].total)}</td>
                <td data-label="Given to Treasurers" className="right mono">{count(of[t.id].given)}</td>
                <td data-label="Sold" className="right mono">{count(of[t.id].sold)}</td>
                <td data-label="Left with President" className="right mono"><Left n={of[t.id].withPresident} /></td>
                <td data-label="Left with Treasurers" className="right mono strong"><Left n={of[t.id].withTreasurers} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && <div className="empty"><Ticket /><p>{types.length ? 'No ticket type is on sale.' : 'No ticket types yet.'} The President adds them under Ticket types.</p></div>}
      </div>
      <SoldBefore n={soldBefore} />
    </div>
  );
}

/** The tickets of each Treasurer's account: a block for each, with the types they were given. */
function TreasurersCard({ types, treasurers, canCreate, onTakeBack }) {
  return (
    <div className="card" style={{ marginBottom: 20 }}>
      <div className="card__head">
        <h3>Tickets with each Treasurer</h3>
        {canCreate && treasurers.some((x) => x.stock.some((y) => y.left > 0)) && <button className="btn btn--sm" onClick={onTakeBack}><Undo2 /> Take back</button>}
      </div>
      {treasurers.length ? (
        <div className="table-wrap">
          <table className="table table--stack">
            <thead><tr><th>Ticket</th><th className="right">Given</th><th className="right">Sold</th><th className="right">Left</th></tr></thead>
            {treasurers.map((x) => {
              const shown = types.filter((t) => heldBy(x, t).given > 0);
              return (
                <tbody key={x.id}>
                  <tr className="table__group"><th colSpan={4} scope="rowgroup">{x.name}{x.login && <span className="muted"> · {x.login}</span>}{!x.current && <span className="muted"> · not a Treasurer now</span>}</th></tr>
                  {shown.map((t) => {
                    const h = heldBy(x, t);
                    return (
                      <tr key={t.id}>
                        <td data-label="Ticket"><TicketName t={t} /></td>
                        <td data-label="Given" className="right mono">{count(h.given)}</td>
                        <td data-label="Sold" className="right mono">{count(h.sold)}</td>
                        <td data-label="Left" className="right mono strong"><Left n={h.left} /></td>
                      </tr>
                    );
                  })}
                  {!shown.length && <tr><td colSpan={4} className="muted">No tickets given yet.</td></tr>}
                </tbody>
              );
            })}
          </table>
        </div>
      ) : <div className="empty"><Ticket /><p>There is no Treasurer account. The President adds one in Admin Users.</p></div>}
    </div>
  );
}

/** For a Treasurer: the tickets given to their own account. */
function MyTicketsCard({ types, me, soldBefore }) {
  const shown = types.filter((t) => t.active || heldBy(me, t).left > 0);
  return (
    <div className="card" style={{ marginBottom: 20 }}>
      <div className="card__head"><h3>Your tickets</h3><span className="muted">Given to you by the President. Your sales are taken from them.</span></div>
      <div className="table-wrap">
        <table className="table table--stack">
          <thead><tr><th>Ticket</th><th className="right">Given to you</th><th className="right">Sold</th><th className="right">Left with you</th></tr></thead>
          <tbody>
            {shown.map((t) => {
              const h = heldBy(me, t);
              return (
                <tr key={t.id}>
                  <td data-label="Ticket"><TicketName t={t} /></td>
                  <td data-label="Given to you" className="right mono">{count(h.given)}</td>
                  <td data-label="Sold" className="right mono">{count(h.sold)}</td>
                  <td data-label="Left with you" className="right mono strong"><Left n={h.left} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!shown.length && <div className="empty"><Ticket /><p>{types.length ? 'No ticket type is on sale.' : 'No ticket types yet.'} The President adds them under Ticket types.</p></div>}
      </div>
      <SoldBefore n={soldBefore} />
    </div>
  );
}

const STOCK_KIND = {
  ADDED: { tone: 'info', label: 'Added', text: () => 'added' },
  GIVEN: { tone: 'ok', label: 'Given', text: (name) => `given to ${name}` },
  RETURNED: { tone: 'warn', label: 'Taken back', text: (name) => `taken back from ${name}` },
};

/** Every time tickets were added, given or taken back; for a Treasurer, only their own. The President can delete a wrong entry. */
function StockEntries({ canDelete, version, onChange }) {
  const toast = useToast();
  const confirm = useConfirm();
  const q = useApi(`/admin/etickets/stock?v=${version}`);
  const [busy, setBusy] = useState(null);
  const remove = async (s) => {
    if (!(await confirm({ message: `Delete this entry: ${count(s.quantity)} ${s.typeName} ${STOCK_KIND[s.kind].text(s.treasurer)} on ${fmtDate(s.date)}?`, confirmLabel: 'Delete', danger: true }))) return;
    setBusy(s.id);
    try { await api.del(`/admin/etickets/stock/${s.id}`); toast('Entry deleted.'); onChange(); } catch (err) { toast.error(err); } finally { setBusy(null); }
  };
  return (
    <div className="card" style={{ marginTop: 20 }}>
      <div className="card__head"><h3>Stock entries</h3></div>
      <Async state={q}>
        {(rows) => (rows.length ? (
          <div className="table-wrap">
            <table className="table table--stack">
              <thead><tr><th>Date</th><th>Entry</th><th>Treasurer</th><th>Ticket</th><th className="right">Quantity</th><th>Recorded</th>{canDelete && <th />}</tr></thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id}>
                    <td data-label="Date" style={{ whiteSpace: 'nowrap' }}>{fmtDate(s.date)}</td>
                    <td data-label="Entry"><span className={`badge badge--${STOCK_KIND[s.kind].tone}`}>{STOCK_KIND[s.kind].label}</span>{s.note && <span className="sub">{s.note}</span>}</td>
                    <td data-label="Treasurer">{s.treasurer ?? '—'}</td>
                    <td data-label="Ticket">{s.typeName}</td>
                    <td data-label="Quantity" className="right mono">{count(s.quantity)}</td>
                    <td data-label="Recorded">{s.by || '—'}<span className="sub">{s.at}</span></td>
                    {canDelete && <td data-label="" className="right"><button className="btn btn--ghost btn--icon btn--sm" aria-label="Delete stock entry" disabled={busy === s.id} onClick={() => remove(s)}><Trash2 /></button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="empty"><Ticket /><p>No entries yet.</p></div>)}
      </Async>
    </div>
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
              <thead><tr><th>Date</th><th>Ticket</th><th>Treasurer</th><th className="right">Quantity</th><th className="right">Amount</th><th>Recorded</th>{canDelete && <th />}</tr></thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id}>
                    <td data-label="Date" style={{ whiteSpace: 'nowrap' }}>{fmtDate(s.date)}</td>
                    <td data-label="Ticket">{s.typeName}</td>
                    <td data-label="Treasurer">{s.treasurer ?? '—'}</td>
                    <td data-label="Quantity" className="right mono">{s.quantity}</td>
                    <td data-label="Amount" className="right mono">{inr(s.amount)}</td>
                    <td data-label="Recorded">{s.by || '—'}<span className="sub">{s.at}</span></td>
                    {canDelete && <td data-label="" className="right">{s.canDelete && <button className="btn btn--ghost btn--icon btn--sm" aria-label="Delete entry" disabled={busy === s.id} onClick={() => remove(s)}><Trash2 /></button>}</td>}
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
  const [open, setOpen] = useState(null); // the drawer: 'sale' | 'add' | 'give' | 'back'
  const [editing, setEditing] = useState(false); // the ticket types
  const [busy, setBusy] = useState(false);
  const refresh = () => setVersion((v) => v + 1);

  const exportXlsx = async () => { try { await download('/admin/etickets/export', 'dba-etickets.xlsx'); } catch (err) { toast.error(err); } };

  const save = async (path, body, done) => {
    setBusy(true);
    try {
      const r = await api.post(`/admin/etickets/${path}`, body);
      setOpen(null);
      toast(done(r));
    } catch (err) { toast.error(err); } finally {
      setBusy(false);
      refresh(); // also when refused: someone else may have sold or given tickets meanwhile
    }
  };

  return (
    <>
      <AppHead title="E-Ticket Management" sub="Ticket stock, daily sales at the Bar office counter and amount collected."
        actions={<>
          <button className="btn" onClick={exportXlsx}><Download /> Export Excel</button>
          {can('etickets.create') && <button className="btn" onClick={() => setEditing(true)}><Pencil /> Ticket types</button>}
          {can('etickets.record') && <button className="btn btn--primary" onClick={() => setOpen('sale')}><Plus /> Record sales</button>}
        </>} />

      <Async state={summary}>
        {(s) => {
          const types = s.types;
          const days = s.daily.slice(0, 14);
          const sold = types.filter((t) => t.active || days.some((r) => r[t.id])); // the columns
          const last30 = s.daily.reduce((a, r) => ({ tickets: a.tickets + rowTotal(types, r), amount: a.amount + r.amount }), { tickets: 0, amount: 0 });
          const byType = Object.fromEntries(s.thisMonthByType.map((b) => [b.type, b]));
          const onSale = types.filter((t) => t.active);
          const me = s.own ? s.treasurers[0] : null; // signed in as a Treasurer: only their own tickets
          const withPresident = (t) => s.stock.find((x) => x.type === t.id).withPresident;
          const leftWith = (t, person) => heldBy(person, t).left;
          const holders = s.treasurers.filter((x) => x.stock.some((y) => y.left > 0));
          return (
            <>
              <div className="grid grid-4" style={{ marginBottom: 20 }}>
                <Stat icon={Ticket} label="Sold today" value={s.today.tickets.toLocaleString('en-IN')} foot={inr(s.today.amount)} />
                <Stat icon={CalendarDays} label="Sold this month" value={s.thisMonth.tickets.toLocaleString('en-IN')} foot={inr(s.thisMonth.amount)} />
                <Stat icon={TrendingUp} label="Last 30 days" value={last30.tickets.toLocaleString('en-IN')} foot={`${inr(last30.amount)} · ${s.daily.length} working days`} />
                <Stat icon={IndianRupee} label="Total sold (all time)" value={s.allTime.tickets.toLocaleString('en-IN')} foot={inr(s.allTime.amount)} />
              </div>

              {me ? <MyTicketsCard types={types} me={me} soldBefore={s.soldBeforeStock} /> : (
                <>
                  <StockCard types={types} stock={s.stock} soldBefore={s.soldBeforeStock} canCreate={can('etickets.create')} onAdd={() => setOpen('add')} onGive={() => setOpen('give')} />
                  <TreasurersCard types={types} treasurers={s.treasurers} canCreate={can('etickets.create')} onTakeBack={() => setOpen('back')} />
                </>
              )}

              <div className="tickets-layout">
                <div className="card">
                  <div className="card__head"><h3>Daily sales</h3></div>
                  <div className="table-wrap">
                    <table className="table table--stack">
                      <thead><tr><th>Date</th>{sold.map((t) => <th key={t.id} className="right">{t.short}</th>)}<th className="right">Total</th><th className="right">Amount</th></tr></thead>
                      <tbody>
                        {days.map((r) => (
                          <tr key={r.date}>
                            <td data-label="Date" style={{ whiteSpace: 'nowrap' }}>{fmtDate(r.date)}</td>
                            {sold.map((t) => <td key={t.id} data-label={t.short} className="right mono">{r[t.id] ?? 0}</td>)}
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
                    {types.filter((t) => t.active || byType[t.id]).map((t) => {
                      const b = byType[t.id] ?? { tickets: 0, amount: 0 };
                      return (
                        <div key={t.id}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}><strong>{t.name}{!t.active && <span className="muted"> (not on sale)</span>}</strong><span className="mono">{b.tickets.toLocaleString('en-IN')}</span></div>
                          <div className="muted" style={{ fontSize: 'var(--fs-sm)' }}>{inr(t.price)} each · {inr(b.amount)}</div>
                          <div className="meter" style={{ marginTop: 6 }}><span style={{ width: `${(b.tickets / Math.max(1, s.thisMonth.tickets)) * 100}%` }} /></div>
                        </div>
                      );
                    })}
                    {!types.length && <p className="muted" style={{ margin: 0 }}>No ticket types set up yet.{can('etickets.create') ? ' Add them under Ticket types.' : ' The President adds them under Ticket types.'}</p>}
                  </div>
                </div>
              </div>

              {open === 'sale' && (
                <QuantityDrawer title="Record ticket sales" subtitle="Enter the day's counter sales. Adds to anything already entered for that day."
                  types={onSale} people={me ? undefined : s.treasurers} peopleLabel="Sold from the tickets of" nobody="There is no Treasurer account. The President adds one in Admin Users."
                  left={(t, person) => leftWith(t, me ?? person)} empty={(person) => (me ? 'You have no tickets to sell. The President gives them to you.' : `${person.name} has no tickets to sell. The President gives them under Ticket stock.`)}
                  busy={busy} onClose={() => setOpen(null)}
                  onSave={(b) => save('sales', b, (r) => `${count(r.tickets)} tickets (${inr(r.amount)}) recorded for ${fmtDate(r.date)}.`)} />
              )}
              {open === 'add' && (
                <QuantityDrawer title="Add tickets" subtitle="New tickets, added to the total. They stay with you until you give them to a Treasurer." saveLabel="Add tickets"
                  types={onSale} note busy={busy} onClose={() => setOpen(null)}
                  onSave={(b) => save('stock', { ...b, kind: 'ADDED' }, (r) => `${count(r.tickets)} tickets added to the stock.`)} />
              )}
              {open === 'give' && (
                <QuantityDrawer title="Give tickets to a Treasurer" subtitle="They go into the stock of that Treasurer’s account. Sales are taken from it." icon={HandCoins} saveLabel="Give tickets"
                  types={onSale} people={s.treasurers.filter((x) => x.current)} peopleLabel="Give to" nobody="There is no Treasurer account. Add one in Admin Users first."
                  left={withPresident} empty={() => 'You have no tickets left to give. Add tickets first.'} note busy={busy} onClose={() => setOpen(null)}
                  onSave={(b) => save('stock', { ...b, kind: 'GIVEN' }, (r) => `${count(r.tickets)} tickets given to ${r.treasurer}.`)} />
              )}
              {open === 'back' && (
                <QuantityDrawer title="Take tickets back" subtitle="Unsold tickets come back to you. You can then give them to another Treasurer." icon={Undo2} saveLabel="Take back"
                  types={types.filter((t) => holders.some((x) => leftWith(t, x) > 0))} people={holders} peopleLabel="Take back from" nobody="No Treasurer has tickets left."
                  left={leftWith} empty={(person) => `${person.name} has no tickets left.`} note busy={busy} onClose={() => setOpen(null)}
                  onSave={(b) => save('stock', { ...b, kind: 'RETURNED' }, (r) => `${count(r.tickets)} tickets taken back from ${r.treasurer}.`)} />
              )}
              {editing && <TypesDrawer types={types} onClose={() => setEditing(false)} onSaved={(all) => { if (all) setEditing(false); refresh(); }} />}
            </>
          );
        }}
      </Async>

      <RecentEntries canDelete={can('etickets.manage')} version={version} onChange={refresh} />
      <StockEntries canDelete={can('etickets.create')} version={version} onChange={refresh} />
    </>
  );
}
