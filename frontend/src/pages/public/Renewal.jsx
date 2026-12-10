// The renewal form on the Online Payment page (/online-payment): an existing member whose membership has
// expired finds their record, chooses a plan, pays, and sends the payment details and receipt to the
// Treasurer (backend services/renewal.js). No sign-in, so the mobile number and email come partly hidden.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { CircleCheck, Hourglass, Info, Landmark, Lock, QrCode, Search, Send, Smartphone } from 'lucide-react';
import { api, formData } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { fmtDate, inr } from '../../lib/dates';
import { adv } from '../../lib/format';
import { useToast } from '../../components/ui';
import Recaptcha from '../../components/Recaptcha';
import SlipField, { slipProblem } from '../../components/SlipField';
import UpiQr from '../../components/UpiQr';

const STATUS = {
  EXPIRED: ['bad', 'Membership expired'],
  NEVER_PAID: ['warn', 'No subscription paid'],
  ACTIVE: ['ok', 'Active membership'],
  LIFE: ['ok', 'Life member'],
};
/** The Bar office's reason, ending in one full stop. */
const sentence = (s) => (/[.!?]$/.test(s) ? s : `${s}.`);

const TICK_CAPTCHA = 'Please tick “I’m not a robot” first.';

function SearchCard({ onFound }) {
  const { user } = useAuth();
  const [q, setQ] = useState(user?.enrolment ?? '');
  const [captcha, setCaptcha] = useState(null);
  const [resetKey, setResetKey] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (q.trim().length < 3) { setError('Enter your enrolment number, Bar member ID or mobile number.'); return; }
    if (!captcha) { setError(TICK_CAPTCHA); return; }
    setError('');
    setBusy(true);
    try {
      onFound(await api.post('/renewals/search', { q: q.trim(), recaptchaToken: captcha }));
    } catch (err) {
      setError(err.details?.[0]?.message ?? err.message);
      setResetKey((k) => k + 1); // each captcha works once
      setBusy(false);
    }
  };

  return (
    <form className="card renew__search" onSubmit={submit} noValidate>
      <h3>Find your membership</h3>
      <div className="field">
        <label htmlFor="rn-q">Enrolment number, Bar member ID or mobile number</label>
        <div className="input-icon"><Search />
          <input id="rn-q" className="input" value={q} maxLength={40} autoComplete="off" spellCheck={false} placeholder="e.g. PH/1234/2015"
            aria-invalid={error ? true : undefined} aria-describedby={error ? 'rn-q-err' : 'rn-q-hint'} onChange={(e) => { setQ(e.target.value); setError(''); }} />
        </div>
        <span id="rn-q-hint" className="field__hint">Bar member ID looks like BAM/0157. For the mobile number, enter the 10 digits registered with the Bar.</span>
      </div>
      <Recaptcha onChange={(t) => { setCaptcha(t); if (t) setError((e) => (e === TICK_CAPTCHA ? '' : e)); }} resetKey={resetKey} />
      {error && <div id="rn-q-err" className="note" role="alert"><Info /><span>{error}</span></div>}
      <button className="btn btn--primary btn--lg" type="submit" disabled={busy}><Search /> {busy ? 'Searching…' : 'Search'}</button>
    </form>
  );
}

