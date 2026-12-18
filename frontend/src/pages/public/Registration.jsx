// A new member's own registration page (/registration/:token), opened from the link in their emails or right
// after registering: where the registration is, paying the membership fee by UPI QR code, and uploading the
// payment receipt. They can't sign in until the Treasurer has confirmed the payment, so the link stands in for a session.
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Check, CircleCheck, FileText, Hourglass, Info, LogIn, Phone, Printer, Send, Smartphone } from 'lucide-react';
import { api, formData, useApi } from '../../lib/api';
import { inr } from '../../lib/dates';
import { adv } from '../../lib/format';
import { useOffice } from '../../lib/office';
import { planLabel, stepIndex, stepsFor } from '../../lib/registration';
import { Loading, PageHero, useToast } from '../../components/ui';
import FeeTable from '../../components/FeeTable';
import SlipField, { slipProblem } from '../../components/SlipField';
import UpiQr from '../../components/UpiQr';
import { MembershipFormModal } from '../../components/MembershipForm';
import MembershipFormCard from './MembershipFormCard';

/** The Bar office's reason, ending in one full stop. */
const sentence = (s) => (/[.!?]$/.test(s) ? s : `${s}.`);

/** The member sees the Secretary's and the President's approvals as one step, "Under review". */
function Steps({ reg }) {
  const own = stepsFor(reg).filter((s) => s.status !== 'RECOMMENDED');
  const at = stepIndex(reg.status === 'RECOMMENDED' ? 'PENDING' : reg.status, own);
  const steps = [{ id: 'registered', title: 'Registered' }, ...own];
  return (
    <ol className="regsteps" aria-label="Registration steps">
      {steps.map((s, i) => {
        const state = i <= at ? 'done' : i === at + 1 ? 'now' : 'todo'; // i = 0 is "Registered", so step `at` is at i = at + 1
        return (
          <li key={s.id} className={`is-${state}`} aria-current={state === 'now' ? 'step' : undefined}>
            <span className="regsteps__dot" aria-hidden="true">{state === 'done' ? <Check /> : i + 1}</span>
            <span>{s.publicTitle ?? s.title}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Pay by QR code, then upload the receipt. */
function PayCard({ token, reg, onSent }) {
  const toast = useToast();
  const [file, setFile] = useState(null);
  const [utr, setUtr] = useState('');
  const [errors, setErrors] = useState({}); // { slip, utr }
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const ref = utr.replace(/\s+/g, '');
    const errs = {};
    if (slipProblem(file)) errs.slip = slipProblem(file);
    if (ref && !/^[A-Za-z0-9]{8,30}$/.test(ref)) errs.utr = 'Enter the UTR as shown in your UPI app, or leave it empty.';
    setErrors(errs);
    setError('');
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const next = await api.post(`/registration/${token}/payment`, formData({ slip: file, utr: ref }));
      toast('Payment receipt sent. We will verify it.');
      onSent(next);
    } catch (err) {
      const details = Array.isArray(err.details) ? err.details.filter((d) => ['slip', 'utr'].includes(d?.field)) : [];
      if (details.length) setErrors(Object.fromEntries(details.map((d) => [d.field, d.message])));
      else setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="card regpay">
      {reg.payment?.reason && (
        <div className="note" role="alert"><Info /><span><b>Your last payment could not be verified:</b> {sentence(reg.payment.reason)} If you have already paid, upload a clear receipt again. If not, pay with the QR code below.</span></div>
      )}
      <div className="regpay__grid">
        <section>
          <h3>1. Pay {inr(reg.fee)}</h3>
          <FeeTable amount={reg.fee} />
          <dl className="kv regpay__kv">
            <dt>Plan</dt><dd>{planLabel(reg.plan)}</dd>
            {reg.upi && <><dt>Pay to</dt><dd>{reg.upi.payeeName}</dd></>}
          </dl>
          {reg.upi ? (
            <>
              <UpiQr link={reg.upi.link} upiId={reg.upi.upiId} amount={reg.fee} />
              <a className="btn btn--sm regpay__app" href={reg.upi.link}><Smartphone /> Open UPI app (on this phone)</a>
            </>
          ) : <div className="note"><Info /><span>Online payment is not available right now. Please contact the Bar office.</span></div>}
        </section>
        <form onSubmit={submit} noValidate>
          <h3>2. Upload your payment receipt</h3>
          <SlipField id="rp-slip" file={file} error={errors.slip} onChange={(f) => { setFile(f); setErrors((x) => ({ ...x, slip: undefined })); }} />
          <div className="field">
            <label htmlFor="rp-utr">UTR / UPI reference no. (optional)</label>
            <input id="rp-utr" className="input mono" value={utr} maxLength={40} autoComplete="off" placeholder="12-digit number in your UPI app" aria-invalid={errors.utr ? true : undefined}
              onChange={(e) => { setUtr(e.target.value); setErrors((x) => ({ ...x, utr: undefined })); }} />
            {errors.utr ? <span className="field__error">{errors.utr}</span> : <span className="field__hint">Helps us find your payment faster.</span>}
          </div>
          {error && <div className="note" role="alert"><Info /><span>{error}</span></div>}
          <button className="btn btn--primary btn--lg btn--block" type="submit" disabled={busy}><Send /> {busy ? 'Sending…' : 'Submit payment receipt'}</button>
        </form>
      </div>
    </div>
  );
}

/** What is happening now, and whether the member has anything to do. */
function StatusCard({ reg }) {
  const { phone, phoneHref } = useOffice();
  const paid = reg.payment && `${inr(reg.payment.amount)}${reg.payment.reference ? ` · UTR ${reg.payment.reference}` : ''}`;
  const [Icon, title, text] = {
    PENDING: [Hourglass, 'Your registration is under review', `There is nothing to pay or do yet. Once your registration is approved, we will email ${reg.email} how to pay the membership fee.`],
    RECOMMENDED: [Hourglass, 'Your registration is under review', `There is nothing to pay or do yet. Once your registration is approved, we will email ${reg.email} how to pay the membership fee.`],
    PAYMENT_SUBMITTED: [Hourglass, 'Payment submitted, pending verification', `We have your receipt (${paid}). We will check it and email you the result.`],
    PAYMENT_VERIFIED: [CircleCheck, 'Payment verified', `Your payment is verified${reg.payment?.receiptNo ? ` (receipt ${reg.payment.receiptNo})` : ''}. Your registration is now waiting for the final approval.`],
    APPROVED: [CircleCheck, 'Your membership is confirmed', `Your registration is approved and your payment is verified${reg.barMemberId ? `. Your BAR ID is ${reg.barMemberId}` : ''}. Your account is active: sign in with your BAR ID, enrolment number or mobile number, and the temporary password we emailed you. You then choose your own password.`],
    REJECTED: [Info, 'Your registration was not approved', `${reg.rejectionReason ? `Reason: ${sentence(reg.rejectionReason)} ` : ''}Please contact the Bar office if you have questions.`],
    AWAITING_PAYMENT: [Hourglass, 'Membership fee', 'We will email you how to pay the membership fee.'], // not asked to pay yet (no fee set)
  }[reg.status];
  return (
    <div className={`card regstatus regstatus--${reg.status.toLowerCase()}`}>
      <Icon className="regstatus__icon" aria-hidden="true" />
      <div>
        <h2>{title}</h2>
        <p>{text}</p>
        {reg.status === 'APPROVED' && <Link className="btn btn--primary" to="/login"><LogIn /> Sign in</Link>}
        {reg.status === 'REJECTED' && phone && <a className="btn" href={phoneHref}><Phone /> {phone}</a>}
      </div>
    </div>
  );
}

/** The submitted membership form, to print and take to the Bar office with the documents. */
function PrintFormCard({ reg }) {
  const [open, setOpen] = useState(false);
  const f = reg.form;
  const paid = reg.payment?.status === 'PAID' ? reg.payment : null;
  const m = {
    name: reg.name, enrolledYear: f.enrolmentYear, referenceNo: reg.referenceNo, barMemberId: reg.barMemberId, enrolment: reg.enrolment, email: reg.email,
    phone: f.mobile, dateOfBirth: f.dateOfBirth, fatherName: f.fatherName, residence: f.residence, address: f.address,
    enrolmentDate: f.enrolmentDate, placeOfPractice: f.placeOfPractice, otherBarMembership: f.otherBarMembership, votePlace: f.votePlace,
    mentorName: f.mentorName, mentorChamber: f.mentorChamber, pastService: f.pastService, photo: f.photo, formSubmittedAt: f.submittedAt,
    registration: { payments: paid ? [{ statusCode: 'PAID', receiptNo: paid.receiptNo, date: paid.paidOn, periodStart: paid.periodStart }] : [] },
  };
  // The dialog is outside the card, so the card's text styles don't reach the printed form.
  return (
    <>
    <div className="card regprint">
      <FileText className="regstatus__icon" aria-hidden="true" />
      <div>
        <h2>Your membership form</h2>
        <p>Print your filled membership form (6 pages), sign it, and deposit it in the Bar office with your Aadhaar Card / Law Degree / COP Certificate, Enrolment Certificate and the receipt of payment.</p>
        <button type="button" className="btn btn--primary" onClick={() => setOpen(true)}><Printer /> Print membership form</button>
      </div>
    </div>
    {open && <MembershipFormModal m={m} onClose={() => setOpen(false)} />}
    </>
  );
}

export default function Registration() {
  const { token } = useParams();
  const q = useApi(`/registration/${token}`);
  const reg = q.data;
  const toPay = reg?.status === 'AWAITING_PAYMENT' && reg.fee !== null;

  return (
    <>
      <meta name="robots" content="noindex" />
      <PageHero
        crumbs={[{ label: 'Your registration' }]}
        eyebrow="Membership"
        title="Your registration"
        lede={reg ? `${adv(reg.name)} · ${reg.barMemberId ? `BAR ID ${reg.barMemberId}` : `Reference no. ${reg.referenceNo}`} · Enrolment no. ${reg.enrolment}` : undefined}
      />
      <section className="section--tight">
        <div className="wrap reg">
          {q.error && !reg ? (
            <div className="card empty"><p>{q.error.message}</p><Link className="btn" to="/contact">Contact the Bar office</Link></div>
          ) : !reg ? <Loading /> : (
            <>
              {reg.status !== 'REJECTED' && <Steps reg={reg} />}
              {reg.status === 'FORM_PENDING' ? <MembershipFormCard token={token} reg={reg} onSubmitted={q.setData} />
                : toPay ? <PayCard token={token} reg={reg} onSent={q.setData} /> : <StatusCard reg={reg} />}
              {reg.status === 'AWAITING_PAYMENT' && reg.form.submittedAt && <PrintFormCard reg={reg} />}
              {reg.status !== 'APPROVED' && reg.status !== 'REJECTED' && <p className="payinfo__more">To come back to this page, use <Link to="/applicant-login">Applicant login</Link> with your reference number and password. You can sign in to the Advocate e-Diary once your membership is confirmed.</p>}
            </>
          )}
        </div>
      </section>
    </>
  );
}
