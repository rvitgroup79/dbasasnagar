import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Check, CreditCard, Download, FileText, IndianRupee, Mail, Plus, Save, Search, ShieldCheck, Users, X } from 'lucide-react';
import { RecordPayment } from './MemberDetail';
import { RejectModal, confirmedText, openSlip, registrationToast } from './Members';
import { api, download, qs, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { adv } from '../../lib/format';
import { fmtDate, inr } from '../../lib/dates';
import { FEE_GROUPS, planOf } from '../../lib/fees';
import { AppHead, Async, Drawer, Modal, Stat, StatusBadge, useToast } from '../../components/ui';

/** A new member's payment: the membership fee and the security deposit / fund in it. */
const Split = ({ p }) => (p.fund > 0 ? <span className="sub">{inr(p.amount - p.fund)} + {inr(p.fund)} deposit</span> : null);

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/**
 * Payments members submitted — confirm against the bank statement. A new member's membership fee (forRegistration)
 * and the renewal of an expired membership (forRenewal) are verified by the Treasurer; rejecting them needs a
 * reason, which is emailed to the member.
 */
const byTreasurer = (p) => p.forRegistration || p.forRenewal;
function VerifyQueue({ onChange }) {
  const toast = useToast();
  const { can } = useAuth();
  const mayDecide = (p) => can(byTreasurer(p) ? 'members.verifyPayment' : 'subscriptions.record');
  const viewSlip = async (p) => { try { await openSlip(p.paymentId); } catch (err) { toast.error(err); } };
  const q = useApi('/admin/subscriptions/payments?status=SUBMITTED&pageSize=100');
  const [busy, setBusy] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [note, setNote] = useState('');

  const verify = async (p, approve, why) => {
    setBusy(p.paymentId);
    try {
      const r = await api.post(`/admin/subscriptions/payments/${p.paymentId}/verify`, { approve, note: why || undefined });
      const next = p.forRenewal ? ` Membership renewed for ${r.period}.` : '';
      const done = approve ? (p.forRegistration ? confirmedText(p.member?.name, r) : `Payment confirmed — receipt ${r.receiptNo}.${next}`) : byTreasurer(p) ? 'Payment rejected.' : 'Payment marked as not received.';
      registrationToast(toast, done, r.email, { canResend: !p.forRenewal }); // an email only goes out for registrations and renewals
      setRejecting(null); setNote('');
      q.reload(); onChange?.();
    } catch (err) { toast.error(err); } finally { setBusy(null); }
  };

  return (
    <div className="card" style={{ marginBottom: 20 }}>
      <div className="card__head">
        <h3>Payments to verify {q.data?.total > 0 && <span className="badge badge--warn" style={{ marginLeft: 8 }}>{q.data.total}</span>}</h3>
        <span className="muted" style={{ fontSize: 'var(--fs-sm)' }}>Match the UTR with the bank statement, then confirm.</span>
      </div>
      <Async state={q}>
        {(d) => (d.items.length ? (
          <div className="table-wrap">
            <table className="table table--stack table--wide">
              <thead><tr><th>Member</th><th>Period</th><th>UTR / reference</th><th className="right">Amount</th><th className="right">Decision</th></tr></thead>
              <tbody>
                {d.items.map((p) => (
                  <tr key={p.paymentId}>
                    <td data-label=""><span className="strong">{p.member ? <Link to={`/admin/members/${p.member.id}`} className="row-link">{adv(p.member.name)}</Link> : '—'}</span><span className="sub mono">{fmtDate(p.date)} · {p.member?.enrolment}</span></td>
                    <td data-label="Period">{p.period}{p.forRegistration && <span className="sub"><span className="badge badge--plain badge--info">New member</span></span>}{p.forRenewal && <span className="sub"><span className="badge badge--plain badge--sandstone">Renewal</span></span>}</td>
                    <td data-label="UTR"><span className="mono">{p.reference || '—'}</span>{p.method && <span className="sub">{p.method}</span>}{p.hasSlip && <span className="sub"><button type="button" className="row-link file-link" onClick={() => viewSlip(p)}><FileText size={14} /> Payment receipt</button></span>}</td>
                    <td data-label="Amount" className="right mono strong">{inr(p.amount)}<Split p={p} /></td>
                    <td data-label="" className="right" style={{ whiteSpace: 'nowrap' }}>
                      {mayDecide(p) ? <>
                        <button className="btn btn--sm btn--ghost" disabled={busy === p.paymentId} onClick={() => { setRejecting(p); setNote(''); }}><X /> {byTreasurer(p) ? 'Reject' : 'Not received'}</button>{' '}
                        <button className="btn btn--sm btn--dark" disabled={busy === p.paymentId} onClick={() => verify(p, true)}><Check /> Confirm</button>
                      </> : <span className="muted" style={{ fontSize: 'var(--fs-sm)' }}>Waiting for the Treasurer</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="empty"><ShieldCheck /><p>No payments waiting for verification.</p></div>)}
      </Async>
      {rejecting && byTreasurer(rejecting) && (
        <RejectModal kind={rejecting.forRenewal ? 'renewal' : 'payment'} who={adv(rejecting.member?.name ?? '')} subtitle={`${adv(rejecting.member?.name ?? '')} · ${inr(rejecting.amount)}`}
          busy={busy === rejecting.paymentId} onClose={() => setRejecting(null)} onReject={(reason) => verify(rejecting, false, reason)} />
      )}
      {rejecting && !byTreasurer(rejecting) && (
        <Modal title="Payment not received" subtitle={`${adv(rejecting.member?.name ?? '')} · ${inr(rejecting.amount)} · UTR ${rejecting.reference}`} onClose={() => setRejecting(null)}
          footer={<><button className="btn" onClick={() => setRejecting(null)}>Cancel</button><button className="btn btn--primary" disabled={busy === rejecting.paymentId} onClick={() => verify(rejecting, false, note)}><X /> Mark not received</button></>}>
          <div className="field"><label htmlFor="vr-n">Note (optional)</label><input id="vr-n" className="input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. UTR not found in bank statement" /></div>
        </Modal>
      )}
    </div>
  );
}

const isJoining = (p) => p.category === 'NEW_MEMBER';

/** One fee: the amount, the note and, except for new members, whether members can pay it. */
function FeeFields({ plan: p, group: g, canEdit }) {
  if (!p) return <p className="muted span-2">No fee is set up in this category.</p>;
  const per = isJoining(p) ? 'total fee' : p.period === 'month' ? 'monthly' : 'yearly';
  return (
    <>
      <div className="field"><label htmlFor={`amt-${p.id}`}>{g.label} — {per} (₹)</label><input id={`amt-${p.id}`} name={`amt-${p.id}`} className="input mono" type="number" min={p.fund} defaultValue={p.amount} inputMode="numeric" disabled={!canEdit} required /></div>
      <div className="field"><label htmlFor={`note-${p.id}`}>Note shown to members</label><input id={`note-${p.id}`} name={`note-${p.id}`} className="input" defaultValue={p.note ?? ''} disabled={!canEdit} /></div>
      {!isJoining(p) && <label className="check span-2"><input type="checkbox" name={`act-${p.id}`} defaultChecked={p.active} disabled={!canEdit} /> {g.label}: {per} plan available to members</label>}
    </>
  );
}

/** Each fee category's amount, note and availability, one tab per category. The security deposit / fund in the new member fee is not shown here: it stays as it is in the database. */
function PlanSettings({ plans, canEdit, onSaved }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [group, setGroup] = useState(FEE_GROUPS[0].id);
  const shown = FEE_GROUPS.map((g) => planOf(plans, g)).filter(Boolean); // not the old plans that are no longer offered
  const save = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const typed = (p) => ({
      amount: Number(f.get(`amt-${p.id}`)), note: f.get(`note-${p.id}`) || null,
      ...(!isJoining(p) && { active: Boolean(f.get(`act-${p.id}`)) }),
    });
    const changed = shown.filter((p) => Object.entries(typed(p)).some(([k, v]) => v !== (k === 'note' ? p.note || null : p[k])));
    if (!changed.length) { toast('Nothing to save.'); return; }
    setBusy(true);
    try {
      for (const p of changed) {
        await api.patch(`/admin/subscriptions/plans/${p.id}`, typed(p));
      }
      toast('Fee settings saved.');
      onSaved();
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  // A wrong amount on a hidden tab: show that tab, then point at the field.
  const showInvalid = (e) => {
    const panel = e.target.closest('[data-group]');
    if (panel?.hidden) { setGroup(panel.dataset.group); requestAnimationFrame(() => e.target.reportValidity()); }
  };
  return (
    <form className="card" onSubmit={save} onInvalidCapture={showInvalid}>
      <div className="card__head"><h3>Fee settings</h3>{!canEdit && <span className="badge badge--plain badge--ink">View only</span>}</div>
      <div className="tabs tabs--wrap" style={{ padding: '0 12px' }} role="tablist" aria-label="Fee category">
        {FEE_GROUPS.map((g) => (
          <button key={g.id} type="button" role="tab" id={`fee-tab-${g.id}`} aria-controls={`fee-panel-${g.id}`} aria-selected={group === g.id} onClick={() => setGroup(g.id)}>{g.tab}</button>
        ))}
      </div>
      {/* Every tab stays in the form (hidden), so Save sends all the categories. */}
      {FEE_GROUPS.map((g) => (
        <div key={g.id} id={`fee-panel-${g.id}`} role="tabpanel" aria-labelledby={`fee-tab-${g.id}`} data-group={g.id} hidden={group !== g.id}>
          <div className="card__pad form-grid">
            <span className="field__hint span-2">{g.hint}</span>
            <FeeFields plan={planOf(plans, g)} group={g} canEdit={canEdit} />
          </div>
        </div>
      ))}
      <div className="card__pad" style={{ paddingTop: 0 }}>
        <span className="field__hint">New members pay their fixed fee when they join; a change applies to those the President has not approved yet. After their first year they pay the Existing members fee for the months they choose, or the After retirement fee for the financial year (April–March) when that is ticked on the member’s record.</span>
      </div>
      {canEdit && <div className="drawer__foot" style={{ borderRadius: '0 0 var(--r-lg) var(--r-lg)' }}><button className="btn btn--primary" type="submit" disabled={busy}><Save /> Save settings</button></div>}
    </form>
  );
}

/** Pick a member, then record an office payment for them. */
function RecordForMember({ plans, onClose, onSaved }) {
  const [q, setQ] = useState('');
  const dq = useDebounced(q.trim());
  const found = useApi(dq.length >= 2 ? `/admin/members${qs({ status: 'APPROVED', q: dq, pageSize: 8 })}` : null);
  const [member, setMember] = useState(null);
  if (member) return <RecordPayment m={member} plans={plans} onClose={onClose} onSaved={onSaved} />;
  return (
    <Drawer title="Record cash payment" subtitle="Find the member first" onClose={onClose} footer={<button className="btn" onClick={onClose}>Cancel</button>}>
      <div className="input-icon"><Search /><input className="input" autoFocus placeholder="Name, enrolment no. or mobile" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find member" /></div>
      <div style={{ display: 'grid', gap: 8, marginTop: 14 }}>
        {dq.length < 2 ? <p className="muted">Type at least 2 letters.</p> : (
          <Async state={found}>
            {(d) => (d.items.length ? d.items.map((m) => (
              <button key={m.id} type="button" className="card quick-action" style={{ textAlign: 'left' }} onClick={() => setMember(m)}>
                <span><strong>{adv(m.name)}</strong><span>{m.enrolment} · {m.paidUntil ? `paid till ${fmtDate(m.paidUntil)}` : 'never paid'}</span></span>
              </button>
            )) : <p className="muted">No approved member matches.</p>)}
          </Async>
        )}
      </div>
    </Drawer>
  );
}

export default function Subscriptions() {
  const toast = useToast();
  const { can } = useAuth();
  const canView = can('subscriptions.view');
  const summary = useApi(canView ? '/admin/subscriptions/summary' : null);
  const plans = useApi('/payments/plans');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q.trim());
  const filters = { status, q: dq };
  const payments = useApi(`/admin/subscriptions/payments${qs({ ...filters, page })}`);
  const [tab, setTab] = useState('payments');
  const dues = useApi(canView && tab === 'dues' ? `/admin/subscriptions/dues${qs({ q: dq, page })}` : null);
  const [recording, setRecording] = useState(false);
  const [exporting, setExporting] = useState(false);
  useEffect(() => setPage(1), [status, dq, tab]);

  const refresh = () => { summary.reload(); payments.reload(); if (tab === 'dues') dues.reload(); };
  const exportXlsx = async () => {
    setExporting(true);
    try { await download(`/admin/subscriptions/payments/export${qs(filters)}`, 'dba-collections.xlsx'); } catch (err) { toast.error(err); } finally { setExporting(false); }
  };
  const s = summary.data;
  const monthName = new Date().toLocaleString('en-IN', { month: 'short' });

  return (
    <>
      <AppHead title="Subscription Fees" sub="Fee settings, collections, payments to verify and pending dues."
        actions={<>
          {can('notices.post') && s && <Link to="/admin/announcements" className="btn"><Mail /> Remind {s.duesPending} pending</Link>}
          {canView && <button className="btn" onClick={exportXlsx} disabled={exporting}><Download /> Export Excel</button>}
          {can('subscriptions.record') && <button className="btn btn--primary" onClick={() => setRecording(true)}><Plus /> Record cash payment</button>}
        </>} />

      {canView && (
        <Async state={summary}>
          {(d) => (
            <div className="grid grid-4" style={{ marginBottom: 20 }}>
              <Stat icon={IndianRupee} label={`Collected — ${monthName}`} value={inr(d.collectedThisMonth)} foot={`${d.paymentsThisMonth} payments this month`} />
              <Stat icon={Users} label="Paid members" value={d.paidUp.toLocaleString('en-IN')} foot={`of ${d.members} registered`} />
              <Stat icon={ShieldCheck} label="To verify" value={d.awaitingVerification} foot="payments sent by members" />
              <Stat icon={CreditCard} label="Dues pending" value={d.duesPending.toLocaleString('en-IN')} foot="no paid period covering today" />
            </div>
          )}
        </Async>
      )}

      {(can('subscriptions.record') || can('members.verifyPayment')) && <VerifyQueue onChange={refresh} />}

      <div className="split">
        <div className="card">
          <div className="tabs" style={{ padding: '0 12px' }} role="tablist">
            <button role="tab" aria-selected={tab === 'payments'} onClick={() => setTab('payments')}>Payments{payments.data && <span className="count">{payments.data.total}</span>}</button>
            {canView && <button role="tab" aria-selected={tab === 'dues'} onClick={() => setTab('dues')}>Dues pending{s && <span className="count">{s.duesPending}</span>}</button>}
          </div>
          <div className="toolbar" style={{ padding: 16, borderBottom: '1px solid var(--line)' }}>
            <div className="input-icon grow"><Search /><input className="input input--sm" placeholder={tab === 'dues' ? 'Search name or enrolment no.' : 'Search member, receipt or UTR'} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" /></div>
            {tab === 'payments' && (
              <select className="select select--sm" style={{ width: 'auto' }} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
                <option value="">Paid & awaiting</option><option value="PAID">Paid</option><option value="SUBMITTED">Awaiting verification</option><option value="FAILED">Not received</option>
              </select>
            )}
          </div>
          {tab === 'payments' ? (
            <Async state={payments}>
              {(d) => (
                <>
                  <div className="table-wrap">
                    <table className="table table--stack table--wide">
                      <thead><tr><th>Member</th><th>Period</th><th>Method</th><th className="right">Amount</th><th>Status</th></tr></thead>
                      <tbody>
                        {d.items.map((r) => (
                          <tr key={r.paymentId}>
                            <td data-label=""><span className="strong">{r.member ? <Link to={`/admin/members/${r.member.id}`} className="row-link">{adv(r.member.name)}</Link> : '—'}</span><span className="sub mono">{r.date} · {r.member?.enrolment}{r.receiptNo ? ` · ${r.receiptNo}` : ''}</span></td>
                            <td data-label="Period">{r.period}</td>
                            <td data-label="Method">{r.method || '—'}{r.recordedBy && <span className="sub">by {r.recordedBy}</span>}</td>
                            <td data-label="Amount" className="right mono strong">{inr(r.amount)}<Split p={r} /></td>
                            <td data-label="Status"><StatusBadge status={r.statusCode === 'PAID' ? 'Paid' : r.statusCode === 'FAILED' ? 'Failed' : 'Pending'} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!d.items.length && <div className="empty"><CreditCard /><p>No payments match.</p></div>}
                  </div>
                  <Pager d={d} setPage={setPage} label="payments" />
                </>
              )}
            </Async>
          ) : (
            <Async state={dues}>
              {(d) => (
                <>
                  <div className="table-wrap">
                    <table className="table table--stack">
                      <thead><tr><th>Member</th><th>Chamber</th><th>Paid until</th><th /></tr></thead>
                      <tbody>
                        {d.items.map((m) => (
                          <tr key={m.id}>
                            <td data-label=""><Link to={`/admin/members/${m.id}`} className="row-link strong">{adv(m.name)}</Link><span className="sub mono">{m.enrolment}</span></td>
                            <td data-label="Chamber">{m.chamber || '—'}</td>
                            <td data-label="Paid until">{m.paidUntil ? fmtDate(m.paidUntil) : <span className="badge badge--bad">Never paid</span>}</td>
                            <td data-label="" className="right"><Link to={`/admin/members/${m.id}`} className="btn btn--ghost btn--sm">Open</Link></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!d.items.length && <div className="empty"><Users /><p>No members with dues pending.</p></div>}
                  </div>
                  <Pager d={d} setPage={setPage} label="members" />
                </>
              )}
            </Async>
          )}
        </div>

        {canView ? (
          <Async state={summary}>{(d) => <PlanSettings plans={d.plans} canEdit={can('accounts.manage')} onSaved={() => { summary.reload(); plans.reload(); }} />}</Async>
        ) : (
          <Async state={plans}>{(p) => <PlanSettings plans={p.map((x) => ({ ...x, active: true }))} canEdit={false} onSaved={() => {}} />}</Async>
        )}
      </div>

      {recording && <RecordForMember plans={plans.data} onClose={() => setRecording(false)} onSaved={() => { setRecording(false); refresh(); }} />}
    </>
  );
}

function Pager({ d, setPage, label }) {
  return (
    <div className="pagination">
      <span>Showing {d.items.length} of {d.total} {label}</span>
      {d.pages > 1 && (
        <div className="pages">
          {Array.from({ length: d.pages }, (_, i) => i + 1)
            .filter((n) => n === 1 || n === d.pages || Math.abs(n - d.page) <= 2)
            .map((n) => <button key={n} aria-current={d.page === n ? 'page' : undefined} onClick={() => setPage(n)}>{n}</button>)}
        </div>
      )}
    </div>
  );
}
