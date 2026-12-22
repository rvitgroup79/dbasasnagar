import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, Ban, Camera, Check, FileText, IndianRupee, Info, KeyRound, Mail, MessageCircle, Pencil, Printer, RotateCcw, Save, Search, Trash2 } from 'lucide-react';
import { PHOTO_ACCEPT, photoProblem } from '../../lib/photo';
import { LastSent, PaymentDecision, RegistrationDecision, TempPasswordModal, TypeBadge, enrolmentHint, openSlip, registrationToast } from './Members';
import { ENROLMENT_DIGITS, formatEnrolmentNumber, joinEnrolment } from '../../lib/enrolment';
import { daysFrom, fmtDate, inr, iso, relative, today } from '../../lib/dates';
import { api, formData, openFile, qs, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { feeParts, plansFor } from '../../lib/fees';
import MonthsPicker, { countMonths, monthsDue } from '../../components/MonthsPicker';
import { STAGE_PERMISSION, canReceivePayment, isRegistering, planLabel, stepIndex, stepsFor } from '../../lib/registration';
import { adv } from '../../lib/format';
import { BLOOD_GROUPS } from '../../config/constants';
import { Async, Drawer, ErrorState, Loading, Modal, StatusBadge, useConfirm, useToast } from '../../components/ui';
import { PersonPhoto } from '../../components/PersonCard';
import { IdCardModal } from '../../components/IdCard';
import { MembershipFormModal } from '../../components/MembershipForm';
import DateInput from '../../components/DateInput';

const MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];
const PAYMENT_STATE = { SUBMITTED: ['warn', 'Pending verification'], PAID: ['ok', 'Payment verified'], FAILED: ['bad', 'Payment rejected'] };

/** The 12 months (YYYY-MM) of the financial year containing `d`. */
function fyMonths(d) {
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return { label: `${y}–${String(y + 1).slice(2)}`, start: `${y}-04-01`, end: `${y + 1}-03-31`, months: MONTHS.map((_, i) => { const x = new Date(y, 3 + i, 1); return iso(x).slice(0, 7); }) };
}

/** A payment waiting for the Treasurer: what to check, the receipt, and the buttons to confirm or reject it. */
function PaymentToVerify({ m, payment, kind, onDone }) {
  const toast = useToast();
  const view = async () => { try { await openSlip(payment.paymentId); } catch (err) { toast.error(err); } };
  return (
    <div className="pay-verify">
      <p>
        <strong>{kind === 'renewal' ? `Renewal payment to verify: ${inr(payment.amount)}, ${payment.period}` : 'This payment is waiting for you'}</strong>
        <span>{payment.reference ? `Match UTR ${payment.reference} with the bank statement, then confirm.` : 'No UTR was given: check the receipt and the bank statement, then confirm.'}</span>
        {kind === 'renewal' && payment.hasSlip && <button type="button" className="link-btn" onClick={view}>Open the payment receipt</button>}
      </p>
      <div className="queue-actions"><PaymentDecision name={m.name} payment={payment} kind={kind} presidentApproved={Boolean(m.approvedAt)} onDone={onDone} /></div>
    </div>
  );
}

/** A new registration waiting for the Secretary's or the President's approval, or (for the President) for the payment: what to check, and the buttons. */
function RegistrationToApprove({ m, onDone }) {
  if (m.stage === 'payment') {
    return (
      <div className="pay-verify">
        <p><strong>Waiting for the member to pay online</strong><span>{m.registration.fee ? 'If the fee came by cash, cheque or bank transfer, enter it here.' : 'The fee is fixed when the payment email is sent.'}</span></p>
        <div className="queue-actions"><RegistrationDecision p={m} onDone={onDone} /></div>
      </div>
    );
  }
  const paid = m.registration.payments[0]?.statusCode === 'PAID'; // paid before the President's approval (the old order)
  const check = m.stage === 'president'
    ? paid ? 'The Treasurer has verified the payment. When you approve, they get their BAR ID and can sign in.'
      : 'The Secretary has approved it. When you approve, we email them how to pay the membership fee.'
    : 'Check the membership form details and the documents (in Documents on this page), then approve.';
  return (
    <div className="pay-verify">
      <p><strong>This registration is waiting for you</strong><span>{check}</span></p>
      <div className="queue-actions"><RegistrationDecision p={m} onDone={onDone} /></div>
    </div>
  );
}

