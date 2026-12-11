import { useState } from 'react';
import { AlertTriangle, BadgeCheck, Building2, CreditCard, Download, Hourglass, Info, Lock, Smartphone } from 'lucide-react';
import { api, formData, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { addDays, fmtDate, inr, iso, parse, today } from '../../lib/dates';
import { plansFor } from '../../lib/fees';
import { adv } from '../../lib/format';
import { coversToday, subscriptionState } from '../../lib/subscription';
import { AppHead, Async, Modal, StatusBadge, useToast } from '../../components/ui';
import MonthsPicker, { countMonths, monthsDue, rangeLabel } from '../../components/MonthsPicker';
import UpiQr from '../../components/UpiQr';
import SlipField, { slipProblem } from '../../components/SlipField';
import { ReceiptModal } from '../../components/Receipt';

/** The yearly fee: the period the next payment will cover (the server decides; this is the preview). */
function previewYear(paidUntil) {
  const t = today();
  const start = paidUntil && parse(paidUntil) >= t ? addDays(parse(paidUntil), 1) : t;
  const y = start.getMonth() >= 3 ? start.getFullYear() : start.getFullYear() - 1;
  return `Year ${y}–${String(y + 1).slice(-2)}`;
}

/** Financial year (April–March) that a date falls in. */
const fyStart = () => { const t = today(); return iso(new Date(t.getMonth() >= 3 ? t.getFullYear() : t.getFullYear() - 1, 3, 1)); };

let razorpayScript;
function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();
  razorpayScript ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = resolve;
    s.onerror = () => { razorpayScript = null; reject(new Error('Could not load the payment gateway. Check your internet connection.')); };
    document.body.appendChild(s);
  });
  return razorpayScript;
}

/** The first card: what the member has now, or what is due. */
function CurrentSubscription({ mine }) {
  const { id, tag, tone } = subscriptionState(mine);
  const waiting = mine.payments.filter((x) => x.statusCode === 'SUBMITTED');
  const [paid] = id === 'active' ? coversToday(mine, 'PAID') : [];
  const Icon = { waiting: Hourglass, expired: AlertTriangle, due: AlertTriangle }[id] ?? BadgeCheck;
  const [title, text] = {
    life: ['Life membership', 'No subscription is due.'],
    active: [`Paid till ${fmtDate(mine.paidUntil)}`, `Next due ${mine.paidUntil ? fmtDate(iso(addDays(parse(mine.paidUntil), 1))) : '—'}`],
    waiting: ['Payment being verified', 'Your membership is active once the Treasurer confirms the payment.'],
    expired: [`Expired on ${fmtDate(mine.paidUntil)}`, 'Dues pending. You can pay below.'],
    due: ['No subscription paid yet', 'Dues pending. You can pay below.'],
  }[id];
  return (
    <section className="card">
      <div className="card__head"><h3>{id === 'active' ? 'Active Subscription' : 'Subscription'}</h3><span className={`badge badge--${tone}`}>{tag}</span></div>
      <div className="card__pad">
        <div className="sub-now">
          <span className={`sub-now__icon sub-now__icon--${tone}`}><Icon aria-hidden="true" /></span>
          <div className="sub-now__main"><strong>{title}</strong><span className="muted">{text}</span></div>
          {paid && (
            <dl className="sub-now__facts">
              {paid.planLabel && <div><dt>Plan</dt><dd>{paid.planLabel}</dd></div>}
              <div><dt>Period</dt><dd>{paid.period}</dd></div>
              <div><dt>Amount paid</dt><dd className="mono">{inr(paid.amount)}</dd></div>
              <div><dt>Paid on</dt><dd>{fmtDate(paid.date)}</dd></div>
            </dl>
          )}
        </div>
        {waiting.map((x) => (
          <div className="note" style={{ marginTop: 16 }} key={x.paymentId}><Hourglass /><span>{inr(x.amount)} for {x.period} is awaiting verification by the Treasurer{x.reference ? ` (UTR ${x.reference})` : ''}.</span></div>
        ))}
      </div>
    </section>
  );
}

