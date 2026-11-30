import { CreditCard, IndianRupee, MessageCircle, Save, Users } from 'lucide-react';
import { members } from '../../data/members';
import { inr } from '../../lib/dates';
import { AppHead, Stat, StatusBadge, useToast } from '../../components/ui';

const recent = members.slice(0, 8).map((m, i) => ({
  ...m, date: `2026-11-${String(22 - i * 2).padStart(2, '0')}`, plan: i % 3 ? 'Monthly' : 'Yearly',
  amount: i % 3 ? 200 : 2000, method: ['UPI', 'Card', 'UPI', 'Cash (office)'][i % 4], status: i === 5 ? 'Pending' : 'Paid',
}));

export default function Subscriptions() {
  const toast = useToast();
  return (
    <>
      <AppHead title="Subscription Fees" sub="Fee settings, collections and pending dues." actions={<button className="btn btn--whatsapp" onClick={() => toast('Reminder sent to 142 members.')}><MessageCircle /> Remind 142 pending</button>} />

      <div className="grid grid-4" style={{ marginBottom: 20 }}>
        <Stat icon={IndianRupee} label="Collected — Nov" value={inr(91700)} foot="as on today" />
        <Stat icon={Users} label="Paid members" value="506" foot="of 648 registered" />
        <Stat icon={CreditCard} label="Yearly plans" value="211" foot="valid to 31 Mar 2027" />
        <Stat icon={IndianRupee} label="Outstanding" value={inr(28400)} foot="142 members" />
      </div>

      <div className="split">
        <div className="card">
          <div className="card__head"><h3>Recent payments</h3></div>
          <div className="table-wrap">
            <table className="table table--stack">
              <thead><tr><th>Member</th><th>Plan</th><th>Method</th><th className="right">Amount</th><th>Status</th></tr></thead>
              <tbody>
                {recent.map((r) => (
                  <tr key={r.id}>
                    <td data-label=""><span className="strong">Adv. {r.name}</span><span className="sub mono">{r.date} · {r.enrolment}</span></td>
                    <td data-label="Plan">{r.plan}</td>
                    <td data-label="Method">{r.method}</td>
                    <td data-label="Amount" className="right mono strong">{inr(r.amount)}</td>
                    <td data-label="Status"><StatusBadge status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <form className="card" onSubmit={(e) => { e.preventDefault(); toast('Fee settings saved.'); }}>
          <div className="card__head"><h3>Fee settings</h3><span className="badge badge--gold badge--plain">To be finalised</span></div>
          <div className="card__pad form-grid">
            <div className="field"><label htmlFor="s-m">Advocate — monthly (₹)</label><input id="s-m" className="input mono" defaultValue="200" inputMode="numeric" /></div>
            <div className="field"><label htmlFor="s-y">Advocate — yearly (₹)</label><input id="s-y" className="input mono" defaultValue="2000" inputMode="numeric" /></div>
            <div className="field"><label htmlFor="s-adm">New admission fee (₹)</label><input id="s-adm" className="input mono" defaultValue="2500" inputMode="numeric" /></div>
            <div className="field"><label htmlFor="s-admin">Admin subscription (₹ / year)</label><input id="s-admin" className="input mono" placeholder="Not set" inputMode="numeric" /></div>
            <div className="field"><label htmlFor="s-due">Due day of month</label><select id="s-due" className="select"><option>1st</option><option>5th</option><option>10th</option></select></div>
            <div className="field"><label htmlFor="s-grace">Reminder after</label><select id="s-grace" className="select"><option>7 days</option><option>15 days</option><option>30 days</option></select></div>
            <div className="field span-2"><label htmlFor="s-gw">Payment gateway</label><select id="s-gw" className="select"><option>Razorpay</option><option>PayU</option><option>CCAvenue</option><option>Not decided</option></select><span className="field__hint">Gateway charges and GST are not included in the running-cost estimate.</span></div>
          </div>
          <div className="drawer__foot" style={{ borderRadius: '0 0 var(--r-lg) var(--r-lg)' }}><button className="btn btn--primary" type="submit"><Save /> Save settings</button></div>
        </form>
      </div>
    </>
  );
}
