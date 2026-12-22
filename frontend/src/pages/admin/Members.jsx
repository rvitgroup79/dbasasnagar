import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { PersonPhoto } from '../../components/PersonCard';
import { Camera, Check, Download, FileSpreadsheet, FileText, IndianRupee, Info, Mail, MessageCircle, Search, Upload, UserPlus, Users, X } from 'lucide-react';
import { api, download, formData, openFile, qs, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { adv, plainName } from '../../lib/format';
import { ENROLMENT_DIGITS, PH_FROM_YEAR, enrolmentProblem, formatEnrolmentNumber, joinEnrolment, normaliseEnrolment } from '../../lib/enrolment';
import { PHOTO_ACCEPT, PHOTO_MAX_MB, photoProblem } from '../../lib/photo';
import { BLOOD_GROUPS } from '../../config/constants';
import { AppHead, Async, Drawer, Modal, StatusBadge, useConfirm, useToast } from '../../components/ui';
import { fmtDate, inr, iso, today } from '../../lib/dates';
import { feeParts } from '../../lib/fees';
import { STAGE_PERMISSION, canReceivePayment, planLabel } from '../../lib/registration';
import DateInput from '../../components/DateInput';

/** Provisional / Regular badge. `type` comes from member.membership.type. */
export const TypeBadge = ({ type }) => (
  type ? <span className={`badge badge--plain badge--${type === 'Regular' ? 'green' : 'gold'}`}>{type}</span> : null
);

/** One-time password shown after a reset / new account. `note`: shown above it (e.g. whether it was emailed). */
export function TempPasswordModal({ title = 'Temporary password', who, password, note, onClose }) {
  const toast = useToast();
  const copy = async () => {
    try { await navigator.clipboard.writeText(password); toast('Copied.'); } catch { toast.error('Could not copy — select the password and copy it.'); }
  };
  return (
    <Modal title={title} subtitle={who} onClose={onClose} footer={<><button className="btn" onClick={copy}>Copy</button><button className="btn btn--primary" onClick={onClose}>Done</button></>}>
      {note}
      <p style={{ marginTop: 0 }}>Give this password to the person. It is shown <strong>only once</strong>; they should change it after signing in.</p>
      <div className="mono strong" style={{ fontSize: '1.4rem', padding: '12px 16px', background: 'var(--paper-2, #f4efe6)', borderRadius: 8, userSelect: 'all', textAlign: 'center' }}>{password}</div>
    </Modal>
  );
}

const TABS = [
  ['all', 'All members', { status: 'current' }],
  ['dues', 'Dues pending', { dues: 'pending' }],
  ['prov', 'Provisional', { status: 'current', type: 'Provisional' }],
  ['suspended', 'Suspended', { status: 'SUSPENDED' }],
  ['rejected', 'Rejected', { status: 'REJECTED' }],
  ['archived', 'Deleted', { status: 'archived' }], // only for those who can delete (and restore) members
];

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/** Toast for a registration step or a renewal payment: what was done, and whether the email to the member went out. */
export function registrationToast(toast, done, email, { canResend = true } = {}) {
  if (!email) toast(done);
  else if (email.sent) toast(`${done} Email sent to ${email.to}.`);
  else toast.error(`${done} But the email to the member was not sent: ${email.error} ${canResend ? 'You can send it again from the member’s page.' : 'Please tell the member.'}`);
}

/** Under a "Resend email" button: when the email of this step last went out ('2026-12-10 10:41'). Nothing if it never did. */
export const LastSent = ({ at }) => (at ? <small>Last sent {fmtDate(at.slice(0, 10))}, {at.slice(11)}</small> : null);

/** Reject a registration, or only a payment: the reason is emailed to the member. `kind`: 'registration' | 'payment' (of a new member) | 'renewal'. */
export function RejectModal({ kind, who, subtitle, busy, onClose, onReject }) {
  const [reason, setReason] = useState('');
  const payment = kind !== 'registration';
  return (
    <Modal title={payment ? 'Reject payment' : 'Reject registration'} subtitle={subtitle} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--primary" form="reject-form" type="submit" disabled={busy || !reason.trim()}><X /> {payment ? 'Reject payment' : 'Reject'}</button></>}>
      <form id="reject-form" onSubmit={(e) => { e.preventDefault(); onReject(reason.trim()); }} className="field">
        <label htmlFor="rj-r">Reason (emailed to {who})</label>
        <textarea id="rj-r" className="input" rows={3} maxLength={300} required value={reason} onChange={(e) => setReason(e.target.value)}
          placeholder={payment ? 'e.g. UTR not found in the bank statement' : 'e.g. Enrolment certificate is not readable'} />
        <span className="field__hint">{{ payment: 'The registration stays open: they can pay or upload the receipt again.', renewal: 'The membership is not renewed. They can pay or send the receipt again.', registration: 'This closes the registration.' }[kind]}</span>
      </form>
    </Modal>
  );
}

/** A new member's payment was confirmed: they are a member now, with a BAR ID, or (the old order) the President is next. */
export const confirmedText = (name, r) => `Payment confirmed — receipt ${r.receiptNo}. ${r.barMemberId ? `${adv(name)} is now a member. BAR ID: ${r.barMemberId}.` : 'Sent to the President for approval.'}`;

/** A registration moved on: the counter next to Members in the menu loads again. */
const queueChanged = () => window.dispatchEvent(new Event('dba:queue-changed'));

/**
 * The Treasurer's buttons for a payment a member sent: Reject payment (with a reason) and Confirm payment.
 * `kind`: 'payment' (a new member's membership fee) | 'renewal'. `onDone(ok)`: load the page again — also when
 * it failed, as someone else may have decided it already. `presidentApproved`: false for new members who were asked
 * to pay before the President's approval (the old order): that is then still to come.
 */
export function PaymentDecision({ name, payment, kind = 'payment', presidentApproved = true, onDone }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const renewal = kind === 'renewal';

  const decide = async (approve, note) => {
    setBusy(true);
    let ok = false;
    try {
      const r = await api.post(`/admin/subscriptions/payments/${payment.paymentId}/verify`, { approve, note });
      const done = !approve ? 'Payment rejected.'
        : renewal ? `Payment confirmed — receipt ${r.receiptNo}. Membership renewed for ${r.period}.`
          : confirmedText(name, r);
      registrationToast(toast, done, r.email, { canResend: !renewal });
      setRejecting(false); // after a problem it stays open, with the reason typed
      ok = true;
    } catch (err) { toast.error(err); }
    setBusy(false);
    if (!renewal) queueChanged();
    onDone(ok);
  };
  const approve = async () => {
    if (await confirm({
      title: 'Confirm this payment?',
      message: `${inr(payment.amount)} from ${adv(name)}${payment.reference ? `, UTR ${payment.reference}` : ''}. Confirm only if the money is in the Association’s account. ${renewal ? 'The membership is then renewed.' : presidentApproved ? 'They then become a member: they get their BAR ID and can sign in.' : 'The registration then goes to the President.'}`,
      confirmLabel: 'Payment received',
    })) decide(true);
  };
  return (
    <>
      <button type="button" className="btn btn--sm btn--ghost" disabled={busy} onClick={() => setRejecting(true)}><X /> Reject payment</button>
      <button type="button" className="btn btn--sm btn--dark" disabled={busy} onClick={approve}><Check /> Confirm payment</button>
      {rejecting && <RejectModal kind={kind} who={adv(name)} subtitle={`${adv(name)} · ${inr(payment.amount)}`} busy={busy} onClose={() => setRejecting(false)} onReject={(reason) => decide(false, reason)} />}
    </>
  );
}

/** The President enters a new member's fee that came by cash, cheque or bank transfer. The amount is the fixed fee. */
function PaymentReceivedModal({ p, busy, onClose, onSave }) {
  const [method, setMethod] = useState('CASH');
  const save = (e) => { e.preventDefault(); onSave(Object.fromEntries(new FormData(e.target))); };
  return (
    <Modal title="Payment received" subtitle={`${adv(p.name)} · ${inr(p.registration.fee)}`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--primary" form="received-form" type="submit" disabled={busy}><Check /> Save payment</button></>}>
      <form id="received-form" className="form-grid" onSubmit={save}>
        <div className="field"><label htmlFor="pr-m">Paid by</label>
          <select id="pr-m" name="method" className="select" value={method} onChange={(e) => setMethod(e.target.value)}><option value="CASH">Cash</option><option value="CHEQUE">Cheque</option><option value="BANK_TRANSFER">Bank transfer</option></select>
        </div>
        <div className="field"><label htmlFor="pr-d">Date received</label><input id="pr-d" name="date" className="input" type="date" required defaultValue={iso(today())} max={iso(today())} /></div>
        <div className="field span-2"><label htmlFor="pr-r">{{ CASH: 'Reference no. (optional)', CHEQUE: 'Cheque no.', BANK_TRANSFER: 'Bank reference no.' }[method]}</label><input id="pr-r" name="reference" className="input mono" maxLength={60} required={method !== 'CASH'} /></div>
        <p className="field__hint span-2" style={{ margin: 0 }}>Save only if the Association has the full {inr(p.registration.fee)}. A receipt is made and the amount goes into Income &amp; Expenses. {p.approvedAt ? 'They then become a member: they get their BAR ID and can sign in.' : 'The registration then waits for the President’s approval.'}</p>
      </form>
    </Modal>
  );
}

/**
 * The Secretary's and the President's buttons for a new registration `p`: Reject (with a reason) and Approve; while the
 * member has not paid, the President also has Payment received. Only those this role can use at this step. `onDone(ok)`: load the page again — also when it
 * failed, as someone else may have done it already.
 */
export function RegistrationDecision({ p, onDone }) {
  const toast = useToast();
  const confirm = useConfirm();
  const { can } = useAuth();
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [receiving, setReceiving] = useState(false);
  const canReceive = p.stage === 'payment' && Boolean(p.registration?.fee) && canReceivePayment(can); // no fee yet: the payment email fixes it
  // The Secretary can close a registration at the first step, then the President until the payment is sent (backend rejectPermission).
  const canReject = ['form', 'secretary', 'president', 'payment'].includes(p.stage) && can(p.stage === 'president' || p.approvedAt ? 'members.approve' : 'members.recommend');

  const run = async (request, done) => {
    setBusy(true);
    let ok = false;
    try {
      const res = await request();
      registrationToast(toast, typeof done === 'function' ? done(res) : done, res.email);
      setRejecting(false); // after a problem it stays open, with the reason typed
      setReceiving(false);
      ok = true;
    } catch (err) { toast.error(err); }
    setBusy(false);
    queueChanged();
    onDone(ok);
  };
  const approveAsSecretary = async () => {
    if (!(await confirm({
      title: `Approve ${adv(p.name)}?`,
      message: 'The registration then goes to the President for approval.',
      confirmLabel: 'Approve',
    }))) return;
    run(() => api.post(`/admin/members/${p.id}/recommend`), `${adv(p.name)} approved. Sent to the President.`);
  };
  const approveAsPresident = async () => {
    const plan = p.registration?.plan;
    const paid = p.stage === 'president' && p.registration?.payments?.[0]?.statusCode === 'PAID'; // paid before the President's approval (the old order)
    if (!(await confirm({
      title: `Approve ${adv(p.name)}?`,
      message: paid ? 'The membership fee is already paid. They become a member: they get their BAR ID and can sign in to the Advocate e-Diary.'
        : `They will be emailed how to pay the membership fee${plan ? ` of ${inr(plan.amount)}` : ''}. The fee can’t be changed after this.`,
      confirmLabel: paid ? 'Approve' : 'Approve and send email',
    }))) return;
    run(() => api.post(`/admin/members/${p.id}/approve`), paid ? `${adv(p.name)} is now a member and can sign in.` : `${adv(p.name)} approved.`);
  };
  const reject = (reason) => run(() => api.post(`/admin/members/${p.id}/reject`, { reason }), `${adv(p.name)}’s registration rejected.`);
  const receive = (payment) => run(() => api.post(`/admin/members/${p.id}/payment-received`, payment), (res) => confirmedText(p.name, res));
  return (
    <>
      {canReject && <button type="button" className="btn btn--sm btn--ghost" disabled={busy} onClick={() => setRejecting(true)}><X /> Reject</button>}
      {p.stage === 'secretary' && can(STAGE_PERMISSION.secretary) && <button type="button" className="btn btn--sm btn--dark" disabled={busy} onClick={approveAsSecretary}><Check /> Approve</button>}
      {p.stage === 'president' && can(STAGE_PERMISSION.president) && <button type="button" className="btn btn--sm btn--dark" disabled={busy} onClick={approveAsPresident}><Check /> Approve</button>}
      {canReceive && <button type="button" className="btn btn--sm btn--dark" disabled={busy} onClick={() => setReceiving(true)}><IndianRupee /> Payment received</button>}
      {receiving && <PaymentReceivedModal p={p} busy={busy} onClose={() => setReceiving(false)} onSave={receive} />}
      {rejecting && <RejectModal kind="registration" who={adv(p.name)} subtitle={`${adv(p.name)} · ${p.enrolment}`} busy={busy} onClose={() => setRejecting(false)} onReject={reject} />}
    </>
  );
}

/** Open the payment receipt a member uploaded. */
export const openSlip = (paymentId) => openFile(`/admin/subscriptions/payments/${paymentId}/slip`);

const STAGE_BADGE = {
  form: ['ink', 'Membership Form Pending', 'Waiting for the applicant to submit the form'],
  secretary: ['warn', 'Secretary Approval Pending', 'Waiting for the Secretary'],
  president: ['info', 'President Approval Pending', 'Waiting for the President'],
  payment: ['ink', 'Payment Pending', 'Waiting for the member'],
  treasurer: ['warn', 'Treasurer Approval Pending', 'Waiting for the Treasurer'],
}; // [colour, badge, what the others see in place of the buttons]

/** New registrations: Secretary → President → membership fee → Treasurer. Each role gets the buttons of its own step. */
function ApprovalQueue({ onChange }) {
  const toast = useToast();
  const { can } = useAuth();
  const queue = useApi('/admin/members?status=queue&pageSize=100');
  const [busy, setBusy] = useState(null);
  const myTurn = (p) => Boolean(STAGE_PERMISSION[p.stage] && can(STAGE_PERMISSION[p.stage]));
  const payment = (p) => p.registration?.payments?.[0] ?? null; // the newest one
  const day = (at) => fmtDate(at.slice(0, 10)); // '2026-12-10 10:41' → 10 Dec 2026

  const decided = (ok) => { if (ok) onChange?.(); queue.reload(); };
  const resend = async (p) => {
    setBusy(p.id);
    try {
      const { email } = await api.post(`/admin/members/${p.id}/resend-email`);
      registrationToast(toast, 'Payment instructions:', email);
    } catch (err) { toast.error(err); } finally { setBusy(null); queue.reload(); }
  };
  const view = async (open) => { try { await open(); } catch (err) { toast.error(err); } };

  if (queue.error && !queue.data) return <Async state={queue}>{() => null}</Async>;
  // Yours first, and the newest registration on top within each ('2026-12-10 10:41' sorts as text).
  const items = [...(queue.data?.items ?? [])].sort((a, b) => myTurn(b) - myTurn(a) || b.submitted.localeCompare(a.submitted));
  if (!items.length) return null;
  const mine = items.filter(myTurn).length;
  return (
    <div className="card" style={{ marginBottom: 20 }}>
      <div className="card__head">
        <h3>New registrations <span className="badge badge--warn" style={{ marginLeft: 8 }}>{mine ? `${mine} waiting for you` : items.length}</span></h3>
        <span className="muted" style={{ fontSize: 'var(--fs-sm)' }}>Secretary approves · President approves · Member pays · Treasurer confirms</span>
      </div>
      <div className="table-wrap">
        <table className="table table--stack table--wide">
          <thead><tr><th>Applicant</th><th>Registered</th><th>Fee and payment</th><th>Stage</th><th className="right">Decision</th></tr></thead>
          <tbody>
            {items.map((p) => {
              const pay = payment(p);
              const plan = p.registration?.plan;
              const [tone, text, waiting] = STAGE_BADGE[p.stage];
              const turn = myTurn(p);
              const parts = plan ? feeParts(p.registration.fee ?? plan.amount, p.registration.fund) : [];
              return (
                <tr key={p.id}>
                  <td data-label=""><div className="member-cell"><PersonPhoto name={p.name} photo={p.photo} className="mini-portrait" /><span><Link to={`/admin/members/${p.id}`} className="row-link">{adv(p.name)}</Link><span className="sub mono">{[p.enrolment, p.barMemberId ?? p.referenceNo].filter(Boolean).join(' · ')}</span><span className="sub">{p.phone}</span>{p.email && <span className="sub">{p.email}</span>}</span></div></td>
                  <td data-label="Registered">
                    {day(p.submitted)}
                    <span className="sub">{p.stage === 'form' ? 'Form not submitted yet' : (
                      <Link to={`/admin/members/${p.id}`} className="row-link file-link"><FileText size={14} /> Documents ({p.documents.filter((d) => d.uploaded).length} of {p.documents.length})</Link>
                    )}</span>
                  </td>
                  <td data-label="Fee and payment">
                    {plan ? <>{planLabel(plan)}<span className="sub"><span className="mono">{inr(p.registration.fee ?? plan.amount)}</span>{parts.length > 0 && <><br />{inr(parts[0][1])} fee + {inr(parts[1][1])} deposit</>}</span></> : <span className="muted">No fee saved</span>}
                    {pay && <span className="sub">{pay.hasSlip && <><button type="button" className="row-link file-link" onClick={() => view(() => openSlip(pay.paymentId))}><FileText size={14} /> Payment receipt</button><br /></>}{pay.reference ? `UTR ${pay.reference}` : `Sent ${day(pay.submittedAt)}`}</span>}
                    {pay?.statusCode === 'FAILED' && <span className="sub" style={{ color: 'var(--bad)' }}>Rejected: {pay.note}</span>}
                  </td>
                  <td data-label="Stage">
                    <span className={`badge badge--${tone}`}>{text}</span>
                    {p.recommendedAt && <span className="sub">Approved by {p.recommendedBy || 'Secretary'} · {day(p.recommendedAt)}</span>}
                    {p.approvedAt && <span className="sub">Approved by {p.approvedBy || 'President'} · {day(p.approvedAt)}</span>}
                    {pay?.statusCode === 'PAID' && <span className="sub">Payment verified by {pay.recordedBy || 'Treasurer'} · {pay.receiptNo}</span>}
                  </td>
                  <td data-label="" className="right">
                    <div className="queue-actions">
                      {p.stage === 'payment' && (can('members.edit') || can('members.recommend')) && (
                        <span className="resend">
                          <button className="btn btn--sm" disabled={busy === p.id} onClick={() => resend(p)}><Mail /> {p.registration?.fee === null ? 'Send' : 'Resend'} payment email</button>
                          <LastSent at={p.registration?.emailedAt} />
                        </span>
                      )}
                      <RegistrationDecision p={p} onDone={decided} />
                      {turn && p.stage === 'treasurer' && pay && <PaymentDecision name={p.name} payment={pay} presidentApproved={Boolean(p.approvedAt)} onDone={decided} />}
                      {!turn && <span className="muted" style={{ fontSize: 'var(--fs-sm)' }}>{waiting}</span>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// Add member fields in form order: the first one with a problem gets the cursor.
const NEW_MEMBER_FIELDS = ['name', 'enrolmentNo', 'enrolmentYear', 'memberSince', 'mobile', 'email', 'chamber', 'bloodGroup', 'photo'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The same rules as the API (backend routes/admin/members.js, createSchema), checked
// here first so every problem shows under its own field at once. → { field: message }
function checkNewMember(f) {
  const v = (k) => String(f.get(k) ?? '').trim();
  const e = {};
  const thisYear = today().getFullYear();

  if (!v('name')) e.name = 'Enter the member’s full name.';
  else if (!plainName(v('name'))) e.name = 'Enter the name without “Adv” — it is added after the name.';
  else if (v('name').length > 120) e.name = 'Use at most 120 characters.';
  if (!v('enrolmentNo')) e.enrolmentNo = 'Enter the enrolment number: choose P or PH, then type the number.';
  else if (v('enrolmentNo').length > 40) e.enrolmentNo = 'Use at most 40 characters.';
  else if (enrolmentProblem(normaliseEnrolment(v('enrolmentNo')).replace(/\/\d{4}$/, ''))) e.enrolmentNo = enrolmentProblem(normaliseEnrolment(v('enrolmentNo')).replace(/\/\d{4}$/, '')); // the form only: P/ or PH/ and the number (see enrolmentHint)

  const year = v('enrolmentYear'); // optional
  const yearInNumber = v('enrolmentNo').match(/\/(\d{4})$/)?.[1]; // P/1234/2015 → 2015
  if (year && !/^\d{4}$/.test(year)) e.enrolmentYear = 'Enter the year as 4 digits, e.g. 2015.';
  else if (year && (+year < 1950 || +year > thisYear)) e.enrolmentYear = `Enter a year between 1950 and ${thisYear}.`;
  else if (year && yearInNumber && yearInNumber !== year) e.enrolmentYear = `Doesn’t match the year in the enrolment number (${yearInNumber}).`;

  const since = v('memberSince');
  if (!since) e.memberSince = 'Choose the date they joined the DBA.';
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) e.memberSince = 'Enter a real date as dd/mm/yyyy, e.g. 15/05/2019.';
  else if (since > iso(today())) e.memberSince = 'Can’t be in the future.';
  else if (year && !e.enrolmentYear && since < `${year}-01-01`) e.memberSince = `Can’t be before the year of enrolment (${year}).`;

  if (!v('mobile')) e.mobile = 'Enter the mobile number.';
  else if (v('mobile').replace(/\D/g, '').length < 10) e.mobile = 'Enter a 10-digit mobile number.';
  if (v('email') && !EMAIL_RE.test(v('email'))) e.email = 'Enter a valid email address.';
  else if (v('email').length > 120) e.email = 'Use at most 120 characters.';
  else if (f.get('sendEmail') && !v('email')) e.email = 'Enter the member’s email to send the sign-in details.';
  if (v('chamber').length > 20) e.chamber = 'Use at most 20 characters.';
  return e;
}

/**
 * The hint under Enrolment no. in Add member: how it will be saved (5 digits, with the year), and a note when P/ or PH/
 * doesn't go with the year (saved as written, as in the Excel import — only sign-up refuses it).
 */
export function enrolmentHint(typed, yearText) {
  const no = normaliseEnrolment(typed);
  const m = no.match(/^(P|PH)\/(\d{5,6})(?:\/(\d{4}))?$/);
  if (!m) return 'Choose P (enrolled before 2021) or PH (from 2021), then type the number without the year: 1 is saved as P/00001. The BAR ID is given automatically.';
  const year = m[3] ?? (/^\d{4}$/.test(yearText) ? yearText : null);
  const saved = `Saved as ${m[1]}/${m[2]}${year ? `/${year}` : ''}.`;
  if (year && (m[1] === 'PH') !== (+year >= PH_FROM_YEAR)) return `${saved} Note: a ${m[1]}/ number with the year ${year} (P/ before ${PH_FROM_YEAR}, PH/ from ${PH_FROM_YEAR}) — saved as written, please check.`;
  return saved;
}

function AddMember({ onClose, onDone }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const { can } = useAuth();
  const [sendEmail, setSendEmail] = useState(false);
  const [enrolment, setEnrolment] = useState({ prefix: 'P', number: '', year: '' }); // the P / PH list, up to 5 digits, the year
  // The box keeps only digits. P or PH typed or pasted in it ("PH/12345") goes to the list (as on the sign-up page).
  const typeEnrolment = (text) => {
    const m = text.match(/^\s*(ph?|h)\s*\/?(.*)$/i);
    setEnrolment((x) => ({ ...x, prefix: m ? (/h/i.test(m[1]) ? 'PH' : 'P') : x.prefix, number: formatEnrolmentNumber(m ? m[2] : text) }));
  };
  const [photo, setPhoto] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({}); // { mobile: 'Enter a 10-digit mobile number.' }
  const formRef = useRef(null);

  // Mark the fields and put the cursor in the first one.
  const showFieldErrors = (errs) => {
    setFieldErrors(errs);
    const first = NEW_MEMBER_FIELDS.find((k) => errs[k]);
    requestAnimationFrame(() => {
      let el = formRef.current?.elements.namedItem(first);
      if (el?.type === 'hidden') el = el.parentElement.querySelector('input:not([type=hidden])'); // a DateInput: its text box
      el?.focus?.();
    });
  };
  const clearErrors = (names) => {
    if (!names.some((k) => fieldErrors[k])) return;
    setFieldErrors((errs) => {
      const next = { ...errs };
      names.forEach((k) => delete next[k]);
      return next;
    });
  };
  const invalid = (name) => (fieldErrors[name] ? { 'aria-invalid': true, 'aria-describedby': `am-err-${name}` } : {});
  const errorFor = (name) => fieldErrors[name] && <span id={`am-err-${name}`} className="field__error">{fieldErrors[name]}</span>;

  const choosePhoto = (e) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = ''; // kept in state, so the same file can be chosen again after removing it
    if (!file) return;
    setPhoto(file);
    const problem = photoProblem(file);
    if (problem) setFieldErrors((errs) => ({ ...errs, photo: problem })); else clearErrors(['photo']);
  };

  const save = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set('enrolmentNo', joinEnrolment(fd.get('enrolmentPrefix'), fd.get('enrolmentNo'))); // P + 1 → P/1 (saved as P/00001)
    fd.delete('enrolmentPrefix');
    const errs = checkNewMember(fd);
    const badPhoto = photo && photoProblem(photo);
    if (badPhoto) errs.photo = badPhoto;
    if (Object.keys(errs).length) { showFieldErrors(errs); return; }
    fd.delete('photo'); // uploaded on its own, once the member exists
    const f = Object.fromEntries(fd);
    setBusy(true);
    try {
      const res = await api.post('/admin/members', {
        ...f, enrolmentYear: f.enrolmentYear || undefined, lifeMember: Boolean(f.lifeMember), afterRetirement: Boolean(f.afterRetirement), showInDirectory: true, sendEmail: Boolean(f.sendEmail),
      });
      const who = `${adv(res.member.name)} added as ${res.member.barMemberId}`;
      toast(res.email?.sent ? `${who} — sign-in details emailed to ${res.email.to}.` : `${who}.`);
      // The member is added either way: a failed photo can be uploaded again from their page.
      if (photo) await api.post(`/admin/members/${res.member.id}/photo`, formData({ photo })).catch((err) => toast.error(`The photo was not saved: ${err.message} Open the member to upload it again.`));
      onDone(res);
    } catch (err) {
      // Field problems (and "already registered") go under their fields; anything else in a toast.
      const details = Array.isArray(err.details) ? err.details : [];
      if (details.length && details.every((d) => NEW_MEMBER_FIELDS.includes(d?.field))) {
        const errs2 = {};
        details.forEach((d) => { errs2[d.field] ??= d.message; });
        showFieldErrors(errs2);
      } else {
        toast.error(err);
      }
    } finally { setBusy(false); }
  };

  const req = <span className="req" aria-hidden="true">*</span>;
  return (
    <Drawer title="Add member" subtitle="An existing DBA member — added directly, no approval queue." onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--primary" form="add-member" type="submit" disabled={busy}><UserPlus /> {busy ? (sendEmail ? 'Adding and emailing…' : 'Adding…') : 'Add member'}</button></>}>
      <form id="add-member" ref={formRef} className="form-grid" onSubmit={save} onInput={(e) => e.target.name && clearErrors([e.target.name])} noValidate>
        <div className="field span-2"><label htmlFor="am-n">Full name (without “Adv”){req}</label><input id="am-n" name="name" className="input" required maxLength={120} autoComplete="off" {...invalid('name')} />{errorFor('name')}</div>
        <div className="field"><label htmlFor="am-e">Enrolment no.{req}</label>
          <div className="enrol">
            <select name="enrolmentPrefix" className="select mono" aria-label="P or PH" value={enrolment.prefix} onChange={(e) => { setEnrolment((x) => ({ ...x, prefix: e.target.value })); clearErrors(['enrolmentNo']); }}><option>P</option><option>PH</option></select>
            <input id="am-e" name="enrolmentNo" className="input mono" placeholder="12345" required maxLength={ENROLMENT_DIGITS} inputMode="numeric" autoComplete="off" spellCheck={false} value={enrolment.number} onChange={(e) => typeEnrolment(e.target.value)} {...invalid('enrolmentNo')} />
          </div>
          {errorFor('enrolmentNo') || <span className="field__hint">{enrolmentHint(enrolment.number && `${enrolment.prefix}/${enrolment.number}`, enrolment.year)}</span>}</div>
        <div className="field"><label htmlFor="am-y">Enrolment year</label><input id="am-y" name="enrolmentYear" className="input mono" inputMode="numeric" maxLength={4} placeholder="e.g. 2015" autoComplete="off" onChange={(e) => setEnrolment((x) => ({ ...x, year: e.target.value.trim() }))} {...invalid('enrolmentYear')} />{errorFor('enrolmentYear')}</div>
        <div className="field"><label htmlFor="am-s">Member since{req}</label><DateInput id="am-s" name="memberSince" required min="1950-01-01" max={iso(today())} onChange={() => clearErrors(['memberSince'])} {...invalid('memberSince')} />{errorFor('memberSince')}</div>
        <div className="field"><label htmlFor="am-m">Mobile{req}</label><input id="am-m" name="mobile" className="input" type="tel" required placeholder="+91" maxLength={20} autoComplete="off" {...invalid('mobile')} />{errorFor('mobile')}</div>
        <div className="field span-2"><label htmlFor="am-em">Email{sendEmail && req}</label><input id="am-em" name="email" className="input" type="email" maxLength={120} autoComplete="off" required={sendEmail} {...invalid('email')} />{errorFor('email')}</div>
        <div className="field span-2">
          <label className="check"><input type="checkbox" name="sendEmail" checked={sendEmail} onChange={(e) => { setSendEmail(e.target.checked); if (!e.target.checked) clearErrors(['email']); }} /> Email the sign-in details to the member</label>
          <span className="field__hint" style={{ marginLeft: 27 }}>{sendEmail ? 'Sends the sign-in page, their enrolment no. and the temporary password to the email above.' : 'Optional. Either way, the temporary password is shown after adding.'}</span>
        </div>
        <div className="field"><label htmlFor="am-c">Chamber</label><input id="am-c" name="chamber" className="input" maxLength={20} {...invalid('chamber')} />{errorFor('chamber')}</div>
        <div className="field"><label htmlFor="am-b">Blood group</label><select id="am-b" name="bloodGroup" className="select" defaultValue=""><option value="">—</option>{BLOOD_GROUPS.map((b) => <option key={b}>{b}</option>)}</select></div>
        {can('members.edit') && (
          <div className="field span-2">
            <span className="field__label">Photo (optional)</span>
            <label className={`dropzone${fieldErrors.photo ? ' dropzone--invalid' : ''}`}>
              <input type="file" name="photo" accept={PHOTO_ACCEPT} className="sr-only" onChange={choosePhoto} {...invalid('photo')} />
              <Camera /><strong>{photo ? photo.name : 'Choose a photo'}</strong><span>JPG, PNG or WebP · up to {PHOTO_MAX_MB} MB</span>
            </label>
            {errorFor('photo') || <span className="field__hint">Shown in the e-Directory and on the ID card.</span>}
            {photo && <button type="button" className="link-btn" style={{ alignSelf: 'flex-start', padding: 0, fontSize: 'var(--fs-sm)' }} onClick={() => { setPhoto(null); clearErrors(['photo']); }}>Remove photo</button>}
          </div>
        )}
        <label className="check span-2"><input type="checkbox" name="lifeMember" /> Life member</label>
        <label className="check span-2"><input type="checkbox" name="afterRetirement" /> Joined the Bar after retirement (pays the After retirement fees)</label>
      </form>
    </Drawer>
  );
}

function ImportMembers({ onClose, onDone }) {
  const toast = useToast();
  const [file, setFile] = useState(null);
  const [check, setCheck] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async (dryRun) => {
    setBusy(true);
    try {
      const res = await api.post(`/admin/members/import${dryRun ? '?dryRun=1' : ''}`, formData({ file }));
      if (dryRun) setCheck(res);
      else {
        toast(`${res.created} added, ${res.updated.length} updated, ${res.skipped.length} skipped.${res.photos ? ` ${res.photos} photos are being saved from Google Drive.` : ''}`);
        onDone();
      }
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  const template = async () => { try { await download('/admin/members/import/template', 'dba-members-template.xlsx'); } catch (err) { toast.error(err); } };
  return (
    <Modal title="Import members from Excel" subtitle="Load the existing member register" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button>
        {!check ? <button className="btn btn--primary" disabled={!file || busy} onClick={() => run(true)}><FileSpreadsheet /> Check sheet</button>
          : <button className="btn btn--primary" disabled={busy || !(check.created + check.updated.length)} onClick={() => run(false)}><Upload /> {busy ? 'Importing…' : `Import ${check.created + check.updated.length} members`}</button>}</>}>
      <label className="dropzone">
        <input type="file" accept=".xlsx,.csv" className="sr-only" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setCheck(null); }} />
        <FileSpreadsheet />
        <strong>{file ? file.name : 'Click to choose the Excel or CSV file'}</strong>
        <span>Name · Enrolment No · Mobile · Email · Chamber · Office / Residential Address · Photo (Google Drive link) — the Google Form responses sheet works as it is</span>
      </label>
      <button className="btn btn--ghost btn--sm" style={{ marginTop: 10 }} onClick={template}><Download /> Download blank template</button>
      {check && (
        <div className="upload-preview">
          <div className="upload-preview__head"><Check /> {check.created} new · {check.updated.length} to update · {check.skipped.length} skipped · {check.errors.length} rows with problems{check.photos ? ` · ${check.photos} photos` : ''}</div>
          {check.photoWarning && <div className="note" style={{ margin: '8px 0', fontSize: 'var(--fs-xs)' }}>{check.photoWarning} The members are still imported; to get the photos too, share the Google Drive folder of the form uploads as “Anyone with the link — Viewer” and import again.</div>}
          {[
            ...check.errors.map((x) => `Row ${x.row}: ${x.message || x.error || JSON.stringify(x)}`),
            ...(check.notes ?? []).map((x) => `Row ${x.row}: ${x.name} — ${x.message}`),
            ...check.updated.map((x) => `Row ${x.row}: ${x.name} — already a member, adds ${x.fields.join(', ')}`),
            ...check.skipped.map((x) => `Row ${x.row}: ${x.name} — ${x.reason}`),
          ].map((t, i, all) => (i < 30 ? <div key={t} className="muted" style={{ fontSize: 'var(--fs-xs)' }}>{t}</div> : i === 30 ? <div key="more" className="muted" style={{ fontSize: 'var(--fs-xs)' }}>… and {all.length - 30} more</div> : null))}
          <div className="muted" style={{ fontSize: 'var(--fs-xs)', marginTop: 6 }}>Members already registered keep their details: only empty ones are filled in. New members get a BAR ID and sign in after the office gives them a password (Reset password).</div>
        </div>
      )}
    </Modal>
  );
}

export default function Members() {
  const toast = useToast();
  const { can } = useAuth();
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [temp, setTemp] = useState(null);
  const [exporting, setExporting] = useState(false);
  const dq = useDebounced(q.trim());
  const filters = { ...TABS.find((t) => t[0] === tab)[2], q: dq };
  const list = useApi(`/admin/members${qs({ ...filters, page })}`);
  const tabs = list.data?.tabs;
  const counts = list.data?.counts ?? {};
  useEffect(() => setPage(1), [tab, dq]);

  const exportXlsx = async () => {
    setExporting(true);
    try { await download(`/admin/members/export${qs(filters)}`, 'dba-members.xlsx'); } catch (err) { toast.error(err); } finally { setExporting(false); }
  };
  const tabCount = (k) => (k === 'all' ? tabs?.all : k === 'dues' ? tabs?.duesPending : k === 'prov' ? tabs?.provisional : k === 'suspended' ? counts.SUSPENDED : k === 'archived' ? counts.ARCHIVED ?? 0 : counts.REJECTED);

  return (
    <>
      <AppHead
        title="Members"
        sub="Approve registrations, keep the directory accurate and track dues."
        actions={<>
          <button className="btn" onClick={exportXlsx} disabled={exporting}><Download /> Export Excel</button>
          {can('members.import') && <button className="btn" onClick={() => setImporting(true)}><Upload /> Import</button>}
          {can('members.import') && <button className="btn btn--primary" onClick={() => setAdding(true)}><UserPlus /> Add member</button>}
        </>}
      />

      <ApprovalQueue onChange={list.reload} />

      <div className="card">
        <div className="tabs" style={{ padding: '0 12px' }} role="tablist">
          {TABS.filter(([k]) => (k !== 'archived' || can('members.delete')) && (!['suspended', 'rejected', 'archived'].includes(k) || tabCount(k) || tab === k)).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label}{tabCount(k) !== undefined && <span className="count">{tabCount(k)}</span>}</button>
          ))}
        </div>
        <div className="toolbar" style={{ padding: 16, borderBottom: '1px solid var(--line)' }}>
          <div className="input-icon grow"><Search /><input className="input input--sm" placeholder="Search name, enrolment no., BAR ID, mobile or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search members" /></div>
          {tab === 'dues' && can('notices.post') && <Link to="/admin/announcements" className="btn btn--sm btn--whatsapp"><MessageCircle /> Send reminder to all</Link>}
        </div>
        <Async state={list}>
          {(d) => (
            <>
              <div className="table-wrap">
                <table className="table table--stack table--wide">
                  <thead><tr><th>Member</th><th>Enrolment</th><th>Membership</th><th>Chamber</th><th>Subscription</th><th /></tr></thead>
                  <tbody>
                    {d.items.map((m) => (
                      <tr key={m.id}>
                        <td data-label=""><div className="member-cell"><PersonPhoto name={m.name} photo={m.photo} className="mini-portrait" /><span><Link to={`/admin/members/${m.id}`} className="row-link">{adv(m.name)}</Link><span className="sub">{m.email || m.phone}</span></span></div></td>
                        <td data-label="Enrolment" className="mono">{m.enrolment}{(m.barMemberId ?? m.referenceNo) && <span className="sub">{m.barMemberId ?? m.referenceNo}</span>}</td>
                        <td data-label="Membership"><span className="badge-row"><TypeBadge type={m.membership?.type} />{m.afterRetirement && <span className="badge badge--plain badge--ink" title="Joined the Bar after retiring from service">After retirement</span>}</span><span className="sub">since {fmtDate(m.memberSinceDate)}</span></td>
                        <td data-label="Chamber">{m.chamber || '—'}</td>
                        <td data-label="Subscription">
                          {m.status !== 'APPROVED'
                            ? <span className={`badge badge--${m.status === 'ARCHIVED' ? 'ink' : m.status === 'SUSPENDED' || m.status === 'REJECTED' ? 'bad' : 'warn'}`}>{m.statusLabel}</span>
                            : m.lifeMember // life members pay no monthly subscription
                              ? <><span className="badge badge--gold">Life member</span><span className="sub">No subscription</span></>
                              : <><StatusBadge status={m.duesPending ? 'Dues pending' : 'Paid'} /><span className="sub">{m.paidUntil ? `${m.duesPending ? 'paid till' : 'till'} ${fmtDate(m.paidUntil)}` : 'never paid'}</span></>}
                        </td>
                        <td data-label="" className="right"><Link to={`/admin/members/${m.id}`} className="btn btn--ghost btn--sm">Open</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!d.items.length && <div className="empty"><Users /><p>{dq ? 'No members match this search.' : 'No members here.'}</p></div>}
              </div>
              <div className="pagination">
                <span>{list.loading ? 'Loading…' : `Showing ${d.items.length} of ${d.total} members`}</span>
                {d.pages > 1 && (
                  <div className="pages">
                    {Array.from({ length: d.pages }, (_, i) => i + 1)
                      .filter((n) => n === 1 || n === d.pages || Math.abs(n - d.page) <= 2)
                      .map((n) => <button key={n} aria-current={d.page === n ? 'page' : undefined} onClick={() => setPage(n)}>{n}</button>)}
                  </div>
                )}
              </div>
            </>
          )}
        </Async>
      </div>

      {adding && <AddMember onClose={() => setAdding(false)} onDone={(res) => { setAdding(false); setTemp({ who: adv(res.member.name), password: res.temporaryPassword, email: res.email }); list.reload(); }} />}
      {importing && <ImportMembers onClose={() => setImporting(false)} onDone={() => { setImporting(false); list.reload(); }} />}
      {temp && (
        <TempPasswordModal
          title="Member added — temporary password" who={temp.who} password={temp.password} onClose={() => setTemp(null)}
          note={temp.email && (temp.email.sent
            ? <div className="note note--info" style={{ marginBottom: 16 }}><Info /><span>The sign-in details were emailed to <b>{temp.email.to}</b>.</span></div>
            : <div className="note" style={{ marginBottom: 16 }}><Info /><span>The email to <b>{temp.email.to}</b> was not sent: {temp.email.error} Give the password to the member yourself.</span></div>)}
        />
      )}
    </>
  );
}
