// Donation & Tickets (opened from the card on the home page): anyone can donate or buy tickets without signing in.
// Pay by UPI QR (or bank transfer) → send the UTR and the receipt → the Treasurer verifies the payment.
// Tickets are then collected at the Bar office. API: /api/shop (backend routes/shop.js).
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'react-router';
import { CircleCheck, Hourglass, HandHeart, Info, Landmark, Minus, Plus, Printer, QrCode, Send, Smartphone, Ticket, XCircle } from 'lucide-react';
import { api, formData, useApi } from '../../lib/api';
import { inr } from '../../lib/dates';
import { Loading, PageHero } from '../../components/ui';
import Recaptcha from '../../components/Recaptcha';
import { captchaToken } from '../../lib/recaptcha';
import SlipField, { slipProblem } from '../../components/SlipField';
import UpiQr from '../../components/UpiQr';
import { OrderSlip, printSlip } from '../../components/OrderSlip';
import { mergeOffice } from '../../lib/office';

const PRESETS = [500, 1100, 2100, 5100];
const MAX_DONATION = 10_00_000;
const MAX_QTY = 500;
const FIELDS = ['amount', 'items', 'name', 'mobile', 'email', 'purpose', 'method', 'reference', 'slip'];

/** The same link as the API's upiLink() (services/payments.js). */
const upiLink = ({ upiId, payeeName }, amount, note) => `upi://pay?${new URLSearchParams({ pa: upiId, pn: payeeName, am: String(amount), cu: 'INR', tn: note.slice(0, 50) })}`;
const digits = (s) => s.replace(/\D/g, '');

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

/** Quantity box with − and + for one ticket. */
function Qty({ id, value, onChange, label }) {
  const set = (n) => onChange(Math.max(0, Math.min(MAX_QTY, n)));
  return (
    <div className="qty" role="group" aria-label={label}>
      <button type="button" className="btn btn--sm" onClick={() => set(value - 1)} disabled={value <= 0} aria-label={`One ${label} less`}><Minus /></button>
      <input id={id} className="input mono" inputMode="numeric" value={value} onChange={(e) => set(Number(digits(e.target.value) || 0))} aria-label={`${label}: how many`} />
      <button type="button" className="btn btn--sm" onClick={() => set(value + 1)} disabled={value >= MAX_QTY} aria-label={`One ${label} more`}><Plus /></button>
    </div>
  );
}

