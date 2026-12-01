import { useState } from 'react';
import { Building2, CreditCard, Download, Info, Lock, Smartphone } from 'lucide-react';
import { myPayments, plans } from '../../data/misc';
import { fmtDate, inr } from '../../lib/dates';
import { AppHead, Modal, StatusBadge, useToast } from '../../components/ui';
import UpiQr from '../../components/UpiQr';

export default function Payments() {
  const toast = useToast();
  const [plan, setPlan] = useState('monthly');
  const [method, setMethod] = useState('upi');
  const [paying, setPaying] = useState(false);
  const p = plans.find((x) => x.id === plan);
  const total = myPayments.reduce((s, x) => s + x.amount, 0);

  return (
    <>
      <AppHead title="Pay Subscription" sub="Pay your association subscription and download receipts." />

      <div className="split">
        <div className="grid">
          <div className="card">
            <div className="card__head"><h3>Choose a plan</h3><span className="badge badge--ok">Paid till 30 Nov 2026</span></div>
            <div className="card__pad">
              <div className="plan-grid">
                {plans.map((x) => (
                  <button key={x.id} className="plan" aria-pressed={plan === x.id} onClick={() => setPlan(x.id)}>
                    {x.featured && <span className="badge badge--sandstone badge--plain">Best value</span>}
                    <span className="plan__name">{x.name}</span>
                    <span className="plan__price">{inr(x.amount)}<small> / {x.period}</small></span>
                    <span className="plan__note">{x.note}</span>
                  </button>
                ))}
              </div>
              <div className="note" style={{ marginTop: 16 }}><Info /><span>Subscription amounts are illustrative and will be finalised by the association.</span></div>
            </div>
          </div>

          <div className="card">
            <div className="card__head"><h3>Payment history</h3><span className="muted">{inr(total)} paid this year</span></div>
            <div className="table-wrap">
              <table className="table table--stack">
                <thead><tr><th>Date</th><th>Period</th><th>Method</th><th className="right">Amount</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {myPayments.map((x) => (
                    <tr key={x.id}>
                      <td data-label="Date" className="mono">{fmtDate(x.date)}</td>
                      <td data-label="Period"><span className="strong">{x.period}</span><span className="sub mono">{x.id}</span></td>
                      <td data-label="Method">{x.method}</td>
                      <td data-label="Amount" className="right mono strong">{inr(x.amount)}</td>
                      <td data-label="Status"><StatusBadge status={x.status} /></td>
                      <td data-label="" className="right"><button className="btn btn--ghost btn--sm" onClick={() => toast('Receipt downloaded (sample).')}><Download /> Receipt</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="card" style={{ position: 'sticky', top: 84 }}>
          <div className="card__head"><h3>Pay now</h3></div>
          <div className="card__pad">
            <dl className="kv" style={{ gridTemplateColumns: '1fr auto' }}>
              <dt>Plan</dt><dd>{p.name}</dd>
              <dt>Period</dt><dd>{plan === 'monthly' ? 'December 2026' : 'Dec 2026 – Mar 2027'}</dd>
              <dt>Subscription</dt><dd className="mono">{inr(p.amount)}</dd>
              <dt>Gateway charges</dt><dd className="mono">{inr(0)}</dd>
            </dl>
            <hr className="divider" />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 20 }}>
              <span className="muted">Total</span><b className="serif" style={{ fontSize: '1.8rem' }}>{inr(p.amount)}</b>
            </div>
            <div className="field__label" style={{ marginBottom: 8 }}>Pay with</div>
            <div className="pay-methods" style={{ marginBottom: 20 }}>
              {[['upi', 'UPI', Smartphone], ['card', 'Card', CreditCard], ['nb', 'Netbanking', Building2]].map(([k, l, I]) => (
                <button key={k} className="pay-method" aria-pressed={method === k} onClick={() => setMethod(k)}><I />{l}</button>
              ))}
            </div>
            {method === 'upi' && <UpiQr amount={p.amount} note={`DBA subscription ${p.name} P/1337/2015`} />}
            <button className="btn btn--primary btn--lg btn--block" onClick={() => setPaying(true)}><Lock /> {method === 'upi' ? 'Pay through UPI app' : `Pay ${inr(p.amount)}`}</button>
            <p className="muted" style={{ fontSize: 'var(--fs-xs)', textAlign: 'center', marginTop: 12 }}>Secure payment through the association's payment gateway. A receipt is emailed and sent on WhatsApp.</p>
          </div>
        </div>
      </div>

      {paying && (
        <Modal title="Confirm payment" subtitle="Design preview — the payment gateway (e.g. Razorpay / PayU) opens here." onClose={() => setPaying(false)}
          footer={<><button className="btn" onClick={() => setPaying(false)}>Cancel</button><button className="btn btn--primary" onClick={() => { setPaying(false); toast(`Payment of ${inr(p.amount)} received. Receipt sent.`); }}>Simulate success</button></>}>
          <dl className="kv"><dt>Member</dt><dd>Adv. Harleen Kaur Gill</dd><dt>Enrolment</dt><dd className="mono">P/1337/2015</dd><dt>Amount</dt><dd className="mono">{inr(p.amount)}</dd><dt>Method</dt><dd>{method.toUpperCase()}</dd></dl>
        </Modal>
      )}
    </>
  );
}
