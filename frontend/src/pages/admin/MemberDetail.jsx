import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, Ban, Check, FileText, IndianRupee, KeyRound, MessageCircle, Pencil, Printer, RotateCcw, Save } from 'lucide-react';
import { TempPasswordModal, TypeBadge } from './Members';
import { fmtDate, inr, iso, today } from '../../lib/dates';
import { api, openFile, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { adv } from '../../lib/format';
import { BLOOD_GROUPS, PRACTICE_AREAS } from '../../config/constants';
import { Drawer, ErrorState, Loading, StatusBadge, useConfirm, useToast } from '../../components/ui';
import { NoPhoto } from '../../components/PersonCard';

const MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];
const STATUS_BADGE = { APPROVED: 'Approved', PENDING: 'Awaiting approval', RECOMMENDED: 'Awaiting approval' };

/** The 12 months (YYYY-MM) of the financial year containing `d`. */
function fyMonths(d) {
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return { label: `${y}–${String(y + 1).slice(2)}`, start: `${y}-04-01`, end: `${y + 1}-03-31`, months: MONTHS.map((_, i) => { const x = new Date(y, 3 + i, 1); return iso(x).slice(0, 7); }) };
}

function SubscriptionCard({ m, plans, onRecord, canRecord }) {
  const now = iso(today());
  const fy = fyMonths(today());
  const paid = m.payments.filter((p) => p.statusCode === 'PAID');
  const covered = (ym) => paid.some((p) => p.periodStart && p.periodStart.slice(0, 7) <= ym && p.periodEnd.slice(0, 7) >= ym);
  const thisYear = paid.filter((p) => p.date >= fy.start && p.date <= fy.end).reduce((s, p) => s + p.amount, 0);
  const monthly = plans?.find((p) => p.period === 'month');
  const dueMonths = fy.months.filter((ym) => ym <= now.slice(0, 7) && !covered(ym)).length;
  const submitted = m.payments.filter((p) => p.statusCode === 'SUBMITTED');
  return (
    <div className="card">
      <div className="card__head"><h3>Subscription — FY {fy.label}</h3>{canRecord && m.status === 'APPROVED' && <button className="btn btn--sm" onClick={onRecord}><IndianRupee /> Record cash payment</button>}</div>
      <div className="card__pad">
        <div className="months">
          {fy.months.map((ym, i) => {
            const ok = covered(ym);
            const due = !ok && ym <= now.slice(0, 7);
            return (
              <div key={ym} className={`month ${ok ? 'is-paid' : due ? 'is-due' : ''}`}>
                <span>{MONTHS[i]}</span>
                <b>{ok ? <Check size={14} /> : due ? 'Due' : '—'}</b>
              </div>
            );
          })}
        </div>
        <div className="totals" style={{ marginTop: 18, marginBottom: 0 }}>
          <div><span>Paid this year</span><b>{inr(thisYear)}</b></div>
          <div><span>Outstanding</span><b className={dueMonths ? 'amount-out' : ''}>{monthly ? inr(dueMonths * monthly.amount) : `${dueMonths} months`}</b></div>
          <div><span>Paid until</span><b style={{ fontSize: '1.2rem' }}>{m.paidUntil ? fmtDate(m.paidUntil) : 'Never paid'}</b></div>
        </div>
        {submitted.length > 0 && (
          <p className="sample-note" style={{ marginBottom: 0 }}>
            {submitted.length} UPI payment{submitted.length > 1 ? 's' : ''} awaiting verification ({submitted.map((p) => `${inr(p.amount)} · UTR ${p.reference}`).join(', ')}). <Link to="/admin/subscriptions">Verify in Subscription Fees</Link>
          </p>
        )}
      </div>
      {m.payments.length > 0 && (
        <div className="table-wrap">
          <table className="table table--stack">
            <thead><tr><th>Date</th><th>Period</th><th>Method</th><th className="right">Amount</th><th>Status</th></tr></thead>
            <tbody>
              {m.payments.map((p) => (
                <tr key={p.paymentId}>
                  <td data-label="Date" className="mono">{fmtDate(p.date)}<span className="sub">{p.receiptNo || p.reference}</span></td>
                  <td data-label="Period">{p.period}</td>
                  <td data-label="Method">{p.method}{p.recordedBy && <span className="sub">by {p.recordedBy}</span>}</td>
                  <td data-label="Amount" className="right mono strong">{inr(p.amount)}</td>
                  <td data-label="Status"><StatusBadge status={p.statusCode === 'PAID' ? 'Paid' : 'Pending'} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function EditDrawer({ m, onClose, onSaved }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    setBusy(true);
    try {
      const updated = await api.patch(`/admin/members/${m.id}`, {
        ...f,
        enrolmentYear: f.enrolmentYear || undefined,
        memberSince: f.memberSince || null,
        lifeMember: Boolean(f.lifeMember),
        showInDirectory: Boolean(f.showInDirectory),
      });
      toast('Member updated.');
      onSaved(updated);
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  return (
    <Drawer title="Edit member" subtitle={adv(m.name)} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--primary" form="edit-member" type="submit" disabled={busy}><Save /> Save</button></>}>
      <form id="edit-member" className="form-grid" onSubmit={save}>
        <div className="field span-2"><label htmlFor="em-n">Full name</label><input id="em-n" name="name" className="input" defaultValue={m.name} required /></div>
        <div className="field"><label htmlFor="em-e">Enrolment no.</label><input id="em-e" name="enrolmentNo" className="input mono" defaultValue={m.enrolment ?? ''} required /></div>
        <div className="field"><label htmlFor="em-y">Enrolment year</label><input id="em-y" name="enrolmentYear" className="input mono" type="number" min="1950" max="2100" defaultValue={m.enrolledYear ?? ''} /></div>
        <div className="field"><label htmlFor="em-s">Member since</label><input id="em-s" name="memberSince" className="input" type="date" defaultValue={m.memberSinceDate ?? ''} /></div>
        <div className="field"><label htmlFor="em-m">Mobile</label><input id="em-m" name="mobile" className="input" type="tel" defaultValue={m.phone ?? ''} required /></div>
        <div className="field span-2"><label htmlFor="em-em">Email</label><input id="em-em" name="email" className="input" type="email" defaultValue={m.email ?? ''} /></div>
        <div className="field"><label htmlFor="em-c">Chamber</label><input id="em-c" name="chamber" className="input" defaultValue={m.chamberNo ?? ''} /></div>
        <div className="field"><label htmlFor="em-a">Practice area</label><select id="em-a" name="practiceArea" className="select" defaultValue={m.area ?? ''}><option value="">—</option>{PRACTICE_AREAS.map((a) => <option key={a}>{a}</option>)}{m.area && !PRACTICE_AREAS.includes(m.area) && <option>{m.area}</option>}</select></div>
        <div className="field span-2"><label htmlFor="em-f">Practice focus</label><input id="em-f" name="focus" className="input" defaultValue={m.focus ?? ''} /></div>
        <div className="field"><label htmlFor="em-b">Blood group</label><select id="em-b" name="bloodGroup" className="select" defaultValue={m.bloodGroup ?? ''}><option value="">—</option>{BLOOD_GROUPS.map((b) => <option key={b}>{b}</option>)}{m.bloodGroup && !BLOOD_GROUPS.includes(m.bloodGroup) && <option>{m.bloodGroup}</option>}</select></div>
        <div className="field"><label htmlFor="em-r">Residence</label><input id="em-r" name="residence" className="input" defaultValue={m.residence ?? ''} /></div>
        <div className="field span-2"><label htmlFor="em-ad">Office address</label><input id="em-ad" name="address" className="input" defaultValue={m.address ?? ''} /></div>
        <label className="check span-2"><input type="checkbox" name="lifeMember" defaultChecked={m.lifeMember} /> Life member (no monthly subscription)</label>
        <label className="check span-2"><input type="checkbox" name="showInDirectory" defaultChecked={m.showInDirectory} /> Show in the e-Directory</label>
      </form>
    </Drawer>
  );
}

export function RecordPayment({ m, plans, onClose, onSaved }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    setBusy(true);
    try {
      const p = await api.post('/admin/subscriptions/record', { ...f, userId: m.id });
      toast(`Payment recorded — receipt ${p.receiptNo}, ${p.period}.`);
      onSaved();
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  return (
    <Drawer title="Record cash payment" subtitle="For payments received at the Bar office counter" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--primary" form="cash-form" type="submit" disabled={busy || !plans?.length}><Save /> Save payment</button></>}>
      <form id="cash-form" className="form-grid" onSubmit={save}>
        <div className="field span-2"><label htmlFor="cp-p">Plan</label>
          <select id="cp-p" name="planId" className="select" required>{(plans ?? []).map((p) => <option key={p.id} value={p.id}>{p.name} · {inr(p.amount)} / {p.period}</option>)}</select>
          <span className="field__hint">Covers the next unpaid {m.paidUntil ? `period after ${fmtDate(m.paidUntil)}` : 'period from this month'}.</span>
        </div>
        <div className="field"><label htmlFor="cp-m">Mode</label><select id="cp-m" name="method" className="select"><option value="CASH">Cash</option><option value="CHEQUE">Cheque</option><option value="BANK_TRANSFER">Bank transfer</option><option value="UPI">UPI (at counter)</option></select></div>
        <div className="field"><label htmlFor="cp-d">Date received</label><input id="cp-d" name="date" className="input" type="date" defaultValue={iso(today())} max={iso(today())} /></div>
        <div className="field span-2"><label htmlFor="cp-r">Cheque / reference no.</label><input id="cp-r" name="reference" className="input mono" /></div>
        <div className="field span-2"><label htmlFor="cp-n">Note</label><input id="cp-n" name="note" className="input" /></div>
      </form>
    </Drawer>
  );
}

export default function MemberDetail() {
  const { id } = useParams();
  const toast = useToast();
  const confirm = useConfirm();
  const { can } = useAuth();
  const q = useApi(`/admin/members/${id}`);
  const plans = useApi('/payments/plans');
  const [editing, setEditing] = useState(false);
  const [cash, setCash] = useState(false);
  const [temp, setTemp] = useState(null);
  const [busy, setBusy] = useState(false);

  if (q.error && !q.data) {
    if (q.error.status === 404) return <div className="card empty"><p>Member not found.</p><Link to="/admin/members" className="btn">Back to members</Link></div>;
    return <ErrorState error={q.error} onRetry={q.reload} />;
  }
  if (!q.data) return <Loading />;
  const m = q.data;

  const resetPassword = async () => {
    if (!(await confirm({ message: `Set a new temporary password for ${adv(m.name)}? Their current password will stop working.`, confirmLabel: 'Set new password', danger: true }))) return;
    setBusy(true);
    try {
      const res = await api.post(`/admin/members/${m.id}/reset-password`);
      setTemp(res.temporaryPassword);
      q.reload();
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  const setStatus = async (status) => {
    const reason = status === 'SUSPENDED'
      ? await confirm({
        title: `Suspend ${adv(m.name)}?`,
        message: 'They are signed out at once and cannot sign in until the membership is reactivated.',
        input: { label: 'Reason for suspending (optional)', placeholder: 'e.g. Dues unpaid', maxLength: 300 },
        confirmLabel: 'Suspend',
        danger: true,
      })
      : '';
    if (reason === null) return;
    setBusy(true);
    try {
      await api.post(`/admin/members/${m.id}/status`, { status, reason: reason || undefined });
      toast(status === 'SUSPENDED' ? 'Membership suspended. The member can no longer sign in.' : 'Membership reactivated.');
      q.reload();
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  const viewDoc = async () => { try { await openFile(`/admin/members/${m.id}/document`); } catch (err) { toast.error(err); } };
  const waNumber = (m.mobile || '').replace(/\D/g, '');

  return (
    <>
      <Link to="/admin/members" className="link-arrow" style={{ color: 'var(--muted)', marginBottom: 18 }}><ArrowLeft /> All members</Link>
      <div className="member-hero card">
        <NoPhoto name={m.name} className="member-hero__photo" />
        <div className="member-hero__info">
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="mono muted">{m.enrolment}</span>
            {STATUS_BADGE[m.status] ? <StatusBadge status={STATUS_BADGE[m.status]} /> : <span className="badge badge--bad">{m.statusLabel}</span>}
            {m.status === 'APPROVED' && <StatusBadge status={m.duesPending ? 'Dues pending' : 'Paid'} />}
            {m.lifeMember && <span className="badge badge--gold">Life member</span>}
          </div>
          <h1>{adv(m.name)}</h1>
          <p className="muted" style={{ margin: 0 }}>{[m.area, m.chamber, m.memberSince && `Member since ${m.memberSince}`].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="toolbar member-hero__actions">
          <button className="btn" onClick={() => toast.error('ID card printing is not available yet.')}><Printer /> ID card</button>
          {can('members.edit') && <button className="btn" onClick={resetPassword} disabled={busy}><KeyRound /> Reset password</button>}
          {waNumber && <a className="btn btn--whatsapp" href={`https://wa.me/${waNumber}`} target="_blank" rel="noreferrer"><MessageCircle /> Message</a>}
          {can('members.edit') && <button className="btn btn--primary" onClick={() => setEditing(true)}><Pencil /> Edit</button>}
        </div>
      </div>

      <div className="split" style={{ marginTop: 20 }}>
        <div className="grid">
          <SubscriptionCard m={m} plans={plans.data} canRecord={can('subscriptions.record')} onRecord={() => setCash(true)} />
          <div className="card">
            <div className="card__head"><h3>Activity</h3></div>
            <div className="card__pad">
              <ol className="timeline">
                {m.activity.map((a, i) => (
                  <li key={`${a.at}${i}`} className={i === 0 ? 'is-latest' : undefined}><time>{fmtDate(a.at.slice(0, 10))} · {a.at.slice(11)}</time><strong>{a.action}</strong><p>{a.detail}{a.user && a.user !== m.name ? ` — by ${a.user}` : ''}</p></li>
                ))}
                {m.approvedAt && <li><time>{fmtDate(m.approvedAt.slice(0, 10))}</time><strong>Membership approved</strong><p>{m.recommendedBy ? `Recommended by ${m.recommendedBy}. ` : ''}{m.approvedBy ? `Final approval by ${m.approvedBy}.` : ''}</p></li>}
                {m.memberSinceDate && <li><time>{fmtDate(m.memberSinceDate)}</time><strong>Joined the Association</strong></li>}
                {!m.activity.length && !m.approvedAt && !m.memberSinceDate && <li><strong>No activity recorded yet.</strong></li>}
              </ol>
            </div>
          </div>
        </div>
        <div className="card">
          <div className="card__head"><h3>Details</h3></div>
          <div className="card__pad">
            <dl className="kv" style={{ gridTemplateColumns: '120px 1fr' }}>
              <dt>Mobile</dt><dd className="mono">{m.phone || '—'}</dd>
              <dt>Email</dt><dd>{m.email || '—'}</dd>
              <dt>Chamber</dt><dd>{m.chamber || '—'}</dd>
              {m.address && <><dt>Office</dt><dd>{m.address}</dd></>}
              <dt>Residence</dt><dd>{m.residence || '—'}</dd>
              <dt>Blood group</dt><dd>{m.bloodGroup || '—'}</dd>
              <dt>Membership</dt><dd><TypeBadge type={m.membership?.type} /> <span className="muted">{m.memberSinceDate ? `since ${fmtDate(m.memberSinceDate)}` : 'member-since date not set'}{m.membership?.type === 'Provisional' && m.membership.regularFrom ? ` · Regular from ${fmtDate(m.membership.regularFrom)}` : ''}</span></dd>
              <dt>Enrolled</dt><dd>{m.enrolledYear ? `${m.enrolledYear} · ${m.experience} yrs` : '—'}</dd>
              <dt>e-Diary</dt><dd>{m.caseCount} case{m.caseCount === 1 ? '' : 's'}</dd>
              <dt>Directory</dt><dd>{m.showInDirectory ? <span className="badge badge--ok">Listed</span> : <span className="badge badge--ink">Hidden</span>}</dd>
              <dt>Last sign-in</dt><dd>{m.lastLogin || 'Never'}</dd>
              <dt>Document</dt><dd>{m.hasDocument ? <a href="#doc" onClick={(e) => { e.preventDefault(); viewDoc(); }}><FileText size={14} /> Enrolment certificate</a> : <span className="muted">Not uploaded</span>}</dd>
              {m.rejectionReason && <><dt>Rejected</dt><dd>{m.rejectionReason}</dd></>}
            </dl>
            {can('members.approve') && (m.status === 'APPROVED' || m.status === 'SUSPENDED') && (
              <>
                <hr className="divider" />
                {m.status === 'APPROVED'
                  ? <button className="btn btn--ghost btn--block" style={{ color: 'var(--bad)' }} disabled={busy} onClick={() => setStatus('SUSPENDED')}><Ban /> Suspend membership</button>
                  : <button className="btn btn--ghost btn--block" disabled={busy} onClick={() => setStatus('APPROVED')}><RotateCcw /> Reactivate membership</button>}
              </>
            )}
            {(m.status === 'PENDING' || m.status === 'RECOMMENDED') && (
              <><hr className="divider" /><p className="muted" style={{ margin: 0 }}>{m.statusLabel}. Approve or reject it from the <Link to="/admin/members">approval queue</Link>.</p></>
            )}
          </div>
        </div>
      </div>

      {editing && <EditDrawer m={m} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); q.reload(); }} />}
      {cash && <RecordPayment m={m} plans={plans.data} onClose={() => setCash(false)} onSaved={() => { setCash(false); q.reload(); }} />}
      {temp && <TempPasswordModal who={`${adv(m.name)} · signs in with ${m.enrolment || m.phone}`} password={temp} onClose={() => setTemp(null)} />}
    </>
  );
}