function OrderForm({ kind, shop, onSent }) {
  const { tickets, methods } = shop;
  const [amount, setAmount] = useState('');
  const [qty, setQty] = useState({}); // ticket id → how many
  const [f, setF] = useState({ name: '', mobile: '', email: '', purpose: '' });
  const [method, setMethod] = useState(methods.upi ? 'UPI' : 'BANK_TRANSFER');
  const [reference, setReference] = useState('');
  const [file, setFile] = useState(null);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const donation = kind === 'DONATION';

  const lines = tickets.filter((t) => qty[t.id] > 0).map((t) => ({ ...t, quantity: qty[t.id], amount: t.price * qty[t.id] }));
  const total = donation ? Number(amount) || 0 : lines.reduce((s, l) => s + l.amount, 0);
  const link = methods.upi && total > 0 ? upiLink(methods.upi, total, donation ? 'DBA donation' : 'DBA tickets') : null;
  const clear = (k) => setErrors((x) => ({ ...x, [k]: undefined }));
  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); clear(k); };
  const err = (k) => errors[k] && <span id={`dt-${k}-err`} className="field__error">{errors[k]}</span>;
  const invalid = (k) => (errors[k] ? { 'aria-invalid': true, 'aria-describedby': `dt-${k}-err` } : {});

  const check = () => {
    const e = {};
    if (donation) {
      if (!total || total < 1) e.amount = 'Enter the amount you are donating.';
      else if (total > MAX_DONATION) e.amount = 'For more than ₹10,00,000, please contact the Bar office.';
    } else if (!lines.length) e.items = 'Choose at least one ticket.';
    if (f.name.trim().length < 2) e.name = 'Enter your name.';
    if (digits(f.mobile).length < 10) e.mobile = 'Enter a 10-digit mobile number.';
    if (!f.email.trim()) e.email = 'Enter your email address.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = 'Enter a valid email address.';
    if (!/^[A-Za-z0-9]{8,30}$/.test(reference.replace(/\s+/g, ''))) e.reference = 'Enter the UTR / reference number shown for your payment.';
    if (slipProblem(file)) e.slip = slipProblem(file);
    return e;
  };
  const focusFirst = (e) => {
    const first = FIELDS.find((k) => e[k]);
    requestAnimationFrame(() => document.getElementById(first === 'items' ? `dt-q-${tickets[0]?.id}` : first === 'slip' ? 'dt-slip' : `dt-${first}`)?.focus());
  };

  const submit = async (ev) => {
    ev.preventDefault();
    const e = check();
    setErrors(e);
    setError(null);
    if (Object.keys(e).length) { focusFirst(e); return; }
    setBusy(true);
    try {
      const order = await api.post('/shop/orders', formData({
        kind, name: f.name.trim(), mobile: f.mobile, email: f.email.trim(), method, reference: reference.replace(/\s+/g, ''), slip: file,
        ...(donation ? { amount: total, purpose: f.purpose.trim() } : { items: JSON.stringify(lines.map((l) => ({ type: l.id, quantity: l.quantity }))) }),
        recaptchaToken: await captchaToken('donation'),
      }));
      onSent(order);
    } catch (x) {
      const details = Array.isArray(x.details) ? x.details.filter((d) => FIELDS.includes(d?.field)) : [];
      if (details.length) {
        const e2 = Object.fromEntries(details.map((d) => [d.field, d.message]));
        setErrors(e2);
        focusFirst(e2);
      } else setError(x.message);
      setBusy(false);
    }
  };

  if (!methods.upi && !methods.bank) {
    return <div className="note"><Info /><span>Online payment is not available right now. Please contact the Bar office.</span></div>;
  }
  if (!donation && !tickets.length) {
    return <div className="note"><Info /><span>No tickets are on sale online right now. Please contact the Bar office.</span></div>;
  }
  return (
    <form className="card regpay donate" onSubmit={submit} noValidate>
      <Recaptcha />
      <section>
        <h3>{donation ? '1. Amount' : '1. Choose your tickets'}</h3>
        {donation ? (
          <div className="field">
            <div className="donate__presets" role="group" aria-label="Choose an amount">
              {PRESETS.map((p) => <button key={p} type="button" className="pay-method" aria-pressed={Number(amount) === p} onClick={() => { setAmount(String(p)); clear('amount'); }}>{inr(p)}</button>)}
            </div>
            <label htmlFor="dt-amount">Or enter the amount (₹)</label>
            <input id="dt-amount" className="input mono donate__amount" inputMode="numeric" maxLength={7} placeholder="e.g. 1000" value={amount}
              onChange={(e) => { setAmount(digits(e.target.value)); clear('amount'); }} {...invalid('amount')} />
            {err('amount')}
          </div>
        ) : (
          <>
            <table className="table donate__tickets">
              <thead><tr><th>Ticket</th><th className="num">Price</th><th>Quantity</th><th className="num">Amount</th></tr></thead>
              <tbody>
                {tickets.map((t) => (
                  <tr key={t.id}>
                    <td><span className="strong">{t.short}</span>{t.name !== t.short && <span className="muted donate__tname">{t.name}</span>}</td>
                    <td className="num">{inr(t.price)}</td>
                    <td><Qty id={`dt-q-${t.id}`} label={t.short} value={qty[t.id] ?? 0} onChange={(n) => { setQty((q) => ({ ...q, [t.id]: n })); clear('items'); }} /></td>
                    <td className="num">{qty[t.id] ? inr(t.price * qty[t.id]) : '—'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td colSpan={3} className="strong">Total</td><td className="num strong">{inr(total)}</td></tr></tfoot>
            </table>
            {err('items')}
            <p className="renew__hint">Collect your tickets at the Bar office after the payment is verified.</p>
          </>
        )}
      </section>

      <section>
        <h3>2. Your details</h3>
        <div className="form-grid">
          <div className="field"><label htmlFor="dt-name">Name <span className="req" aria-hidden="true">*</span></label>
            <input id="dt-name" className="input" maxLength={120} autoComplete="name" value={f.name} onChange={set('name')} {...invalid('name')} />{err('name')}</div>
          <div className="field"><label htmlFor="dt-mobile">Mobile <span className="req" aria-hidden="true">*</span></label>
            <input id="dt-mobile" className="input mono" inputMode="tel" maxLength={14} autoComplete="tel" placeholder="98XXXXXXXX" value={f.mobile} onChange={set('mobile')} {...invalid('mobile')} />{err('mobile')}</div>
          <div className="field span-2"><label htmlFor="dt-email">Email <span className="req" aria-hidden="true">*</span></label>
            <input id="dt-email" type="email" className="input" maxLength={120} autoComplete="email" value={f.email} onChange={set('email')} {...invalid('email')} />
            {err('email') || <span className="field__hint">{donation ? 'Your donation receipt' : 'Your e-ticket'} is emailed here once the payment is verified.</span>}</div>
          {donation && <div className="field span-2"><label htmlFor="dt-purpose">Purpose (optional)</label>
            <input id="dt-purpose" className="input" maxLength={200} placeholder="e.g. Library, welfare fund" value={f.purpose} onChange={set('purpose')} {...invalid('purpose')} />{err('purpose')}</div>}
        </div>
      </section>

      <div className="regpay__grid">
        <section>
          <h3>3. Pay {inr(total)}</h3>
          {methods.upi && methods.bank && (
            <div className="pay-methods renew__methods" role="group" aria-label="How do you want to pay?">
              <button type="button" className="pay-method" aria-pressed={method === 'UPI'} onClick={() => setMethod('UPI')}><QrCode /> QR code (UPI)</button>
              <button type="button" className="pay-method" aria-pressed={method === 'BANK_TRANSFER'} onClick={() => setMethod('BANK_TRANSFER')}><Landmark /> Bank transfer</button>
            </div>
          )}
          {total < 1 ? <p className="renew__hint">{donation ? 'Enter the amount' : 'Choose your tickets'} to see the QR code.</p> : method === 'UPI' ? (
            <>
              <UpiQr link={link} upiId={methods.upi.upiId} amount={total} />
              <p className="renew__hint">Pays to {methods.upi.payeeName}.</p>
              <a className="btn btn--sm regpay__app" href={link}><Smartphone /> Open UPI app (on this phone)</a>
            </>
          ) : (
            <>
              <BankDetails bank={methods.bank} amount={total} />
              <p className="renew__hint">Send by NEFT, IMPS or RTGS. Write “{donation ? 'Donation' : 'Tickets'}” and your mobile number in the remarks.</p>
            </>
          )}
        </section>
        <section className="donate__send">
          <h3>4. Send your payment details</h3>
          <div className="field">
            <label htmlFor="dt-reference">{method === 'UPI' ? 'UTR / UPI reference no.' : 'UTR / bank reference no.'}</label>
            <input id="dt-reference" className="input mono" value={reference} maxLength={40} autoComplete="off" spellCheck={false}
              placeholder={method === 'UPI' ? '12-digit number in your UPI app' : 'Shown in your bank’s app or SMS'}
              onChange={(e) => { setReference(e.target.value); clear('reference'); }} {...invalid('reference')} />
            {err('reference')}
          </div>
          <SlipField id="dt-slip" file={file} error={errors.slip} onChange={(x) => { setFile(x); clear('slip'); }} />
          {error && <div className="note" role="alert"><Info /><span>{error}</span></div>}
          <button className="btn btn--primary btn--lg btn--block" type="submit" disabled={busy}><Send /> {busy ? 'Sending…' : 'Submit payment details'}</button>
          <p className="renew__hint">We check every payment and email you the result.</p>
        </section>
      </div>
    </form>
  );
}

const STATUS_ICON = { SUBMITTED: Hourglass, VERIFIED: CircleCheck, HANDED_OVER: CircleCheck, REJECTED: XCircle };

/** After sending: the payment details are with the Treasurer. */
function Sent({ o, onAgain }) {
  return (
    <div className="card regstatus donate__result regstatus--wait" role="status">
      <Hourglass className="regstatus__icon" aria-hidden="true" />
      <div>
        <h3>{o.kind === 'DONATION' ? 'Thank you for your donation' : 'Your ticket order is received'}</h3>
        <p>We have received your payment details. We will verify the payment and email you {o.kind === 'DONATION' ? 'your donation receipt' : 'your e-ticket'} once it is verified.</p>
        <dl className="kv donate__kv">
          <dt>Reference no.</dt><dd className="mono strong">{o.refNo}</dd>
          {o.kind === 'TICKETS' && <><dt>Tickets</dt><dd>{o.items.map((l) => `${l.quantity} × ${l.name}`).join(', ')}</dd></>}
          <dt>Amount</dt><dd>{inr(o.amount)}</dd>
          <dt>Status</dt><dd>{o.statusLabel}</dd>
        </dl>
        <div className="donate__actions"><button type="button" className="btn" onClick={onAgain}>Make another payment</button></div>
      </div>
    </div>
  );
}

const TABS = [
  { id: 'DONATION', label: 'Donate', icon: HandHeart },
  { id: 'TICKETS', label: 'Buy tickets', icon: Ticket },
];

export default function DonationTickets() {
  const shop = useApi('/shop');
  // ?tab=tickets opens the Buy tickets tab (a direct link).
  const [tab, setTab] = useState(() => (new URLSearchParams(window.location.search).get('tab') === 'tickets' ? 'TICKETS' : 'DONATION'));
  const [sent, setSent] = useState(null);
  const [formKey, setFormKey] = useState(0); // a new, empty form after "Make another payment"
  useEffect(() => { if (sent) window.scrollTo({ top: document.querySelector('.donate-tabs')?.offsetTop - 120 || 0, behavior: 'smooth' }); }, [sent]);

  return (
    <>
      <PageHero crumbs={[{ label: 'Donation & Tickets' }]} eyebrow="Services" title="Donation & Tickets"
        lede="Support the District Bar Association, SAS Nagar, Mohali, and buy tickets online. Pay by UPI or bank transfer; we verify every payment." />
      <section className="section">
        <div className="wrap donate-wrap">
          <div className="pay-methods donate-tabs" role="tablist" aria-label="Donation & Tickets">
            {TABS.map((t) => (
              <button key={t.id} type="button" role="tab" className="pay-method" aria-selected={tab === t.id} aria-pressed={tab === t.id}
                onClick={() => { setTab(t.id); setSent(null); }}><t.icon /> {t.label}</button>
            ))}
          </div>
          {sent ? <Sent o={sent} onAgain={() => { setSent(null); setFormKey((k) => k + 1); }} />
            : shop.error ? <div className="note"><Info /><span>Could not load this page. <button className="link-btn" onClick={shop.reload}>Try again</button></span></div>
            : !shop.data ? <Loading />
            : <OrderForm key={`${tab}-${formKey}`} kind={tab} shop={shop.data} onSent={setSent} />}
        </div>
      </section>
    </>
  );
}

/** /donation-tickets/slip/:token — the link in the "verified" email: the e-ticket or donation receipt, to print or save as PDF. */
export function OrderSlipPage() {
  const { token } = useParams();
  const q = useApi(`/shop/slip/${encodeURIComponent(token)}`);
  const settings = useApi('/settings/public'); // the office address saved in Site Settings
  const office = mergeOffice(settings.data?.office);
  const o = q.data;
  const verified = o && ['VERIFIED', 'HANDED_OVER'].includes(o.status);
  const title = o?.kind === 'TICKETS' ? 'E-Ticket' : 'Donation receipt';
  const Icon = STATUS_ICON[o?.status] ?? Hourglass;

  // While this page is open, printing prints only the slip (styles: .receipt-sheet).
  useEffect(() => {
    if (!verified) return undefined;
    document.body.classList.add('print-receipt');
    return () => document.body.classList.remove('print-receipt');
  }, [verified]);

  return (
    <>
      <PageHero crumbs={[{ label: 'Donation & Tickets', to: '/donation-tickets' }, { label: o ? title : 'Receipt' }]} eyebrow="Donation & Tickets" title={o ? title : 'Your receipt'}
        lede={o ? `Reference no. ${o.refNo}` : undefined} />
      <section className="section">
        <div className="wrap donate-wrap">
          {q.error ? <div className="note" role="alert"><Info /><span>{q.error.message}</span></div>
            : !o || (verified && !(settings.data || settings.error)) ? <Loading />
            : verified ? (
              <>
                <div className="donate__actions donate__slip-actions">
                  <button type="button" className="btn btn--primary btn--lg" onClick={() => printSlip(o)}><Printer /> Print / Save as PDF</button>
                  <span className="renew__hint">To download it, choose <b>Save as PDF</b> in the print window.</span>
                </div>
                <div className="receipt-preview donate__slip"><OrderSlip order={o} office={office} /></div>
                {createPortal(<div className="receipt-sheet" aria-hidden="true"><OrderSlip order={o} office={office} /></div>, document.body)}
              </>
            ) : (
              <div className={`card regstatus donate__result regstatus--${o.status === 'REJECTED' ? 'bad' : 'wait'}`} role="status">
                <Icon className="regstatus__icon" aria-hidden="true" />
                <div>
                  <h3>{o.statusLabel}</h3>
                  <p>{o.status === 'REJECTED'
                    ? `The payment could not be verified${o.reason ? `: ${o.reason}` : '.'} If you have already paid, please send it again with a clear receipt.`
                    : 'This payment has not been verified yet.'}</p>
                </div>
              </div>
            )}
        </div>
      </section>
    </>
  );
}
