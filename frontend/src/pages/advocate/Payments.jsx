import { useState } from 'react';
import { Building2, CreditCard, Download, Hourglass, Info, Lock, Smartphone } from 'lucide-react';
import { api, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { addDays, fmtDate, inr, iso, parse, today } from '../../lib/dates';
import { adv } from '../../lib/format';
import { AppHead, Async, Modal, StatusBadge, useToast } from '../../components/ui';
import UpiQr from '../../components/UpiQr';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The period the next payment will cover (the server decides; this is the preview). */
function previewPeriod(paidUntil, plan) {
  const t = today();
  const start = paidUntil && parse(paidUntil) >= t ? addDays(parse(paidUntil), 1) : t;
  if (plan?.period === 'year') {
    const y = start.getMonth() >= 3 ? start.getFullYear() : start.getFullYear() - 1;
    return `${MONTHS[start.getMonth()].slice(0, 3)} ${start.getFullYear()} – Mar ${y + 1}`;
  }
  return `${MONTHS[start.getMonth()]} ${start.getFullYear()}`;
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

function printReceipt(x, user) {
  const w = window.open('', '_blank', 'width=640,height=720');
  if (!w) return false;
  const esc = (v) => String(v ?? '—').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  w.document.write(`<!doctype html><title>Receipt ${esc(x.receiptNo)}</title>
    <style>body{font:15px/1.5 system-ui,sans-serif;margin:40px;color:#16202A}h1{font-size:20px;margin:0}table{border-collapse:collapse;width:100%;margin-top:24px}td{padding:8px 0;border-bottom:1px solid #ddd}td:first-child{color:#666;width:40%}</style>
    <h1>District Bar Association, SAS Nagar</h1><p>Subscription receipt</p>
    <table>
      <tr><td>Receipt no.</td><td>${esc(x.receiptNo)}</td></tr>
      <tr><td>Member</td><td>${esc(adv(user?.name || ''))}</td></tr>
      <tr><td>Enrolment no.</td><td>${esc(user?.enrolment)}</td></tr>
      <tr><td>Period</td><td>${esc(x.period)}</td></tr>
      <tr><td>Amount</td><td>${esc(inr(x.amount))}</td></tr>
      <tr><td>Paid on</td><td>${esc(fmtDate(x.date))}</td></tr>
      <tr><td>Method</td><td>${esc(x.method)}${x.reference ? ` (Ref. ${esc(x.reference)})` : ''}</td></tr>
    </table>
    <p style="margin-top:32px;color:#666;font-size:13px">Computer-generated receipt. No signature required.</p>
    <script>window.onload=function(){window.print()}</script>`);
  w.document.close();
  return true;
}

export default function Payments() {
  const toast = useToast();
  const { user } = useAuth();
  const plansQ = useApi('/payments/plans');
  const mineQ = useApi('/payments/mine');
  const [plan, setPlan] = useState(null);
  const [method, setMethod] = useState('upi');
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState(null); // UPI order waiting for the UTR
  const [utr, setUtr] = useState('');

  const plans = plansQ.data || [];
  const mine = mineQ.data;
  const p = plans.find((x) => x.id === plan) || plans[0];
  const online = Boolean(mine?.methods?.razorpay);
  const upiOn = Boolean(mine?.methods?.upi);
  const payMethod = method !== 'upi' && online ? 'razorpay' : upiOn ? 'upi' : online ? 'razorpay' : null;
  const payments = mine?.payments || [];
  const total = payments.filter((x) => x.statusCode === 'PAID' && x.date >= fyStart()).reduce((s, x) => s + x.amount, 0);
  const awaiting = payments.filter((x) => x.statusCode === 'SUBMITTED');

  const start = async () => {
    if (!p || !payMethod) return;
    setBusy(true);
    try {
      const o = await api.post('/payments/order', { planId: p.id, method: payMethod });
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
              toast(`Payment of ${inr(p.amount)} received. Thank you.`);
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
      setOrder(o);
    } catch (err) {
      toast.error(err);
    }
    setBusy(false);
  };

  const submitUtr = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post(`/payments/${order.paymentId}/utr`, { utr: utr.trim() });
      toast('Thank you. Your payment will be marked paid once the Treasurer verifies the UTR.');
      setOrder(null);
      mineQ.reload();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <AppHead title="Pay Subscription" sub="Pay your association subscription and download receipts." />

      <div className="split">
        <div className="grid">
          <div className="card">
            <div className="card__head">
              <h3>Choose a plan</h3>
              {mine && (mine.duesPending
                ? <span className="badge badge--warn">{mine.paidUntil ? `Dues pending · paid till ${fmtDate(mine.paidUntil)}` : 'Dues pending'}</span>
                : <span className="badge badge--ok">Paid till {fmtDate(mine.paidUntil)}</span>)}
            </div>
            <div className="card__pad">
              <Async state={plansQ}>{() => (
                plans.length === 0 ? <div className="empty">No subscription plans are open right now. Please contact the Bar office.</div> : (
                  <div className="plan-grid">
                    {plans.map((x) => (
                      <button key={x.id} className="plan" aria-pressed={p?.id === x.id} onClick={() => setPlan(x.id)}>
                        {x.featured && <span className="badge badge--sandstone badge--plain">Best value</span>}
                        <span className="plan__name">{x.name}</span>
                        <span className="plan__price">{inr(x.amount)}<small> / {x.period}</small></span>
                        {x.note && <span className="plan__note">{x.note}</span>}
                      </button>
                    ))}
                  </div>
                )
              )}</Async>
              <div className="note" style={{ marginTop: 16 }}><Info /><span>Amounts are set by the association. The yearly plan covers the financial year (April to March).</span></div>
              {awaiting.map((x) => (
                <div className="note" style={{ marginTop: 12 }} key={x.paymentId}><Hourglass /><span>{inr(x.amount)} for {x.period} is awaiting verification by the Treasurer{x.reference ? ` (UTR ${x.reference})` : ''}.</span></div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card__head"><h3>Payment history</h3><span className="muted">{inr(total)} paid this year</span></div>
            <Async state={mineQ}>{() => (
              <div className="table-wrap">
                <table className="table table--stack">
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
                            <button className="btn btn--ghost btn--sm" onClick={() => { if (!printReceipt(x, user)) toast.error('Allow pop-ups to download the receipt.'); }}><Download /> Receipt</button>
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
        </div>

        <div className="card" style={{ position: 'sticky', top: 84 }}>
          <div className="card__head"><h3>Pay now</h3></div>
          <div className="card__pad">
            {!p ? <p className="muted">{plansQ.loading ? 'Loading plans…' : 'Choose a plan to pay.'}</p> : (
              <>
                <dl className="kv" style={{ gridTemplateColumns: '1fr auto' }}>
                  <dt>Plan</dt><dd>{p.name}</dd>
                  <dt>Period</dt><dd>{mine ? previewPeriod(mine.paidUntil, p) : '…'}</dd>
                  <dt>Subscription</dt><dd className="mono">{inr(p.amount)}</dd>
                  <dt>Gateway charges</dt><dd className="mono">{inr(0)}</dd>
                </dl>
                <hr className="divider" />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 20 }}>
                  <span className="muted">Total</span><b className="serif" style={{ fontSize: '1.8rem' }}>{inr(p.amount)}</b>
                </div>
                <div className="field__label" style={{ marginBottom: 8 }}>Pay with</div>
                <div className="pay-methods" style={{ marginBottom: 20 }}>
                  {[['upi', 'UPI', Smartphone, upiOn], ['card', 'Card', CreditCard, online], ['nb', 'Netbanking', Building2, online]].filter((m) => m[3]).map(([k, l, I]) => (
                    <button key={k} className="pay-method" aria-pressed={method === k} onClick={() => setMethod(k)}><I />{l}</button>
                  ))}
                </div>
                {mine && !payMethod && <div className="note" style={{ marginBottom: 16 }}><Info /><span>Online payment is not set up yet. Please pay at the Bar office.</span></div>}
                <button className="btn btn--primary btn--lg btn--block" onClick={start} disabled={busy || !mine || !payMethod}>
                  <Lock /> {busy ? 'Please wait…' : payMethod === 'upi' ? 'Pay through UPI app' : `Pay ${inr(p.amount)}`}
                </button>
                <p className="muted" style={{ fontSize: 'var(--fs-xs)', textAlign: 'center', marginTop: 12 }}>
                  {payMethod === 'upi'
                    ? 'Scan the QR code with any UPI app, then enter the UTR / reference number. The Treasurer confirms it and your receipt appears here.'
                    : "Secure payment through the association's payment gateway. Your receipt appears here once paid."}
                </p>
              </>
            )}
          </div>
        </div>
      </div>

      {order && (
        <Modal title="Pay by UPI" subtitle={`${inr(order.amount)} · ${order.period?.label || ''}`} onClose={() => !busy && setOrder(null)}
          footer={<><button className="btn" onClick={() => setOrder(null)} disabled={busy}>Cancel</button><button className="btn btn--primary" form="utr-form" type="submit" disabled={busy || !utr.trim()}>{busy ? 'Submitting…' : 'Submit UTR'}</button></>}>
          <div style={{ display: 'grid', justifyItems: 'center', gap: 12, marginBottom: 16 }}>
            <UpiQr link={order.upi.link} upiId={order.upi.upiId} amount={order.amount} />
            <a className="btn btn--sm" href={order.upi.link}><Smartphone /> Open UPI app (on this phone)</a>
          </div>
          <dl className="kv"><dt>Member</dt><dd>{adv(user?.name || '')}</dd><dt>Enrolment</dt><dd className="mono">{user?.enrolment || '—'}</dd><dt>Pay to</dt><dd>{order.upi.payeeName}</dd><dt>Amount</dt><dd className="mono">{inr(order.amount)}</dd></dl>
          <form id="utr-form" onSubmit={submitUtr} className="field" style={{ marginTop: 16 }}>
            <label htmlFor="utr">UTR / UPI reference no.<span className="req">*</span></label>
            <input id="utr" className="input mono" value={utr} onChange={(e) => setUtr(e.target.value)} placeholder="12-digit number shown in your UPI app" required autoComplete="off" />
            <span className="field__hint">After paying, copy the UTR (or UPI Ref. No.) from your UPI app and enter it here.</span>
          </form>
        </Modal>
      )}
    </>
  );
}
