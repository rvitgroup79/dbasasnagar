// Admin → Donations & Tickets: what visitors sent from the website's Donation & Tickets page.
// The Treasurer verifies or rejects each payment; verified ticket orders are handed over at the Bar office.
// API: /api/admin/online-orders (backend routes/admin/onlineOrders.js).
import { useDeferredValue, useState } from 'react';
import { Check, FileText, HandHeart, PackageCheck, Search, Ticket, X } from 'lucide-react';
import { api, openFile, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { inr } from '../../lib/dates';
import { AppHead, Async, Modal, useConfirm, useToast } from '../../components/ui';

const TABS = [
  ['SUBMITTED', 'Pending'],
  ['VERIFIED', 'Verified'],
  ['HANDED_OVER', 'Handed over'],
  ['REJECTED', 'Rejected'],
  ['', 'All'],
];
const TONE = { SUBMITTED: 'warn', VERIFIED: 'ok', HANDED_OVER: 'info', REJECTED: 'bad' };
const tickets = (o) => o.items.map((l) => `${l.quantity} × ${l.name}`).join(', ');

/** The President (or office) chooses whose tickets are given; a Treasurer gives their own. */
function HandOver({ order, onClose, onDone }) {
  const toast = useToast();
  const people = useApi('/admin/online-orders/treasurers');
  const [treasurerId, setTreasurerId] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post(`/admin/online-orders/${order.id}/hand-over`, { treasurerId });
      toast(`Tickets of ${order.refNo} handed over. The sale is recorded in E-Tickets.`);
      onDone();
    } catch (err) { toast.error(err); setBusy(false); }
  };
  return (
    <Modal title="Hand over tickets" subtitle={`${order.refNo} — ${order.name}`} onClose={onClose}
      footer={<><button className="btn" type="button" onClick={onClose} disabled={busy}>Cancel</button><button className="btn btn--primary" type="submit" form="ho-form" disabled={busy || !treasurerId}>{busy ? 'Saving…' : 'Hand over'}</button></>}>
      <form id="ho-form" onSubmit={submit}>
        <p style={{ marginTop: 0 }}>{tickets(order)} ({inr(order.amount)}). The sale is taken from the tickets of:</p>
        <div className="field">
          <label htmlFor="ho-t">Treasurer</label>
          <select id="ho-t" className="select" value={treasurerId} onChange={(e) => setTreasurerId(e.target.value)} required>
            <option value="" disabled>{people.data ? 'Choose the Treasurer…' : 'Loading…'}</option>
            {people.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
      </form>
    </Modal>
  );
}

