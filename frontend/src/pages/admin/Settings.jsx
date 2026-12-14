import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Link } from 'react-router';
import { Building2, CheckCircle2, Clock, CreditCard, IndianRupee, Mail, MapPin, Megaphone, MessageCircle, Phone, Plug, RotateCcw, Save, UserPlus } from 'lucide-react';
import { api, useApi } from '../../lib/api';
import { channelLink } from '../../lib/channel';
import { mergeOffice, officeView } from '../../lib/office';
import QrCode from '../../components/QrCode';
import { AppHead, Async, useToast } from '../../components/ui';

// Admin → Site Settings (President): the Bar office's contact details and WhatsApp Channel shown on
// the website, the UPI details members pay to, and which server integrations are set up.

const OFFICE_KEYS = ['address', 'phone', 'whatsapp', 'email', 'hours'];
const BANK_KEYS = ['accountNo', 'ifsc', 'bankName', 'accountName'];
const PAYMENT_KEYS = ['upiId', 'payeeName', ...BANK_KEYS];
const CHANNEL_KEYS = ['channelUrl'];
const ALERT_KEYS = ['registrationEmail'];
const FIELDS = [...OFFICE_KEYS, ...ALERT_KEYS, ...CHANNEL_KEYS, ...PAYMENT_KEYS]; // page order: the first field with a problem gets the cursor
const MAX = { address: 300, phone: 40, whatsapp: 40, email: 120, hours: 300, registrationEmail: 120, channelUrl: 500, upiId: 80, payeeName: 80, accountNo: 30, ifsc: 20, bankName: 120, accountName: 80 };
const UPI_RE = /^[\w.-]+@[\w.-]+$/;
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const hasWords = (s) => /[\p{L}\p{N}]/u.test(s);
const digitCount = (s) => s.replace(/\D/g, '').length;
const phoneOk = (s, min) => /^\+?[\d\s()-]+$/.test(s) && digitCount(s) >= min && digitCount(s) <= 15;

const trimAll = (v) => Object.fromEntries(FIELDS.map((k) => [k, String(v[k] ?? '').trim()]));
const changed = (v, base, keys) => keys.some((k) => v[k] !== base[k]);

/** The same rules the server applies. v: trimmed values. */
function checkSettings(v) {
  const errs = {};
  const tooLong = (k) => v[k].length > MAX[k] && (errs[k] = `Use at most ${MAX[k]} characters.`);
  if (!v.address || !hasWords(v.address)) errs.address = 'Enter the office address.'; else tooLong('address');
  if (v.phone && !tooLong('phone') && !phoneOk(v.phone, 6)) errs.phone = 'Enter a phone number, e.g. +91 172 000 0000.';
  if (v.whatsapp && !tooLong('whatsapp') && !phoneOk(v.whatsapp, 10)) errs.whatsapp = 'Enter a mobile number with the country code, e.g. +91 98765 43210.';
  if (v.email && !tooLong('email') && !EMAIL_RE.test(v.email)) errs.email = 'Enter a valid email address, e.g. office@example.com.';
  tooLong('hours');
  if (v.registrationEmail && !tooLong('registrationEmail') && !EMAIL_RE.test(v.registrationEmail)) errs.registrationEmail = 'Enter a valid email address, e.g. office@example.com.';
  if (v.channelUrl && !tooLong('channelUrl') && !channelLink(v.channelUrl)) errs.channelUrl = 'Enter the channel’s link, e.g. https://whatsapp.com/channel/…';
  if (v.upiId && !tooLong('upiId') && !UPI_RE.test(v.upiId)) errs.upiId = 'Enter a UPI ID like name@bank, e.g. dbasasnagar@okaxis.';
  if (!v.payeeName || !hasWords(v.payeeName)) errs.payeeName = 'Enter the payee name.'; else tooLong('payeeName');
  if (BANK_KEYS.some((k) => v[k])) { // bank transfer: all of it, or nothing
    if (!v.accountNo) errs.accountNo = 'Enter the account number.';
    else if (!/^\d{9,18}$/.test(v.accountNo.replace(/\s+/g, ''))) errs.accountNo = 'Enter the account number: 9 to 18 digits.';
    if (!v.ifsc) errs.ifsc = 'Enter the IFSC.';
    else if (!IFSC_RE.test(v.ifsc)) errs.ifsc = 'Enter the 11-character IFSC, e.g. SBIN0001234.';
    if (!v.bankName) errs.bankName = 'Enter the bank and branch.';
  }
  return errs;
}