function SubscriptionCard({ m, plans, onRecord, canRecord, canVerify, onChange }) {
  const now = iso(today());
  const fy = fyMonths(today());
  const paid = m.payments.filter((p) => p.statusCode === 'PAID');
  const covered = (ym) => paid.some((p) => p.periodStart && p.periodStart.slice(0, 7) <= ym && p.periodEnd.slice(0, 7) >= ym);
  const thisYear = paid.filter((p) => p.date >= fy.start && p.date <= fy.end).reduce((s, p) => s + p.amount, 0);
  const [fee] = plansFor(plans, m.feeCategory); // the member's own fee: by the month, or after retirement by the year
  // A month is owed if it is not paid, has started, and the member had joined by then.
  // Life members pay no monthly subscription.
  const joined = m.memberSinceDate?.slice(0, 7) ?? null; // YYYY-MM
  const owed = (ym) => !m.lifeMember && ym <= now.slice(0, 7) && (!joined || ym >= joined) && !covered(ym);
  const dueMonths = fy.months.filter(owed).length;
  const toVerify = canVerify ? m.payments.filter((p) => p.statusCode === 'SUBMITTED' && p.forRenewal) : []; // decided here
  const submitted = m.payments.filter((p) => p.statusCode === 'SUBMITTED' && !toVerify.includes(p));
  return (
    <div className="card">
      <div className="card__head"><h3>Subscription — FY {fy.label}</h3>{canRecord && m.status === 'APPROVED' && !m.lifeMember && <button className="btn btn--sm" onClick={onRecord}><IndianRupee /> Record cash payment</button>}</div>
      <div className="card__pad">
        {m.lifeMember ? (
          <div className="note note--info" style={{ margin: 0 }}><Info /><span><b>Life member</b> — no monthly subscription is due.{thisYear > 0 ? ` Paid this year: ${inr(thisYear)}.` : ''}</span></div>
        ) : (
          <>
            <div className="months">
              {fy.months.map((ym, i) => {
                const ok = covered(ym);
                const due = owed(ym);
                const before = !ok && joined && ym < joined;
                return (
                  <div key={ym} className={`month ${ok ? 'is-paid' : due ? 'is-due' : ''}`} title={before ? 'Before joining' : undefined}>
                    <span>{MONTHS[i]}</span>
                    <b>{ok ? <Check size={14} /> : due ? 'Due' : '—'}</b>
                  </div>
                );
              })}
            </div>
            <div className="totals" style={{ marginTop: 18, marginBottom: 0 }}>
              <div><span>Paid this year</span><b>{inr(thisYear)}</b></div>
              <div><span>Outstanding</span><b className={dueMonths ? 'amount-out' : ''}>{!fee ? `${dueMonths} months` : inr(fee.period === 'month' ? dueMonths * fee.amount : dueMonths ? fee.amount : 0)}</b></div>
              <div><span>Paid until</span><b style={{ fontSize: '1.2rem' }}>{m.paidUntil ? fmtDate(m.paidUntil) : 'Never paid'}</b></div>
            </div>
            {joined && joined > fy.months[0] && joined <= now.slice(0, 7) && (
              <p className="field__hint" style={{ margin: '10px 0 0' }}>Counted from {fmtDate(m.memberSinceDate)}, when they joined.</p>
            )}
          </>
        )}
        {submitted.length > 0 && (
          <p className="sample-note" style={{ marginBottom: 0 }}>
            {submitted.length} payment{submitted.length > 1 ? 's' : ''} awaiting verification ({submitted.map((p) => `${inr(p.amount)} · UTR ${p.reference}`).join(', ')}). <Link to="/admin/subscriptions">Verify in Subscription Fees</Link>
          </p>
        )}
      </div>
      {toVerify.map((p) => <PaymentToVerify key={p.paymentId} m={m} payment={p} kind="renewal" onDone={onChange} />)}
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

/** An online registration: the fee, each approval step with who did it and when, and the payments with their receipts. */
function RegistrationCard({ m, canResend, myTurn, onChange }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const r = m.registration;
  const steps = stepsFor({ status: m.status, presidentApproved: Boolean(m.approvedAt) });
  const at = stepIndex(m.status, steps);
  const fee = r.fee ?? r.plan?.amount;
  const paid = r.payments.find((p) => p.statusCode === 'PAID');
  const toVerify = myTurn && m.stage === 'treasurer' ? r.payments.find((p) => p.statusCode === 'SUBMITTED') : null;
  const who = (name, when) => (when ? byAt(name, when) : null);
  const done = {
    form: m.formSubmittedAt && `Submitted ${fmtDate(m.formSubmittedAt.slice(0, 10))}, ${m.formSubmittedAt.slice(11)}`,
    secretary: who(m.recommendedBy, m.recommendedAt),
    payment: r.payments[0] && `${inr(r.payments[0].amount)} · ${fmtDate(r.payments[0].submittedAt.slice(0, 10))}, ${r.payments[0].submittedAt.slice(11)}`,
    treasurer: paid && who(paid.recordedBy, paid.verifiedAt),
    president: who(m.approvedBy, m.approvedAt),
  };
  const resend = async () => {
    setBusy(true);
    try {
      const { email } = await api.post(`/admin/members/${m.id}/resend-email`);
      registrationToast(toast, 'Registration email:', email);
      onChange();
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  const view = async (p) => { try { await openSlip(p.paymentId); } catch (err) { toast.error(err); } };
  return (
    <div className="card">
      <div className="card__head"><h3>Registration</h3>{canResend && isRegistering(m.status) && <span className="resend"><button className="btn btn--sm" disabled={busy} onClick={resend}><Mail /> Resend email</button><LastSent at={r.emailedAt} /></span>}</div>
      <div className="card__pad">
        <dl className="kv" style={{ gridTemplateColumns: '140px 1fr', marginBottom: 20 }}>
          <dt>Plan</dt><dd>{r.plan ? planLabel(r.plan) : 'Not saved'}</dd>
          {feeParts(fee, r.fund).map(([label, rupees]) => <Fragment key={label}><dt>{label}</dt><dd className="mono">{inr(rupees)}</dd></Fragment>)}
          <dt>Total fee</dt><dd className="mono">{fee ? `${inr(fee)}${r.fee === null ? ' (fixed when the President approves)' : ''}` : '—'}</dd>
        </dl>
        <ol className="timeline">
          {steps.map((s, i) => (
            <li key={s.id} className={i === at ? 'is-next' : i < at ? 'is-latest' : undefined}>
              <strong>{s.title}</strong>
              <p>{(i < at || m.status === 'REJECTED') && done[s.id] ? done[s.id] : i === at ? 'Waiting' : i < at ? 'Done' : 'Not reached'}</p>
            </li>
          ))}
        </ol>
      </div>
      {r.payments.length > 0 && (
        <div className="table-wrap">
          <table className="table table--stack">
            <thead><tr><th>Payment</th><th className="right">Amount</th><th>Receipt</th><th>Status</th></tr></thead>
            <tbody>
              {r.payments.map((p) => {
                const [tone, text] = PAYMENT_STATE[p.statusCode] ?? ['ink', p.status];
                return (
                  <tr key={p.paymentId}>
                    <td data-label="Payment">{p.submittedAt}<span className="sub mono">{p.method && p.method !== 'UPI' ? [p.method, p.reference].filter(Boolean).join(' · ') : p.reference ? `UTR ${p.reference}` : 'No UTR given'}</span></td>
                    <td data-label="Amount" className="right mono strong">{inr(p.amount)}{p.fund > 0 && <span className="sub">{inr(p.amount - p.fund)} + {inr(p.fund)} deposit</span>}</td>
                    <td data-label="Receipt">{p.hasSlip ? <button type="button" className="row-link file-link" onClick={() => view(p)}><FileText size={14} /> Open</button> : '—'}</td>
                    <td data-label="Status"><span className={`badge badge--${tone}`}>{text}</span><span className="sub">{[p.receiptNo, p.recordedBy && `by ${p.recordedBy}`, p.note].filter(Boolean).join(' · ')}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {toVerify && <PaymentToVerify m={m} payment={toVerify} kind="payment" onDone={onChange} />}
      {myTurn && m.stage !== 'treasurer' && <RegistrationToApprove m={m} onDone={onChange} />}
    </div>
  );
}

/** The membership form's documents (Aadhaar card, law degree, enrolment certificate, COP): open each one. */
function DocumentsCard({ m }) {
  const toast = useToast();
  const open = async (kind) => { try { await openFile(`/admin/members/${m.id}/document/${kind}`); } catch (err) { toast.error(err); } };
  return (
    <div className="card">
      <div className="card__head"><h3>Documents</h3>{m.formSubmittedAt && <span className="muted" style={{ fontSize: 'var(--fs-sm)' }}>Form submitted {fmtDate(m.formSubmittedAt.slice(0, 10))}</span>}</div>
      <div className="card__pad">
        <dl className="kv" style={{ gridTemplateColumns: '220px 1fr', margin: 0 }}>
          {m.documents.map((d) => (
            <Fragment key={d.kind}>
              <dt>{d.label}</dt>
              <dd>{d.uploaded ? <button type="button" className="row-link file-link" onClick={() => open(d.kind)}><FileText size={14} /> Open</button> : <span className="muted">{m.status === 'FORM_PENDING' ? 'Not uploaded yet' : 'Not uploaded'}</span>}</dd>
            </Fragment>
          ))}
        </dl>
      </div>
    </div>
  );
}

/** "P/00005/2020" (or "P/00005", the year apart) → { prefix, number, year } for the P / PH list, the digits box and the year. */
function splitEnrolment(no, year) {
  const p = String(no ?? '').match(/^(P|PH)\/(\d{1,6})(?:\/(\d{4}))?$/);
  return p ? { prefix: p[1], number: p[2].slice(-ENROLMENT_DIGITS), year: String(year ?? p[3] ?? '') } : { prefix: 'P', number: formatEnrolmentNumber(no), year: String(year ?? '') };
}

function EditDrawer({ m, onClose, onSaved }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [enrolment, setEnrolment] = useState(() => splitEnrolment(m.enrolmentNo, m.enrolledYear));
  // The box keeps only digits. P or PH typed or pasted in it ("PH/12345") goes to the list (as in Add member).
  const typeEnrolment = (text) => {
    const t = text.match(/^\s*(ph?|h)\s*\/?(.*)$/i);
    setEnrolment((x) => ({ ...x, prefix: t ? (/h/i.test(t[1]) ? 'PH' : 'P') : x.prefix, number: formatEnrolmentNumber(t ? t[2] : text) }));
  };
  const save = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    delete f.enrolmentPrefix;
    setBusy(true);
    try {
      const updated = await api.patch(`/admin/members/${m.id}`, {
        ...f,
        enrolmentNo: joinEnrolment(enrolment.prefix, enrolment.number), // saved in 5 digits, the year in Enrolment year
        enrolmentYear: f.enrolmentYear || undefined,
        memberSince: f.memberSince || null,
        dateOfBirth: f.dateOfBirth || null,
        lifeMember: Boolean(f.lifeMember),
        afterRetirement: Boolean(f.afterRetirement),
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
        <div className="field span-2"><label htmlFor="em-n">Full name (without “Adv”)</label><input id="em-n" name="name" className="input" defaultValue={m.name} required /></div>
        <div className="field"><label htmlFor="em-e">Enrolment no.</label>
          <div className="enrol">
            <select name="enrolmentPrefix" className="select mono" aria-label="P or PH" value={enrolment.prefix} onChange={(e) => setEnrolment((x) => ({ ...x, prefix: e.target.value }))}><option>P</option><option>PH</option></select>
            <input id="em-e" name="enrolmentNo" className="input mono" placeholder="12345" required maxLength={ENROLMENT_DIGITS} inputMode="numeric" autoComplete="off" spellCheck={false} value={enrolment.number} onChange={(e) => typeEnrolment(e.target.value)} />
          </div>
          <span className="field__hint">{enrolmentHint(enrolment.number && `${enrolment.prefix}/${enrolment.number}`, enrolment.year)}</span></div>
        <div className="field"><label htmlFor="em-y">Enrolment year</label><input id="em-y" name="enrolmentYear" className="input mono" type="number" min="1950" max="2100" value={enrolment.year} onChange={(e) => setEnrolment((x) => ({ ...x, year: e.target.value.trim() }))} /></div>
        <div className="field"><label htmlFor="em-s">Member since</label><DateInput id="em-s" name="memberSince" defaultValue={m.memberSinceDate ?? ''} min="1950-01-01" max={iso(today())} /></div>
        <div className="field span-2"><label htmlFor="em-fn">Father’s / husband’s name</label><input id="em-fn" name="fatherName" className="input" maxLength={120} defaultValue={m.fatherName ?? ''} /></div>
        <div className="field"><label htmlFor="em-dob">Date of birth</label><DateInput id="em-dob" name="dateOfBirth" defaultValue={m.dateOfBirth ?? ''} min="1920-01-01" max={iso(today())} /></div>
        <div className="field"><label htmlFor="em-m">Mobile</label><input id="em-m" name="mobile" className="input" type="tel" defaultValue={m.phone ?? ''} required /></div>
        <div className="field span-2"><label htmlFor="em-em">Email</label><input id="em-em" name="email" className="input" type="email" defaultValue={m.email ?? ''} /></div>
        <div className="field"><label htmlFor="em-c">Chamber</label><input id="em-c" name="chamber" className="input" defaultValue={m.chamberNo ?? ''} /></div>
        <div className="field"><label htmlFor="em-b">Blood group</label><select id="em-b" name="bloodGroup" className="select" defaultValue={m.bloodGroup ?? ''}><option value="">—</option>{BLOOD_GROUPS.map((b) => <option key={b}>{b}</option>)}{m.bloodGroup && !BLOOD_GROUPS.includes(m.bloodGroup) && <option>{m.bloodGroup}</option>}</select></div>
        <div className="field span-2"><label htmlFor="em-f">Practice focus</label><input id="em-f" name="focus" className="input" defaultValue={m.focus ?? ''} /></div>
        <div className="field span-2"><label htmlFor="em-r">Residence</label><input id="em-r" name="residence" className="input" defaultValue={m.residence ?? ''} /></div>
        <div className="field span-2"><label htmlFor="em-ad">Office address</label><input id="em-ad" name="address" className="input" defaultValue={m.address ?? ''} /></div>
        <label className="check span-2"><input type="checkbox" name="lifeMember" defaultChecked={m.lifeMember} /> Life member (no monthly subscription)</label>
        <label className="check span-2"><input type="checkbox" name="afterRetirement" defaultChecked={m.afterRetirement} /> Joined the Bar after retirement (pays the After retirement fees)</label>
        <label className="check span-2"><input type="checkbox" name="showInDirectory" defaultChecked={m.showInDirectory} /> Show in the e-Directory</label>
      </form>
    </Drawer>
  );
}

export function RecordPayment({ m, plans: all, onClose, onSaved }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const plans = m.feeCategory ? plansFor(all, m.feeCategory) : all; // the member's own fee category
  const [planId, setPlanId] = useState(null);
  const plan = plans?.find((p) => p.id === planId) ?? plans?.[0];
  const toPay = useApi(`/admin/subscriptions/record/${m.id}`); // the months that can be paid for
  const [chosen, setChosen] = useState(null); // the months chosen; null: all that are due
  const months = plan?.period === 'month' ? toPay.data?.months : null;
  const range = months && (chosen ?? monthsDue(months));
  const ready = plan && (plan.period === 'year' || range);
  const save = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    setBusy(true);
    try {
      const p = await api.post('/admin/subscriptions/record', { ...f, ...range, userId: m.id });
      toast(`Payment of ${inr(p.amount)} recorded — receipt ${p.receiptNo}, ${p.period}.`);
      onSaved();
    } catch (err) {
      toast.error(err);
      if (err.status === 409) { setChosen(null); toPay.reload(); } // these months were paid meanwhile
    } finally { setBusy(false); }
  };
  return (
    <Drawer title="Record cash payment" subtitle="For payments received at the Bar office counter" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--primary" form="cash-form" type="submit" disabled={busy || !ready}><Save /> Save payment{range && ` of ${inr(plan.amount * countMonths(range.from, range.to))}`}</button></>}>
      <form id="cash-form" className="form-grid" onSubmit={save}>
        <div className="field span-2"><label htmlFor="cp-p">Plan</label>
          <select id="cp-p" name="planId" className="select" required value={plan?.id ?? ''} onChange={(e) => setPlanId(e.target.value)}>{(plans ?? []).map((p) => <option key={p.id} value={p.id}>{p.name} · {inr(p.amount)} / {p.period}</option>)}</select>
          <span className="field__hint">{m.feeCategoryLabel && `${m.feeCategoryLabel} fees. `}{plan?.period === 'year' && `Covers the next unpaid ${m.paidUntil ? `year after ${fmtDate(m.paidUntil)}` : 'year from this month'}.`}{plan?.period === 'month' && (m.paidUntil ? `Paid until ${fmtDate(m.paidUntil)}.` : 'Nothing paid yet.')}</span>
        </div>
        {plan?.period === 'month' && <div className="span-2"><Async state={toPay}>{() => <MonthsPicker id="cp" months={months} fee={plan.amount} {...range} onChange={setChosen} />}</Async></div>}
        <div className="field"><label htmlFor="cp-m">Mode</label><select id="cp-m" name="method" className="select"><option value="CASH">Cash</option><option value="CHEQUE">Cheque</option><option value="BANK_TRANSFER">Bank transfer</option><option value="UPI">UPI (at counter)</option></select></div>
        <div className="field"><label htmlFor="cp-d">Date received</label><input id="cp-d" name="date" className="input" type="date" defaultValue={iso(today())} max={iso(today())} /></div>
        <div className="field span-2"><label htmlFor="cp-r">Cheque / reference no.</label><input id="cp-r" name="reference" className="input mono" /></div>
        <div className="field span-2"><label htmlFor="cp-n">Note</label><input id="cp-n" name="note" className="input" /></div>
      </form>
    </Drawer>
  );
}

// ── The member's e-Diary cases: read-only, for admins with 'cases.view'. The API never sends the private notes. ──
const CASE_TABS = ['All', 'Active', 'Adjourned', 'Reserved', 'Disposed'];
const CASES_PER_PAGE = 10;

function MemberCases({ m }) {
  const [tab, setTab] = useState('All');
  const [search, setSearch] = useState(''); // as typed
  const [dq, setDq] = useState(''); // searched for, once typing pauses
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(null);
  const q = useApi(`/admin/members/${m.id}/cases${qs({ status: tab === 'All' ? '' : tab, q: dq, page, pageSize: CASES_PER_PAGE })}`);

  // Search as you type, without a request per keystroke; a new search starts on page 1.
  useEffect(() => {
    const v = search.trim();
    if (v === dq) return undefined;
    const t = setTimeout(() => { setDq(v); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search, dq]);

  const d = q.data;
  const list = d?.items || [];
  const counts = d?.counts || {};
  // Page details from the API (if an older server leaves them out: just the rows shown).
  const total = d?.total ?? list.length;
  const pageNo = d?.page ?? 1;
  const pages = d?.pages ?? 1;
  const first = (pageNo - 1) * (d?.pageSize ?? CASES_PER_PAGE) + 1;

  return (
    <div className="card">
      <div className="card__head"><h3>e-Diary cases</h3><span className="muted" style={{ fontSize: 'var(--fs-sm)' }}>Read-only · private notes are not shown</span></div>
      {q.error && !d ? <ErrorState error={q.error} onRetry={q.reload} />
        : !d ? <Loading />
          : !counts.All ? <div className="empty">{adv(m.name)} hasn’t added any cases to the e-Diary yet.</div>
            : (
              <>
                <div className="tabs" role="tablist" style={{ padding: '0 12px' }}>
                  {CASE_TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setPage(1); }}>{t}<span className="count">{counts[t] ?? 0}</span></button>)}
                </div>
                {counts.All > 5 && (
                  <div className="toolbar" style={{ padding: 16, borderBottom: '1px solid var(--line)' }}>
                    <div className="input-icon grow"><Search /><input className="input input--sm" placeholder="Search title, case no., court" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search cases" /></div>
                  </div>
                )}
                <div className="table-wrap">
                  <table className="table table--stack">
                    <thead><tr><th>Pr. date</th><th>Court</th><th>Case title</th><th>Status</th><th>Next date</th></tr></thead>
                    <tbody>
                      {list.map((c) => (
                        <tr key={c.id}>
                          <td data-label="Pr. date" className="mono">{c.prDate ? fmtDate(c.prDate) : '—'}</td>
                          <td data-label="Court">{c.court}</td>
                          <td data-label="">
                            <button type="button" className="row-link" onClick={() => setOpenId(c.id)}>{c.title}</button>
                            <span className="sub"><span className="mono">{c.caseNo}</span>{c.type && ` · ${c.type}`}{c.client && ` · for ${c.client}`}</span>
                          </td>
                          <td data-label="Status"><StatusBadge status={c.status} />{c.stage && <span className="sub">{c.stage}</span>}</td>
                          <td data-label="Next date">
                            {c.nextDate
                              ? <><span className="mono strong" style={{ color: daysFrom(c.nextDate) === 0 ? 'var(--sandstone)' : undefined }}>{fmtDate(c.nextDate)}</span><span className="sub">{relative(c.nextDate)}</span></>
                              : <span className="muted">—</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!list.length && <div className="empty">{dq ? 'No cases match this search.' : 'No cases here.'}</div>}
                </div>
                <div className="pagination">
                  <span>{q.loading ? 'Loading…' : list.length ? `Showing ${first}–${first + list.length - 1} of ${total} cases` : `${total ? `Nothing on this page · ${total} cases` : 'No cases'}`}</span>
                  {pages > 1 && (
                    <div className="pages">
                      {Array.from({ length: pages }, (_, i) => i + 1)
                        .filter((n) => n === 1 || n === pages || Math.abs(n - pageNo) <= 2)
                        .map((n) => <button key={n} aria-current={pageNo === n ? 'page' : undefined} aria-label={`Page ${n}`} onClick={() => setPage(n)}>{n}</button>)}
                    </div>
                  )}
                </div>
              </>
            )}
      {openId && <MemberCaseDrawer memberId={m.id} caseId={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}

/** One case with its hearing history, read-only. */
function MemberCaseDrawer({ memberId, caseId, onClose }) {
  const q = useApi(`/admin/members/${memberId}/cases/${caseId}`);
  const c = q.data;
  return (
    <Drawer title={c ? c.title : 'Case'} subtitle={c ? `${c.caseNo} · read-only` : undefined} onClose={onClose}
      footer={<button className="btn" onClick={onClose}>Close</button>}>
      {q.error && !c ? <ErrorState error={q.error} onRetry={q.reload} /> : !c ? <Loading /> : (
        <>
          <dl className="kv" style={{ gridTemplateColumns: '110px 1fr' }}>
            <dt>Court</dt><dd>{c.court}</dd>
            <dt>Case type</dt><dd>{c.type || '—'}</dd>
            <dt>Appearing for</dt><dd>{c.client || '—'}</dd>
            <dt>Status</dt><dd><StatusBadge status={c.status} /></dd>
            <dt>Pr. date</dt><dd className="mono">{c.prDate ? fmtDate(c.prDate) : '—'}</dd>
            <dt>Next date</dt><dd className="mono">{c.nextDate ? `${fmtDate(c.nextDate)}${daysFrom(c.nextDate) < 7 ? ` · ${relative(c.nextDate)}` : ''}` : '—'}</dd>
            <dt>Stage</dt><dd>{c.stage || '—'}</dd>
          </dl>
          <hr className="divider" />
          <h4 style={{ margin: '0 0 12px' }}>Hearing history</h4>
          <ol className="timeline">
            {c.nextDate && <li className="is-next"><time>{fmtDate(c.nextDate)} · upcoming</time><strong>{c.stage || 'Next hearing'}</strong><p>Listed before {c.court}.</p></li>}
            {c.history.map((h, i) => (
              <li key={h.id} className={i === 0 ? 'is-latest' : undefined}><time>{fmtDate(h.date)}</time><strong>{h.purpose || 'Hearing'}</strong><p>{h.proceedings || '—'}</p></li>
            ))}
          </ol>
          {!c.nextDate && !c.history.length && <div className="empty">No hearings recorded yet.</div>}
          <p className="muted" style={{ fontSize: 'var(--fs-xs)', margin: '16px 0 0' }}>The advocate’s private notes are not shown.</p>
        </>
      )}
    </Drawer>
  );
}

/**
 * "Delete member": archives the member (see backend POST /admin/members/:id/archive). Their payments
 * and e-Diary are kept and they can be restored from the Deleted tab. Confirmed by typing the enrolment no.
 */
function DeleteMemberModal({ m, onClose, onDeleted }) {
  const toast = useToast();
  const expected = m.enrolmentNo || m.mobile || m.name;
  const [typed, setTyped] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const matches = typed.trim().toUpperCase() === expected.toUpperCase();

  const submit = async (e) => {
    e.preventDefault();
    if (!matches) { setError(`Type ${expected} to confirm.`); return; }
    setBusy(true);
    try {
      await api.post(`/admin/members/${m.id}/archive`, { confirm: typed, reason: reason.trim() || undefined });
      onDeleted();
    } catch (err) {
      const d = Array.isArray(err.details) ? err.details.find((x) => x.field === 'confirm') : null;
      if (d) setError(d.message); else toast.error(err);
    } finally { setBusy(false); }
  };

  return (
    <Modal
      title={`Delete ${adv(m.name)}?`}
      subtitle={m.enrolment || undefined}
      onClose={onClose}
      footer={<><button className="btn" onClick={onClose} disabled={busy}>Cancel</button><button className="btn btn--danger" form="delete-member" type="submit" disabled={busy || !matches}><Trash2 /> {busy ? 'Deleting…' : 'Delete member'}</button></>}
    >
      <form id="delete-member" onSubmit={submit} noValidate style={{ display: 'grid', gap: 16 }}>
        <p style={{ margin: 0 }}>They’ll be removed from the Members list, the e-Directory, reports and WhatsApp lists, and won’t be able to sign in.</p>
        <div className="note note--info" style={{ margin: 0 }}><Info /><span>Nothing is erased: their payments, receipts and e-Diary are kept, and you can restore them from the <b>Deleted</b> tab on Members.</span></div>
        <div className="field">
          <label htmlFor="dm-reason">Reason (optional)</label>
          <input id="dm-reason" className="input" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Duplicate entry, left the Bar" />
        </div>
        <div className="field">
          <label htmlFor="dm-confirm">Type <span className="mono strong">{expected}</span> to confirm</label>
          <input id="dm-confirm" className="input mono" autoComplete="off" value={typed} onChange={(e) => { setTyped(e.target.value); setError(''); }}
            aria-invalid={error ? true : undefined} aria-describedby={error ? 'dm-err' : undefined} />
          {error && <span id="dm-err" className="field__error">{error}</span>}
        </div>
      </form>
    </Modal>
  );
}

/** The member's photo with buttons to upload, change or remove it. */
function MemberPhoto({ m, onChange }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const run = async (request, done) => {
    setBusy(true);
    try { await request(); toast(done); onChange(); } catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  const choose = (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // so the same file can be chosen again
    if (!file) return;
    const problem = photoProblem(file);
    if (problem) { toast.error(problem); return; }
    run(() => api.post(`/admin/members/${m.id}/photo`, formData({ photo: file })), m.photo ? 'Photo changed.' : 'Photo uploaded.');
  };
  const remove = async () => {
    if (!(await confirm({ message: `Remove the photo of ${adv(m.name)}?`, confirmLabel: 'Remove photo', danger: true }))) return;
    run(() => api.del(`/admin/members/${m.id}/photo`), 'Photo removed.');
  };
  return (
    <div className="member-photo">
      <PersonPhoto name={m.name} photo={m.photo} className="member-hero__photo" />
      <input ref={input} type="file" accept={PHOTO_ACCEPT} hidden onChange={choose} />
      <button type="button" className="btn btn--sm" disabled={busy} onClick={() => input.current?.click()} title="JPG, PNG or WebP, up to 8 MB"><Camera /> {busy ? 'Saving…' : m.photo ? 'Change photo' : 'Upload photo'}</button>
      {m.photo && <button type="button" className="link-btn" disabled={busy} onClick={remove}>Remove photo</button>}
    </div>
  );
}

const dateTime = (at) => `${fmtDate(at.slice(0, 10))}, ${at.slice(11)}`; // '2026-12-10 10:41' → 10 Dec 2026, 10:41
const byAt = (name, at) => [name, at && dateTime(at)].filter(Boolean).join(' · ');

/** One titled part of the Details card. rows: [label, value]; a falsy row is left out, an empty value shows as "—". */
function DetailGroup({ title, rows }) {
  return (
    <section className="detail-group">
      <h4>{title}</h4>
      <dl className="kv">
        {rows.filter(Boolean).map(([label, value]) => <Fragment key={label}><dt>{label}</dt><dd>{value || '—'}</dd></Fragment>)}
      </dl>
    </section>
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
  const [idCard, setIdCard] = useState(false);
  const [form, setForm] = useState(false); // the BAR membership form
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();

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
  const restore = async () => {
    const as = m.archived.restoresAs;
    if (!(await confirm({ message: `Restore ${adv(m.name)}? They'll be back on the Members pages as ${as}${as === 'Active' ? ' and can sign in again' : ''}.`, confirmLabel: 'Restore member' }))) return;
    setBusy(true);
    try {
      await api.post(`/admin/members/${m.id}/restore`);
      toast(`${adv(m.name)} restored.`);
      q.reload();
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  const deleted = m.status === 'ARCHIVED';
  const registering = isRegistering(m.status);
  const myTurn = m.stage === 'payment' ? canReceivePayment(can) : Boolean(STAGE_PERMISSION[m.stage] && can(STAGE_PERMISSION[m.stage])); // the buttons are on the Registration card
  const canSuspend = can('members.approve') && (m.status === 'APPROVED' || m.status === 'SUSPENDED');
  const canDelete = can('members.delete') && m.role === 'ADVOCATE' && !deleted;
  const viewDoc = async () => { try { await openFile(`/admin/members/${m.id}/document`); } catch (err) { toast.error(err); } };
  const waNumber = (m.mobile || '').replace(/\D/g, '');

  return (
    <>
      <Link to="/admin/members" className="link-arrow" style={{ color: 'var(--muted)', marginBottom: 18 }}><ArrowLeft /> All members</Link>
      <div className="member-hero card">
        {can('members.edit') && !deleted ? <MemberPhoto m={m} onChange={q.reload} /> : <PersonPhoto name={m.name} photo={m.photo} className="member-hero__photo" />}
        <div className="member-hero__info">
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="mono muted">{[m.barMemberId ?? m.referenceNo, m.enrolment].filter(Boolean).join(' · ')}</span>
            {m.status === 'APPROVED' ? <StatusBadge status="Approved" /> : <span className={`badge badge--${registering ? 'warn' : 'bad'}`}>{m.statusLabel}</span>}
            {m.status === 'APPROVED' && !m.lifeMember && <StatusBadge status={m.duesPending ? 'Dues pending' : 'Paid'} />}
            {m.lifeMember && <span className="badge badge--gold">Life member</span>}
            {m.afterRetirement && <span className="badge badge--plain badge--ink" title="Pays the After retirement subscription fees">After retirement</span>}
          </div>
          <h1>{adv(m.name)}</h1>
          <p className="muted" style={{ margin: 0 }}>{[m.area, m.chamber, m.memberSince && `Member since ${m.memberSince}`].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="toolbar member-hero__actions">
          {m.status === 'APPROVED' && <button className="btn" onClick={() => setIdCard(true)}><Printer /> ID card</button>}
          {!registering && !deleted && m.enrolment && <button className="btn" onClick={() => setForm(true)}><FileText /> Membership form</button>}
          {can('members.edit') && !deleted && <button className="btn" onClick={resetPassword} disabled={busy}><KeyRound /> Reset password</button>}
          {waNumber && <a className="btn btn--whatsapp" href={`https://wa.me/${waNumber}`} target="_blank" rel="noreferrer"><MessageCircle /> Message</a>}
          {can('members.edit') && !deleted && <button className="btn btn--primary" onClick={() => setEditing(true)}><Pencil /> Edit</button>}
        </div>
      </div>

      {deleted && (
        <div className="note" style={{ marginTop: 20, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <span><b>Deleted</b> on {fmtDate(m.archived.at.slice(0, 10))} at {m.archived.at.slice(11)}{m.archived.by ? ` by ${m.archived.by}` : ''}{m.archived.reason ? ` — ${m.archived.reason}` : ''}. Hidden from the Members pages, e-Directory and reports, and can’t sign in. Payments and e-Diary are kept.</span>
          {can('members.delete') && <button className="btn" onClick={restore} disabled={busy}><RotateCcw /> Restore member</button>}
        </div>
      )}

      <div className="split" style={{ marginTop: 20 }}>
        <div className="grid">
          {m.registration && <RegistrationCard m={m} onChange={q.reload} myTurn={myTurn} canResend={['members.edit', 'members.recommend', 'members.verifyPayment', 'members.approve'].some(can)} />}
          {(registering || m.documents.some((d) => d.uploaded)) && <DocumentsCard m={m} />}
          {!registering && <SubscriptionCard m={m} plans={plans.data} onChange={q.reload} canVerify={can('members.verifyPayment') && !deleted} canRecord={can('subscriptions.record') && !deleted} onRecord={() => setCash(true)} />}
          {can('cases.view') && <MemberCases m={m} />}
          <div className="card">
            <div className="card__head"><h3>Activity</h3></div>
            <div className="card__pad">
              <ol className="timeline">
                {m.activity.map((a, i) => (
                  <li key={`${a.at}${i}`} className={i === 0 ? 'is-latest' : undefined}><time>{fmtDate(a.at.slice(0, 10))} · {a.at.slice(11)}</time><strong>{a.action}</strong><p>{a.detail}{a.user && a.user !== m.name ? ` — by ${a.user}` : ''}</p></li>
                ))}
                {m.approvedAt && <li><time>{fmtDate(m.approvedAt.slice(0, 10))}</time><strong>{registering ? 'Registration approved' : 'Membership approved'}</strong><p>{m.recommendedBy ? `Approved by ${m.recommendedBy} (Secretary’s step). ` : ''}{m.approvedBy ? `President’s approval by ${m.approvedBy}.` : ''}</p></li>}
                {m.memberSinceDate && <li><time>{fmtDate(m.memberSinceDate)}</time><strong>Joined the Association</strong></li>}
                {!m.activity.length && !m.approvedAt && !m.memberSinceDate && <li><strong>No activity recorded yet.</strong></li>}
              </ol>
            </div>
          </div>
        </div>
        <div className="card">
          <div className="card__head"><h3>Details</h3></div>
          <div className="card__pad">
            <DetailGroup title="Contact" rows={[
              ['Mobile', m.phone && <span className="mono">{m.phone}</span>],
              ['Email', m.email],
              ['Chamber', m.chamber],
              ['Office address', m.address],
              ['Residence', m.residence],
            ]} />
            <DetailGroup title="Personal and practice" rows={[
              ['Full name', adv(m.name)],
              ['Father’s / husband’s name', m.fatherName],
              ['Date of birth', m.dateOfBirth && fmtDate(m.dateOfBirth)],
              ['Blood group', m.bloodGroup],
              ['Practice area', m.area],
              ['Practice focus', m.focus],
              ['Languages', m.languages?.join(', ')],
            ]} />
            <DetailGroup title="Enrolment" rows={[
              ['Enrolment no.', m.enrolment && <span className="mono">{m.enrolment}</span>],
              ['Enrolled', m.enrolledYear && `${m.enrolledYear} · ${m.experience} yrs`],
              ['Document', m.hasDocument ? <a href="#doc" className="file-link" onClick={(e) => { e.preventDefault(); viewDoc(); }}><FileText size={14} /> Enrolment certificate</a> : <span className="muted">Not uploaded</span>],
            ]} />
            <DetailGroup title="Membership" rows={[
              ['BAR ID', m.barMemberId ? <span className="mono">{m.barMemberId}</span> : registering && <span className="muted">Given when the payment is confirmed</span>],
              m.referenceNo && ['Reference no.', <span className="mono">{m.referenceNo}</span>],
              ['Status', m.statusLabel],
              ['Membership', <><TypeBadge type={m.membership?.type} /> <span className="muted">{m.memberSinceDate ? `since ${fmtDate(m.memberSinceDate)}` : registering ? 'starts when the payment is confirmed' : 'Member-since date not set'}{m.membership?.type === 'Provisional' && m.membership.regularFrom ? ` · Regular from ${fmtDate(m.membership.regularFrom)}` : ''}</span></>],
              ['Fee category', m.lifeMember ? 'None (life member)' : m.feeCategoryLabel],
              ['Life member', m.lifeMember ? 'Yes' : 'No'],
              ['After retirement', m.afterRetirement ? 'Yes' : 'No'],
              ['Secretary approval', byAt(m.recommendedBy, m.recommendedAt)],
              ['President approval', byAt(m.approvedBy, m.approvedAt)],
              m.rejectionReason && ['Rejected', m.rejectionReason],
            ]} />
            <DetailGroup title="Account" rows={[
              m.role !== 'ADVOCATE' && ['Role', m.roleLabel],
              m.username && ['Admin login', <span className="mono">{m.username}</span>],
              ['Last sign-in', m.lastLogin ? dateTime(m.lastLogin) : 'Never'],
              ['Record added', m.submitted && dateTime(m.submitted)],
              ['e-Directory', m.showInDirectory ? <span className="badge badge--ok">Listed</span> : <span className="badge badge--ink">Hidden</span>],
              ['e-Diary', `${m.caseCount} case${m.caseCount === 1 ? '' : 's'}`],
            ]} />
            {(canSuspend || canDelete) && (
              <>
                <hr className="divider" />
                <div style={{ display: 'grid', gap: 8 }}>
                  {canSuspend && (m.status === 'APPROVED'
                    ? <button className="btn btn--ghost btn--block" style={{ color: 'var(--bad)' }} disabled={busy} onClick={() => setStatus('SUSPENDED')}><Ban /> Suspend membership</button>
                    : <button className="btn btn--ghost btn--block" disabled={busy} onClick={() => setStatus('APPROVED')}><RotateCcw /> Reactivate membership</button>)}
                  {canDelete && <button className="btn btn--ghost btn--block" style={{ color: 'var(--bad)' }} disabled={busy} onClick={() => setDeleting(true)}><Trash2 /> Delete member</button>}
                </div>
              </>
            )}
            {registering && !myTurn && (
              <><hr className="divider" /><p className="muted" style={{ margin: 0 }}>{m.statusLabel}. Approve or reject it from <Link to="/admin/members">New registrations</Link>.</p></>
            )}
          </div>
        </div>
      </div>

      {editing && <EditDrawer m={m} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); q.reload(); }} />}
      {cash && <RecordPayment m={m} plans={plans.data} onClose={() => setCash(false)} onSaved={() => { setCash(false); q.reload(); }} />}
      {idCard && <IdCardModal m={m} onClose={() => setIdCard(false)} />}
      {form && <MembershipFormModal m={m} onClose={() => setForm(false)} />}
      {deleting && <DeleteMemberModal m={m} onClose={() => setDeleting(false)} onDeleted={() => { toast(`${adv(m.name)} deleted. You can restore them from the Deleted tab on Members.`); nav('/admin/members'); }} />}
      {temp && <TempPasswordModal who={`${adv(m.name)} · signs in with ${m.enrolment || m.phone}`} password={temp} onClose={() => setTemp(null)} />}
    </>
  );
}