export default function OnlineOrders() {
  const toast = useToast();
  const confirm = useConfirm();
  const { can, user } = useAuth();
  const [tab, setTab] = useState('SUBMITTED');
  const [kind, setKind] = useState('');
  const [q, setQ] = useState('');
  const search = useDeferredValue(q.trim());
  const [version, setVersion] = useState(0);
  const [handing, setHanding] = useState(null);
  const [busy, setBusy] = useState(null); // the order being changed
  const list = useApi(`/admin/online-orders?status=${tab}&kind=${kind}&q=${encodeURIComponent(search)}&v=${version}`);
  const refresh = () => setVersion((v) => v + 1);
  const mayVerify = can('donations.verify');

  const decide = async (o, approve) => {
    let reason;
    if (approve) {
      const ok = await confirm({ title: 'Verify payment', message: `Confirm that ${inr(o.amount)} with UTR ${o.reference} has reached the Association's account.${o.kind === 'DONATION' ? ' The donation is added to Income & Expenses.' : ' The buyer can then collect the tickets.'}`, confirmLabel: 'Verify' });
      if (!ok) return;
    } else {
      reason = await confirm({ title: 'Reject payment', message: `${o.refNo} — ${o.name}, ${inr(o.amount)}.`, confirmLabel: 'Reject', danger: true, input: { label: 'Reason (emailed to the payer)', placeholder: 'e.g. No payment with this UTR has reached the account' } });
      if (reason === null) return;
      if (!reason) { toast.error('Give the reason for rejecting.'); return; }
    }
    setBusy(o.id);
    try {
      const r = await api.post(`/admin/online-orders/${o.id}/decide`, { approve, reason });
      toast(`${o.refNo} ${approve ? 'verified' : 'rejected'}.${r.email?.sent ? ` Email sent to ${r.email.to}.` : ''}`);
    } catch (err) { toast.error(err); }
    setBusy(null);
    refresh();
  };

  const handOver = async (o) => {
    if (user.role !== 'TREASURER') { setHanding(o); return; }
    if (!await confirm({ title: 'Hand over tickets', message: `${o.refNo} — ${o.name}: ${tickets(o)}. The sale is taken from your tickets.`, confirmLabel: 'Hand over' })) return;
    setBusy(o.id);
    try {
      await api.post(`/admin/online-orders/${o.id}/hand-over`, {});
      toast(`Tickets of ${o.refNo} handed over. The sale is recorded in E-Tickets.`);
    } catch (err) { toast.error(err); }
    setBusy(null);
    refresh();
  };

  const slip = async (o) => { try { await openFile(`/admin/online-orders/${o.id}/slip`); } catch (err) { toast.error(err); } };

  return (
    <>
      <AppHead title="Donations & Tickets" sub="Donations and ticket orders sent from the website. Verify each payment; hand over the tickets at the Bar office." />
      <div className="card">
        <div className="tabs" style={{ padding: '0 12px' }} role="tablist">
          {TABS.map(([k, label]) => (
            <button key={k || 'all'} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
              {label}{list.data && k && <span className={`count${k === 'SUBMITTED' && list.data.counts[k] ? ' count--due' : ''}`}>{list.data.counts[k] ?? 0}</span>}
            </button>
          ))}
        </div>
        <div className="toolbar online-orders__toolbar">
          <div className="input-icon grow"><Search /><input className="input input--sm" type="search" placeholder="Search reference no. (DON-26-0001 / TKT-26-0001), UTR, name or mobile" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search donations and tickets" /></div>
          <select className="select select--sm online-orders__kind" aria-label="Show" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">Donations and tickets</option>
            <option value="DONATION">Donations only</option>
            <option value="TICKETS">Tickets only</option>
          </select>
        </div>
        <Async state={list}>
          {(d) => (d.items.length === 0 ? <div className="empty"><p>{search ? `No ${tab ? 'match in this tab' : 'match'} for “${search}”.` : 'Nothing here.'}</p>{search && tab && <button className="btn btn--sm" onClick={() => setTab('')}>Search in All</button>}</div> : (
            <div className="table-wrap">
              <table className="table table--stack">
                <thead><tr><th>Ref. no.</th><th>From</th><th>For</th><th className="num">Amount</th><th>Payment</th><th>Status</th><th aria-label="Actions" /></tr></thead>
                <tbody>
                  {d.items.map((o) => (
                    <tr key={o.id}>
                      <td data-label="Ref. no."><span className="mono strong">{o.refNo}</span><div className="muted" style={{ fontSize: 'var(--fs-sm)' }}>{o.createdAt}</div></td>
                      <td data-label="From"><span className="strong">{o.name}</span><div className="muted mono" style={{ fontSize: 'var(--fs-sm)' }}>{o.mobile}</div>{o.email && <div className="muted" style={{ fontSize: 'var(--fs-sm)' }}>{o.email}</div>}</td>
                      <td data-label="For">
                        <span className="online-orders__what">{o.kind === 'DONATION' ? <HandHeart /> : <Ticket />} {o.kindLabel}</span>
                        <div className="muted" style={{ fontSize: 'var(--fs-sm)' }}>{o.kind === 'DONATION' ? o.purpose || '—' : tickets(o)}</div>
                      </td>
                      <td data-label="Amount" className="num strong">{inr(o.amount)}</td>
                      <td data-label="Payment"><span className="mono">{o.reference}</span><div className="muted" style={{ fontSize: 'var(--fs-sm)' }}>{o.method} · <button type="button" className="link-btn online-orders__slip" onClick={() => slip(o)}><FileText /> Payment proof</button></div></td>
                      <td data-label="Status">
                        <span className={`badge badge--${TONE[o.status]}`}>{o.kind === 'TICKETS' && o.status === 'VERIFIED' ? 'To hand over' : o.statusLabel}</span>
                        {o.reason && <div className="muted" style={{ fontSize: 'var(--fs-sm)' }}>{o.reason}</div>}
                        {(o.handedOverBy || o.decidedBy) && <div className="muted" style={{ fontSize: 'var(--fs-sm)' }}>by {o.handedOverBy || o.decidedBy}</div>}
                      </td>
                      <td className="online-orders__actions">
                        {mayVerify && o.status === 'SUBMITTED' && <>
                          <button className="btn btn--sm btn--primary" disabled={busy === o.id} onClick={() => decide(o, true)}><Check /> Verify</button>
                          <button className="btn btn--sm" disabled={busy === o.id} onClick={() => decide(o, false)}><X /> Reject</button>
                        </>}
                        {mayVerify && o.kind === 'TICKETS' && o.status === 'VERIFIED' && <button className="btn btn--sm btn--primary" disabled={busy === o.id} onClick={() => handOver(o)}><PackageCheck /> Hand over</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </Async>
      </div>
      {handing && <HandOver order={handing} onClose={() => setHanding(null)} onDone={() => { setHanding(null); refresh(); }} />}
    </>
  );
}
