import { useState } from 'react';
import { Save } from 'lucide-react';
import { api, useApi } from '../../lib/api';
import { mergeOffice } from '../../lib/office';
import { AppHead, Async, useToast } from '../../components/ui';

const Configured = ({ ok }) => (
  <span className={`badge badge--${ok ? 'ok' : 'warn'}`}>{ok ? 'Connected' : 'Not configured'}</span>
);

export default function Settings() {
  const toast = useToast();
  const q = useApi('/admin/settings');
  const [busy, setBusy] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    // Blank fields are saved as "" so the website hides them (instead of showing the built-in details).
    const t = (v) => String(v ?? '').trim();
    setBusy(true);
    try {
      await api.put('/admin/settings/office', { address: t(f.address), phone: t(f.phone), whatsapp: t(f.whatsapp), email: t(f.email), hours: t(f.hours) });
      await api.put('/admin/settings/payment', { upiId: f.upiId.trim(), payeeName: f.payeeName });
      toast('Settings saved.');
      q.reload();
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };

  return (
    <>
      <AppHead title="Site Settings" sub="Contact details, payment details and integrations used across the website." />
      <Async state={q}>
        {(s) => {
          // What the website shows now: saved values, plus built-in details for fields never saved.
          const office = mergeOffice(s.office);
          const payment = s.payment ?? {};
          return (
            <form className="card card__pad" onSubmit={save}>
              <div className="settings-section" style={{ paddingTop: 0 }}>
                <div><h3>Association contact</h3><p>Shown on the website: footer, homepage, Contact page, Help and menu. Leave a field empty to hide it.</p></div>
                <div className="form-grid">
                  <div className="field span-2"><label htmlFor="st-a">Address</label><textarea id="st-a" name="address" className="input" rows={3} maxLength={300} required defaultValue={office.address ?? ''} /><span className="field__hint">Each line is shown on its own line.</span></div>
                  <div className="field"><label htmlFor="st-p">Phone</label><input id="st-p" name="phone" className="input" maxLength={40} defaultValue={office.phone ?? ''} /></div>
                  <div className="field"><label htmlFor="st-w">WhatsApp number</label><input id="st-w" name="whatsapp" className="input" maxLength={40} defaultValue={office.whatsapp ?? ''} /></div>
                  <div className="field"><label htmlFor="st-e">Email</label><input id="st-e" name="email" className="input" type="email" defaultValue={office.email ?? ''} /></div>
                  <div className="field span-2"><label htmlFor="st-h">Office hours</label><textarea id="st-h" name="hours" className="input" rows={3} maxLength={300} placeholder={'Monday – Friday: 9:00 am – 5:00 pm\nSaturday: 9:00 am – 1:00 pm'} defaultValue={office.hours ?? ''} /><span className="field__hint">One line per row, as “Days: time”.</span></div>
                </div>
              </div>
              <div className="settings-section">
                <div><h3>Subscription payments</h3><p>Members pay to this UPI ID by QR code, then submit the UTR for the office to verify.</p></div>
                <div className="form-grid">
                  <div className="field"><label htmlFor="st-upi">UPI ID</label><input id="st-upi" name="upiId" className="input mono" placeholder="name@bank" pattern="[\w.\-]+@[\w.\-]+" title="UPI ID looks like name@bank" defaultValue={payment.upiId ?? ''} /></div>
                  <div className="field"><label htmlFor="st-pn">Payee name</label><input id="st-pn" name="payeeName" className="input" maxLength={80} required defaultValue={payment.payeeName ?? ''} /></div>
                </div>
              </div>
              <div className="settings-section">
                <div><h3>Integrations</h3><p>Keys are stored on the server (environment settings), never in the browser. Ask the website developer to change them.</p></div>
                <div className="form-grid">
                  <div className="field"><label>WhatsApp (Meta Cloud API)</label><div><Configured ok={s.integrations?.whatsapp} /></div><span className="field__hint">{s.integrations?.whatsapp ? 'Notices can be sent on WhatsApp.' : 'WhatsApp notices are saved but not sent.'}</span></div>
                  <div className="field"><label>Razorpay (online payments)</label><div><Configured ok={s.integrations?.razorpay} /></div><span className="field__hint">{s.integrations?.razorpay ? 'Members can pay by card, UPI or netbanking.' : 'Members pay by UPI QR and submit the UTR.'}</span></div>
                </div>
              </div>
              <div className="form-actions" style={{ paddingTop: 24, justifyContent: 'flex-end' }}><button className="btn btn--primary btn--lg" type="submit" disabled={busy}><Save /> Save settings</button></div>
            </form>
          );
        }}
      </Async>
    </>
  );
}