/** Who was found, their last plan and the subscriptions they paid before. */
function MemberCard({ page, onAgain }) {
  const { member: m, lastPlan, history } = page;
  const [tone, label] = STATUS[page.status];
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); heading.current?.scrollIntoView({ block: 'center' }); }, []);
  return (
    <div className="card renew__member">
      <div className="renew__head">
        <h3 ref={heading} tabIndex={-1}>{adv(m.name)}</h3>
        <span className={`badge badge--${tone}`}>{label}</span>
        <button type="button" className="btn btn--sm" onClick={onAgain}><Search /> Search again</button>
      </div>
      <dl className="renew__facts">
        <div><dt>Enrolment number</dt><dd className="mono">{m.enrolment}</dd></div>
        <div><dt>Bar member ID</dt><dd className="mono">{m.barMemberId ?? '—'}</dd></div>
        <div><dt>Mobile number</dt><dd>{m.mobile ?? '—'}</dd></div>
        <div><dt>Email address</dt><dd>{m.email ?? '—'}</dd></div>
        <div><dt>Previous plan</dt><dd>{lastPlan ? lastPlan.name ?? lastPlan.period : 'None'}</dd></div>
        <div><dt>{page.status === 'EXPIRED' ? 'Expired on' : 'Valid until'}</dt><dd>{page.status === 'LIFE' ? 'For life' : fmtDate(page.validUntil)}</dd></div>
      </dl>
      <p className="renew__private"><Lock /> Part of the mobile number and email is hidden, because anyone can open this page.</p>
      {history.length > 0 && (
        <>
          <h4>Previous subscriptions</h4>
          <div className="table-wrap">
            <table className="table table--stack">
              <thead><tr><th>Period</th><th>Plan</th><th>Paid on</th><th className="right">Amount</th></tr></thead>
              <tbody>
                {history.map((h, i) => (
                  <tr key={i}>
                    <td data-label="Period" className="strong">{h.period}</td>
                    <td data-label="Plan">{h.plan ?? '—'}</td>
                    <td data-label="Paid on">{fmtDate(h.paidOn)}{h.method && <span className="sub">{h.method}</span>}</td>
                    <td data-label="Amount" className="right mono">{inr(h.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

/** Nothing to pay here now: waiting for the Treasurer, not expired yet, or a life member. */
function NothingToPay({ page }) {
  const { waiting, status } = page;
  const [Icon, title, text] = waiting
    ? [Hourglass, 'Payment submitted, pending verification', `We received ${inr(waiting.amount)} for ${waiting.period}. The Treasurer will check the payment, and we will email the result to ${page.member.email ?? 'you'}.`]
    : status === 'LIFE'
      ? [CircleCheck, 'Life membership', 'This is a life membership, so there is nothing to renew.']
      : [CircleCheck, `Valid until ${fmtDate(page.validUntil)}`, 'This membership has not expired, so there is nothing to renew yet. To pay ahead, sign in to your e-Diary.'];
  return (
    <div className="card regstatus" role="status">
      <Icon className="regstatus__icon" aria-hidden="true" />
      <div>
        <h3>{title}</h3>
        <p>{text}</p>
        {!waiting && status === 'ACTIVE' && <Link className="btn" to="/diary/payments"><Lock /> Pay ahead from your e-Diary</Link>}
      </div>
    </div>
  );
}

function BankDetails({ bank, amount }) {
  return (
    <dl className="kv renew__bank">
      <dt>Account name</dt><dd>{bank.accountName}</dd>
      <dt>Account no.</dt><dd className="mono">{bank.accountNo}</dd>
      <dt>IFSC</dt><dd className="mono">{bank.ifsc}</dd>
      <dt>Bank</dt><dd>{bank.bankName}</dd>
      <dt>Amount</dt><dd className="strong">{inr(amount)}</dd>
    </dl>
  );
}

/** The monthly plan can be offered more than once: for one month, and for the months that are due. */
const keyOf = (p) => `${p.id}-${p.months}`;

/** Choose a plan → pay → send the payment details with the receipt. */
function RenewCard({ page, card, onSent, onAgain }) {
  const toast = useToast();
  const { plans, methods } = page;
  const [planKey, setPlanKey] = useState(plans.length === 1 ? keyOf(plans[0]) : null);
  const [method, setMethod] = useState(methods.upi ? 'UPI' : 'BANK_TRANSFER');
  const [file, setFile] = useState(null);
  const [reference, setReference] = useState('');
  const [errors, setErrors] = useState({}); // { slip, reference }
  const [error, setError] = useState(null); // { message, again }: again = this page is too old, search again
  const [busy, setBusy] = useState(false);
  const plan = plans.find((p) => keyOf(p) === planKey);
  const clear = (k) => setErrors((x) => ({ ...x, [k]: undefined }));

  const submit = async (e) => {
    e.preventDefault();
    const ref = reference.replace(/\s+/g, '');
    const errs = {};
    if (!/^[A-Za-z0-9]{8,30}$/.test(ref)) errs.reference = 'Enter the UTR / reference number shown for your payment.';
    if (slipProblem(file)) errs.slip = slipProblem(file);
    setErrors(errs);
    setError(null);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const next = await api.post(`/renewals/${page.token}/payment`, formData({ planId: plan.id, months: plan.months, method, reference: ref, slip: file }));
      toast('Payment details sent. The Treasurer will verify the payment.');
      onSent(next);
    } catch (err) {
      const details = Array.isArray(err.details) ? err.details.filter((d) => ['slip', 'reference'].includes(d?.field)) : [];
      if (details.length) setErrors(Object.fromEntries(details.map((d) => [d.field, d.message])));
      else setError({ message: err.message, again: [404, 409, 410].includes(err.status) });
      setBusy(false);
    }
  };

  if (!plans.length || (!methods.upi && !methods.bank)) {
    return <div className="note"><Info /><span>Online renewal is not available right now. Please pay at the Bar office.</span></div>;
  }
  return (
    <div className="card regpay renew__pay">
      {page.rejected && (
        <div className="note" role="alert"><Info /><span><b>Your last payment of {inr(page.rejected.amount)} could not be verified{page.rejected.reason ? ':' : '.'}</b> {page.rejected.reason && sentence(page.rejected.reason)} If you have already paid, choose the same plan and send a clear receipt again. If not, pay now.</span></div>
      )}
      <section>
        <h3 id="rn-plan">1. Choose a renewal plan</h3>
        <p className="renew__hint">Plans for your fee category: {page.category}.</p>
        <div className={`plan-grid${plans.length === 3 ? ' plan-grid--3' : ''}`} role="group" aria-labelledby="rn-plan">
          {plans.map((p) => (
            <button type="button" key={keyOf(p)} className="plan" aria-pressed={planKey === keyOf(p)} onClick={() => setPlanKey(keyOf(p))}>
              {p.featured && <span className="badge badge--sandstone badge--plain">Best value</span>}
              <span className="plan__name">{p.name}</span>
              <span className="plan__price">{inr(p.amount)}<small>{p.months > 1 ? ` = ${p.months} × ${inr(p.each)}` : ` / ${p.period}`}</small></span>
              <span className="plan__note">{p.renews}</span>
              <span className="plan__note">Renews until {fmtDate(p.renewsUntil)}</span>
            </button>
          ))}
        </div>
      </section>
      {plan && (
        <div className="regpay__grid">
          <section>
            <h3>2. Pay {inr(plan.amount)}</h3>
            {methods.upi && methods.bank && (
              <div className="pay-methods renew__methods" role="group" aria-label="How do you want to pay?">
                <button type="button" className="pay-method" aria-pressed={method === 'UPI'} onClick={() => setMethod('UPI')}><QrCode /> QR code (UPI)</button>
                <button type="button" className="pay-method" aria-pressed={method === 'BANK_TRANSFER'} onClick={() => setMethod('BANK_TRANSFER')}><Landmark /> Bank transfer</button>
              </div>
            )}
            {method === 'UPI' ? (
              <>
                <UpiQr link={plan.upiLink} upiId={methods.upi.upiId} amount={plan.amount} />
                <p className="renew__hint">Pays to {methods.upi.payeeName}.</p>
                <a className="btn btn--sm regpay__app" href={plan.upiLink}><Smartphone /> Open UPI app (on this phone)</a>
              </>
            ) : (
              <>
                <BankDetails bank={methods.bank} amount={plan.amount} />
                <p className="renew__hint">Send by NEFT, IMPS or RTGS. Write your enrolment number in the remarks.</p>
              </>
            )}
            {card && <p className="renew__hint">To pay by card or netbanking, <Link to="/diary/payments">sign in to your e-Diary</Link>.</p>}
          </section>
          <form onSubmit={submit} noValidate>
            <h3>3. Send your payment details</h3>
            <div className="field">
              <label htmlFor="rn-ref">{method === 'UPI' ? 'UTR / UPI reference no.' : 'UTR / bank reference no.'}</label>
              <input id="rn-ref" className="input mono" value={reference} maxLength={40} autoComplete="off" spellCheck={false} placeholder={method === 'UPI' ? '12-digit number in your UPI app' : 'Shown in your bank’s app or SMS'}
                aria-invalid={errors.reference ? true : undefined} aria-describedby={errors.reference ? 'rn-ref-err' : undefined} onChange={(e) => { setReference(e.target.value); clear('reference'); }} />
              {errors.reference && <span id="rn-ref-err" className="field__error">{errors.reference}</span>}
            </div>
            <SlipField id="rn-slip" file={file} error={errors.slip} onChange={(f) => { setFile(f); clear('slip'); }} />
            {error && <div className="note" role="alert"><Info /><span>{error.message}{error.again && <> <button type="button" className="link-btn" onClick={onAgain}>Search again</button></>}</span></div>}
            <button className="btn btn--primary btn--lg btn--block" type="submit" disabled={busy}><Send /> {busy ? 'Sending…' : 'Submit payment details'}</button>
            <p className="renew__hint">The Treasurer checks every payment. Your membership is renewed once it is confirmed, and we email you the result.</p>
          </form>
        </div>
      )}
    </div>
  );
}

/** `card`: card and netbanking work in the e-Diary. */
export default function RenewalForm({ card }) {
  const [page, setPage] = useState(null);
  const again = () => setPage(null);
  if (!page) return <div className="renew"><SearchCard onFound={setPage} /></div>;
  return (
    <div className="renew">
      <MemberCard page={page} onAgain={again} />
      {page.canRenew ? <RenewCard page={page} card={card} onSent={setPage} onAgain={again} /> : <NothingToPay page={page} />}
    </div>
  );
}