export default function Payments() {
  const toast = useToast();
  const { user } = useAuth();
  const plansQ = useApi('/payments/plans');
  const mineQ = useApi('/payments/mine');
  const [chosen, setChosen] = useState(null); // the months chosen; null: all that are due
  const [method, setMethod] = useState('upi');
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState(null); // UPI order waiting for the UTR
  const [receipt, setReceipt] = useState(null); // the payment whose receipt is open
  const [utr, setUtr] = useState('');
  const [slip, setSlip] = useState(null); // the payment receipt: optional
  const slipError = slip && slipProblem(slip);

  const mine = mineQ.data;
  const plans = mine ? plansFor(plansQ.data, mine.category) : []; // only this member's fee category
  const p = plans.find((x) => x.period === 'month') ?? plans[0]; // after retirement: by the year
  const range = p?.period === 'month' ? chosen ?? monthsDue(mine.months) : null;
  const amount = p && p.amount * (range ? countMonths(range.from, range.to) : 1);
  const online = Boolean(mine?.methods?.razorpay);
  const upiOn = Boolean(mine?.methods?.upi);
  const payMethod = method !== 'upi' && online ? 'razorpay' : upiOn ? 'upi' : online ? 'razorpay' : null;
  const payments = mine?.payments || [];
  const total = payments.filter((x) => x.statusCode === 'PAID' && x.date >= fyStart()).reduce((s, x) => s + x.amount, 0);

  const start = async () => {
    if (!p || !payMethod) return;
    setBusy(true);
    try {
      const o = await api.post('/payments/order', { planId: p.id, method: payMethod, ...range });
      if (o.method === 'razorpay') {
        await loadRazorpay();
        const rp = o.razorpay;
        const checkout = new window.Razorpay({
          key: rp.key,
          order_id: rp.orderId,
          amount: rp.amount,
          currency: rp.currency,
          name: rp.name,
          description: rp.description,
          prefill: rp.prefill,
          theme: { color: '#16202A' },
          handler: async (r) => {
            try {
              await api.post('/payments/verify', {
                razorpay_order_id: r.razorpay_order_id,
                razorpay_payment_id: r.razorpay_payment_id,
                razorpay_signature: r.razorpay_signature,
              });
              toast(`Payment of ${inr(amount)} received. Thank you.`);
            } catch (err) {
              toast.error(err);
            } finally {
              setBusy(false);
              mineQ.reload();
            }
          },
          modal: { ondismiss: () => setBusy(false) },
        });
        checkout.on('payment.failed', (r) => toast.error(r?.error?.description || 'Payment failed. No money was taken.'));
        checkout.open();
        return; // busy is cleared when the checkout closes
      }
      setUtr('');
      setSlip(null);
      setOrder(o);
    } catch (err) {
      toast.error(err);
      if (err.status === 409) { setChosen(null); mineQ.reload(); } // these months can't be paid for any more
    }
    setBusy(false);
  };

  const submitUtr = async (e) => {
    e.preventDefault();
    if (slipError) return; // shown under the file
    setBusy(true);
    try {
      await api.post(`/payments/${order.paymentId}/utr`, formData({ utr: utr.trim(), slip }));
      toast('Thank you. Your payment will be marked paid once the Treasurer verifies it.');
      setOrder(null);
      mineQ.reload();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  const history = mine && (
    <div className="card">
      <div className="card__head"><h3>Payment history</h3><span className="muted">{inr(total)} paid this year</span></div>
      <Async state={mineQ}>{() => (
        <div className="table-wrap">
          <table className="table table--stack table--wide">
            <thead><tr><th>Date</th><th>Period</th><th>Method</th><th className="right">Amount</th><th>Status</th><th /></tr></thead>
            <tbody>
              {payments.map((x) => (
                <tr key={x.paymentId}>
                  <td data-label="Date" className="mono">{fmtDate(x.date)}</td>
                  <td data-label="Period"><span className="strong">{x.period}</span><span className="sub mono">{x.receiptNo || x.reference || ''}</span></td>
                  <td data-label="Method">{x.method || '—'}</td>
                  <td data-label="Amount" className="right mono strong">{inr(x.amount)}</td>
                  <td data-label="Status"><StatusBadge status={x.status} /></td>
                  <td data-label="" className="right">
                    {x.statusCode === 'PAID' && x.receiptNo && (
                      <button className="btn btn--ghost btn--sm" onClick={() => setReceipt(x)}><Download /> Receipt</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {payments.length === 0 && <div className="empty">No payments yet.</div>}
        </div>
      )}</Async>
    </div>
  );

  return (
    <>
      <AppHead title="Subscription" sub="Your membership, payments and receipts." />

      <div className="grid">
        <Async state={mineQ}>{() => <CurrentSubscription mine={mine} />}</Async>
        {!(mine && subscriptionState(mine).canPay) ? history : (
          <div className="split">
            <div className="grid">
              <div className="card">
                <div className="card__head"><h3>{range ? 'Select the months' : 'Your fee'}</h3></div>
                <div className="card__pad">
                  <Async state={plansQ}>{() => (!p ? <div className="empty">No subscription plans are open right now. Please contact the Bar office.</div> : (
                    <>
                      <p className="muted" style={{ margin: '0 0 16px', fontSize: 'var(--fs-sm)' }}>{p.categoryLabel}: {inr(p.amount)} a {p.period}.{p.note && ` ${p.note}.`}</p>
                      {range ? <MonthsPicker id="sub" months={mine.months} fee={p.amount} {...range} onChange={setChosen} /> : (
                        <dl className="pay-months pay-sum"><div className="pay-sum__total"><dt><b>{previewYear(mine.paidUntil)}</b></dt><dd><b>{inr(amount)}</b></dd></div></dl>
                      )}
                    </>
                  ))}</Async>
                </div>
              </div>
              {history}
            </div>

            <div className="card" style={{ position: 'sticky', top: 84 }}>
              <div className="card__head"><h3>Pay now</h3></div>
              <div className="card__pad">
                {!p ? <p className="muted">{plansQ.loading ? 'Loading…' : 'Nothing to pay online right now.'}</p> : (
                  <>
                    <dl className="kv" style={{ gridTemplateColumns: '1fr auto' }}>
                      <dt>Plan</dt><dd>{p.categoryLabel ? `${p.categoryLabel} · ${p.name}` : p.name}</dd>
                      <dt>Period</dt><dd>{range ? rangeLabel(range.from, range.to) : previewYear(mine.paidUntil)}</dd>
                      <dt>Subscription</dt><dd className="mono">{range && `${countMonths(range.from, range.to)} × `}{inr(p.amount)}</dd>
                      <dt>Gateway charges</dt><dd className="mono">{inr(0)}</dd>
                    </dl>
                    <hr className="divider" />
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 20 }}>
                      <span className="muted">Total</span><b className="serif" style={{ fontSize: '1.8rem' }}>{inr(amount)}</b>
                    </div>
                    <div className="field__label" style={{ marginBottom: 8 }}>Pay with</div>
                    <div className="pay-methods" style={{ marginBottom: 20 }}>
                      {[['upi', 'UPI', Smartphone, upiOn], ['card', 'Card', CreditCard, online], ['nb', 'Netbanking', Building2, online]].filter((m) => m[3]).map(([k, l, I]) => (
                        <button key={k} className="pay-method" aria-pressed={method === k} onClick={() => setMethod(k)}><I />{l}</button>
                      ))}
                    </div>
                    {mine && !payMethod && <div className="note" style={{ marginBottom: 16 }}><Info /><span>Online payment is not set up yet. Please pay at the Bar office.</span></div>}
                    <button className="btn btn--primary btn--lg btn--block" onClick={start} disabled={busy || !mine || !payMethod}>
                      <Lock /> {busy ? 'Please wait…' : payMethod === 'upi' ? 'Pay through UPI app' : `Pay ${inr(amount)}`}
                    </button>
                    <p className="muted" style={{ fontSize: 'var(--fs-xs)', textAlign: 'center', marginTop: 12 }}>
                      {payMethod === 'upi'
                        ? 'Scan the QR code with any UPI app, then enter the UTR / reference number and add your payment receipt. The Treasurer confirms it and your receipt appears here.'
                        : "Secure payment through the association's payment gateway. Your receipt appears here once paid."}
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {order && (
        <Modal title="Pay by UPI" subtitle={`${inr(order.amount)} · ${order.period?.label || ''}`} onClose={() => !busy && setOrder(null)}
          footer={<><button className="btn" onClick={() => setOrder(null)} disabled={busy}>Cancel</button><button className="btn btn--primary" form="utr-form" type="submit" disabled={busy || !utr.trim()}>{busy ? 'Submitting…' : 'Submit payment details'}</button></>}>
          <div style={{ display: 'grid', justifyItems: 'center', gap: 12, marginBottom: 16 }}>
            <UpiQr link={order.upi.link} upiId={order.upi.upiId} amount={order.amount} size={150} />
            <a className="btn btn--sm" href={order.upi.link}><Smartphone /> Open UPI app (on this phone)</a>
          </div>
          <dl className="kv"><dt>Member</dt><dd>{adv(user?.name || '')}</dd><dt>Enrolment</dt><dd className="mono">{user?.enrolment || '—'}</dd><dt>Pay to</dt><dd>{order.upi.payeeName}</dd><dt>Amount</dt><dd className="mono">{inr(order.amount)}</dd></dl>
          <form id="utr-form" onSubmit={submitUtr} style={{ display: 'grid', gap: 16, marginTop: 16 }}>
            <div className="field">
              <label htmlFor="utr">UTR / UPI reference no.<span className="req">*</span></label>
              <input id="utr" className="input mono" value={utr} onChange={(e) => setUtr(e.target.value)} placeholder="12-digit number shown in your UPI app" required autoComplete="off" />
              <span className="field__hint">After paying, copy the UTR (or UPI Ref. No.) from your UPI app and enter it here.</span>
            </div>
            <SlipField id="utr-slip" file={slip} error={slipError} onChange={setSlip} optional />
          </form>
        </Modal>
      )}

      {receipt && <ReceiptModal payment={receipt} member={user} onClose={() => setReceipt(null)} />}
    </>
  );
}