const INTEGRATIONS = [
  { key: 'whatsapp', icon: MessageCircle, name: 'WhatsApp', via: 'Meta Cloud API', on: 'Notices can be sent to each member on WhatsApp (paid).', onlyOn: true }, // not used: the free WhatsApp Channel is
  { key: 'razorpay', icon: CreditCard, name: 'Online payments', via: 'Razorpay', on: 'Members can pay by card, UPI or netbanking.', off: 'Members pay by UPI QR and submit the UTR.' },
  { key: 'email', icon: Mail, name: 'Email', via: 'SMTP', on: 'Sign-in details for new members and replies to Contact messages are sent by email.', off: 'No emails are sent: no sign-in emails for new members, no replies by email.' },
];

export default function Settings() {
  const q = useApi('/admin/settings');
  return (
    <>
      <AppHead title="Site Settings" sub="Contact details, payment details and integrations used across the website. Fields marked * are required." />
      <Async state={q}>{(s) => <SettingsForm s={s} />}</Async>
    </>
  );
}

function SettingsForm({ s }) {
  const toast = useToast();
  // What the website shows now: saved values, plus built-in details for fields never saved.
  // Never-saved payment details: the server's defaults (no UPI ID, the Association's name).
  const [base, setBase] = useState(() => trimAll({ ...mergeOffice(s.office), ...s.alerts, ...s.channel, ...s.payment, upiId: s.payment?.upiId ?? '', payeeName: s.payment?.payeeName ?? 'District Bar Association SAS Nagar' }));
  const [v, setV] = useState(base);
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const formRef = useRef(null);
  const now = trimAll(v);
  const officeDirty = changed(now, base, OFFICE_KEYS);
  const paymentDirty = changed(now, base, PAYMENT_KEYS);
  const alertsDirty = changed(now, base, ALERT_KEYS);
  const channelDirty = changed(now, base, CHANNEL_KEYS);
  const dirty = officeDirty || alertsDirty || channelDirty || paymentDirty;

  // Leaving or reloading the page with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) return undefined;
    const stop = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', stop);
    return () => window.removeEventListener('beforeunload', stop);
  }, [dirty]);

  const set = (k) => (e) => {
    const value = e.target.value;
    setV((x) => ({ ...x, [k]: value }));
    if (fieldErrors[k]) setFieldErrors((errs) => { const n = { ...errs }; delete n[k]; return n; });
  };
  const showFieldErrors = (errs) => {
    setFieldErrors(errs);
    const first = FIELDS.find((k) => errs[k]);
    requestAnimationFrame(() => formRef.current?.elements.namedItem(first)?.focus());
  };
  const invalid = (k) => (fieldErrors[k] ? { 'aria-invalid': true, 'aria-describedby': `st-err-${k}` } : {});
  const errorFor = (k) => fieldErrors[k] && <span id={`st-err-${k}`} className="field__error">{fieldErrors[k]}</span>;
  const input = (k) => ({ name: k, value: v[k], onChange: set(k), maxLength: MAX[k], ...invalid(k) });
  // Text boxes grow with their lines (3 to 8 rows).
  const rowsFor = (k) => Math.min(8, Math.max(3, v[k].split('\n').length + 1));

  const discard = () => { setV(base); setFieldErrors({}); };
  const save = async (e) => {
    e.preventDefault();
    if (!dirty || busy) return;
    // Only the parts being saved are checked (and sent).
    const sending = [...(officeDirty ? OFFICE_KEYS : []), ...(alertsDirty ? ALERT_KEYS : []), ...(channelDirty ? CHANNEL_KEYS : []), ...(paymentDirty ? PAYMENT_KEYS : [])];
    const errs = Object.fromEntries(Object.entries(checkSettings(now)).filter(([k]) => sending.includes(k)));
    if (Object.keys(errs).length) { showFieldErrors(errs); return; }
    const officePart = Object.fromEntries(OFFICE_KEYS.map((k) => [k, now[k]]));
    const channelPart = { channelUrl: channelLink(now.channelUrl) ?? '' }; // only the link, also from WhatsApp's share text
    let saved = {}; // the parts saved so far
    setBusy(true);
    try {
      // Blank office fields are saved as "" so the website hides them.
      if (officeDirty) { await api.put('/admin/settings/office', officePart); saved = { ...saved, ...officePart }; }
      if (alertsDirty) { await api.put('/admin/settings/alerts', { registrationEmail: now.registrationEmail }); saved = { ...saved, registrationEmail: now.registrationEmail }; }
      if (channelDirty) { await api.put('/admin/settings/channel', channelPart); saved = { ...saved, ...channelPart }; }
      if (paymentDirty) await api.put('/admin/settings/payment', Object.fromEntries(PAYMENT_KEYS.map((k) => [k, now[k]])));
      const after = { ...now, ...saved };
      setBase(after);
      setV(after);
      setFieldErrors({});
      toast('Settings saved. The website shows the new details now.');
    } catch (err) {
      const details = Array.isArray(err.details) ? err.details : [];
      if (details.length && details.every((d) => FIELDS.includes(d.field))) {
        const errs2 = {};
        details.forEach((d) => { errs2[d.field] ??= d.message; });
        showFieldErrors(errs2);
      } else {
        toast.error(err);
      }
      // Parts saved before another one failed stay saved.
      setBase((b) => ({ ...b, ...saved }));
    } finally {
      setBusy(false);
    }
  };

  const req = <span className="req" aria-hidden="true">*</span>;
  return (
    <form ref={formRef} className="card settings-form" onSubmit={save} noValidate>
      <section className="settings-section">
        <div className="settings-section__intro">
          <h3><span className="settings-section__icon"><Building2 /></span> Association contact</h3>
          <p>Shown on the website: footer, homepage, Contact page, Help and menu. Leave a field empty to hide it.</p>
          <ContactPreview v={v} />
        </div>
        <div className="form-grid">
          <div className="field span-2"><label htmlFor="st-a">Address{req}</label>
            <textarea id="st-a" className="textarea settings-text" rows={rowsFor('address')} {...input('address')} />
            {errorFor('address') || <span className="field__hint">Each line is shown on its own line.</span>}
          </div>
          <div className="field"><label htmlFor="st-p">Phone</label>
            <input id="st-p" className="input" type="tel" inputMode="tel" autoComplete="off" placeholder="+91 172 000 0000" {...input('phone')} />
            {errorFor('phone') || <span className="field__hint">Shown with a Call button.</span>}
          </div>
          <div className="field"><label htmlFor="st-w">WhatsApp number</label>
            <input id="st-w" className="input" type="tel" inputMode="tel" autoComplete="off" placeholder="+91 98765 43210" {...input('whatsapp')} />
            {errorFor('whatsapp') || <span className="field__hint">With the country code. Not shown on the website now.</span>}
          </div>
          <div className="field span-2"><label htmlFor="st-e">Email</label>
            <input id="st-e" className="input" type="email" inputMode="email" autoComplete="off" placeholder="office@example.com" {...input('email')} />
            {errorFor('email') || <span className="field__hint">Also shown at the bottom of emails the website sends.</span>}
          </div>
          <div className="field span-2"><label htmlFor="st-h">Office hours</label>
            <textarea id="st-h" className="textarea settings-text" rows={rowsFor('hours')} placeholder={'Monday – Friday: 9:00 am – 5:00 pm\nSaturday: 9:00 am – 1:00 pm'} {...input('hours')} />
            {errorFor('hours') || <span className="field__hint">One line per row, as “Days: time”.</span>}
          </div>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section__intro">
          <h3><span className="settings-section__icon"><UserPlus /></span> New registrations</h3>
          <p>When someone registers as a member on the website, an email with their details goes to the President and the Secretary (at the email address in their own accounts) and to this address. It is not shown on the website.</p>
        </div>
        <div className="form-grid">
          <div className="field span-2"><label htmlFor="st-re">Admin email</label>
            <input id="st-re" className="input" type="email" inputMode="email" autoComplete="off" placeholder="office@example.com" {...input('registrationEmail')} />
            {errorFor('registrationEmail') || <span className="field__hint">{s.integrations?.email ? `If empty, ${s.sendsFrom} gets the email instead.` : 'Email is not set up on the server yet, so nothing is sent.'}</span>}
          </div>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section__intro">
          <h3><span className="settings-section__icon"><Megaphone /></span> WhatsApp Channel</h3>
          <p>The Association’s free, public channel. With the link saved, a “Follow our channel” button is shown on the website, in the e-Diary and in emails. Notices are posted by hand from <Link to="/admin/announcements">Send WhatsApp / Notice</Link>.</p>
        </div>
        <div className="form-grid">
          <div className="field span-2"><label htmlFor="st-ch">Channel link</label>
            <input id="st-ch" className="input" type="text" inputMode="url" autoComplete="off" spellCheck={false} placeholder="https://whatsapp.com/channel/…" {...input('channelUrl')} />
            {errorFor('channelUrl') || <span className="field__hint">In WhatsApp, open your channel’s info page and copy its link. Leave empty to hide the button.</span>}
          </div>
          {channelLink(now.channelUrl) && (
            <div className="upi-check span-2">
              <QrCode text={channelLink(now.channelUrl)} label="Test QR code for the WhatsApp Channel" />
              <div>
                <strong>Check the link</strong>
                <p>Scan this with your phone, or <a href={channelLink(now.channelUrl)} target="_blank" rel="noreferrer">open it here</a>: it should show the Association’s channel.</p>
                <span className="mono">{channelLink(now.channelUrl)}</span>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section__intro">
          <h3><span className="settings-section__icon"><IndianRupee /></span> Subscription payments</h3>
          <p>Members pay to this UPI ID by QR code, then submit the UTR for the office to verify. The bank account is a second way to pay when a member renews an expired membership online.</p>
        </div>
        <div className="form-grid">
          <div className="field"><label htmlFor="st-upi">UPI ID</label>
            <input id="st-upi" className="input mono" autoComplete="off" spellCheck={false} placeholder="name@bank" {...input('upiId')} />
            {errorFor('upiId') || <span className="field__hint">Leave empty to turn off paying by UPI QR.</span>}
          </div>
          <div className="field"><label htmlFor="st-pn">Payee name{req}</label>
            <input id="st-pn" className="input" autoComplete="off" {...input('payeeName')} />
            {errorFor('payeeName') || <span className="field__hint">The name members see in their UPI app.</span>}
          </div>
          <UpiCheck upiId={now.upiId} payeeName={now.payeeName} />
          <div className="field"><label htmlFor="st-ba">Bank account number</label>
            <input id="st-ba" className="input mono" inputMode="numeric" autoComplete="off" {...input('accountNo')} />
            {errorFor('accountNo') || <span className="field__hint">Leave the bank details empty to turn off bank transfer.</span>}
          </div>
          <div className="field"><label htmlFor="st-if">IFSC</label>
            <input id="st-if" className="input mono" autoComplete="off" spellCheck={false} placeholder="SBIN0001234" {...input('ifsc')} />
            {errorFor('ifsc')}
          </div>
          <div className="field"><label htmlFor="st-bn">Bank and branch</label>
            <input id="st-bn" className="input" autoComplete="off" placeholder="State Bank of India, Sector 76" {...input('bankName')} />
            {errorFor('bankName')}
          </div>
          <div className="field"><label htmlFor="st-an">Account name</label>
            <input id="st-an" className="input" autoComplete="off" {...input('accountName')} />
            {errorFor('accountName') || <span className="field__hint">Leave empty to use the payee name.</span>}
          </div>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section__intro">
          <h3><span className="settings-section__icon"><Plug /></span> Integrations</h3>
          <p>Keys are stored on the server (environment settings), never in the browser. Ask the website developer to change them.</p>
        </div>
        <ul className="integrations">
          {INTEGRATIONS.filter((x) => !x.onlyOn || s.integrations?.[x.key]).map(({ key, icon: Icon, name, via, on, off }) => {
            const ok = Boolean(s.integrations?.[key]);
            return (
              <li key={key} className={`integration${ok ? ' is-on' : ''}`}>
                <span className="integration__icon"><Icon /></span>
                <div className="integration__body">
                  <div className="integration__head"><strong>{name}</strong><span>{via}</span></div>
                  <span className={`badge badge--${ok ? 'ok' : 'warn'}`}>{ok ? 'Connected' : 'Not configured'}</span>
                  <p>{ok ? on : off}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <div className={`settings-bar${dirty ? ' is-dirty' : ''}`}>
        <span className="settings-bar__state" role="status">
          {dirty ? <><i aria-hidden="true" /> Unsaved changes</> : <><CheckCircle2 /> All changes saved</>}
        </span>
        <div className="form-actions">
          {dirty && <button className="btn" type="button" onClick={discard} disabled={busy}><RotateCcw /> Discard</button>}
          <button className="btn btn--primary" type="submit" disabled={!dirty || busy}><Save /> {busy ? 'Saving…' : 'Save settings'}</button>
        </div>
      </div>
    </form>
  );
}

/** How the contact details look on the website, as they are typed. */
function ContactPreview({ v }) {
  const o = officeView(v);
  const empty = !o.addressLines.length && !o.phone && !o.whatsapp && !o.email && !o.hours.length;
  return (
    <div className="settings-preview" aria-label="Preview of the contact details on the website">
      <span className="settings-preview__label">Preview · as on the website</span>
      {empty && <p className="settings-preview__empty">Nothing is shown.</p>}
      {o.addressLines.length > 0 && <p className="settings-preview__row"><MapPin /><span>{o.addressLines.map((l, i) => <span key={i}>{l}</span>)}</span></p>}
      {o.phone && <p className="settings-preview__row"><Phone /><span>{o.phone}</span></p>}
      {o.whatsapp && <p className="settings-preview__row"><MessageCircle /><span>{o.whatsapp}</span></p>}
      {o.email && <p className="settings-preview__row"><Mail /><span>{o.email}</span></p>}
      {o.hours.length > 0 && (
        <div className="settings-preview__row"><Clock />
          <dl className="settings-preview__hours">
            {o.hours.map((h, i) => <div key={i}><dt>{h.days}</dt>{h.time && <dd>{h.time}</dd>}</div>)}
          </dl>
        </div>
      )}
    </div>
  );
}

/** A test QR for the UPI ID typed (no amount): scanning it shows the payee in a UPI app. */
function UpiCheck({ upiId, payeeName }) {
  const [svg, setSvg] = useState('');
  const ready = UPI_RE.test(upiId) && upiId.length <= MAX.upiId && hasWords(payeeName);
  const link = ready ? `upi://pay?${new URLSearchParams({ pa: upiId, pn: payeeName, cu: 'INR' })}` : '';
  useEffect(() => {
    let live = true;
    if (!link) { setSvg(''); return undefined; }
    QRCode.toString(link, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#16202A', light: '#FFFFFF' } })
      .then((x) => { if (live) setSvg(x); })
      .catch(() => { if (live) setSvg(''); });
    return () => { live = false; };
  }, [link]);
  if (!link) return null;
  return (
    <div className="upi-check span-2">
      <div className="upi-check__code" role="img" aria-label={`Test QR code for ${upiId}`} dangerouslySetInnerHTML={{ __html: svg }} />
      <div>
        <strong>Check before members pay</strong>
        <p>Scan this with a UPI app on your phone: it should show <b>{payeeName}</b> as the payee. Close it without paying.</p>
        <span className="mono">{upiId}</span>
      </div>
    </div>
  );
}
