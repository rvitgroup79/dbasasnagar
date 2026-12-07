import { useState } from 'react';
import { Clock, Loader2, Mail, MapPin, Navigation, Phone, Send } from 'lucide-react';
import { site } from '../../config/site';
import { api } from '../../lib/api';
import { useOffice } from '../../lib/office';
import { PageHero, useToast } from '../../components/ui';
import Recaptcha from '../../components/Recaptcha';

export default function Contact() {
  const toast = useToast();
  const { addressLines, phone, phoneHref, email, hours } = useOffice();
  const [token, setToken] = useState(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [captchaKey, setCaptchaKey] = useState(0);

  const submit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const val = (k) => String(f.get(k) || '').trim();
    setBusy(true);
    try {
      await api.post('/contact', {
        name: val('name'),
        phone: val('phone') || undefined,
        email: val('email') || undefined,
        message: val('message'),
        recaptchaToken: token && token !== 'unavailable' ? token : undefined,
      });
      setSent(true);
      toast('Message sent. The Bar office will reply within two working days.');
      form.reset();
    } catch (err) {
      setSent(false);
      toast.error(err);
    } finally {
      // reCAPTCHA tokens are single-use: always get a fresh one for the next message.
      setBusy(false);
      setToken(null);
      setCaptchaKey((k) => k + 1);
    }
  };

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Contact' }]}
        eyebrow="Bar office"
        title="Contact the Association"
        lede="For association matters, membership information and website support — the Bar office is in the Judicial Courts Complex, Sector 76."
        photo="/images/courts-entrance.webp"
      />

      {/* Four plain tiles: where, call, write, when */}
      <section className="section--tight contact-tiles-section">
        <div className="wrap contact-tiles">
          <a className="contact-tile" href={site.mapDirections} target="_blank" rel="noreferrer">
            <span className="contact-tile__icon"><MapPin /></span>
            <span className="contact-tile__label">Visit us</span>
            <span className="contact-tile__value">{addressLines.join(', ')}</span>
          </a>
          {phone && (
            <a className="contact-tile" href={phoneHref}>
              <span className="contact-tile__icon"><Phone /></span>
              <span className="contact-tile__label">Call the Bar office</span>
              <span className="contact-tile__value strong">{phone}</span>
            </a>
          )}
          {email && (
            <a className="contact-tile" href={`mailto:${email}`}>
              <span className="contact-tile__icon"><Mail /></span>
              <span className="contact-tile__label">Email</span>
              <span className="contact-tile__value strong">{email}</span>
            </a>
          )}
          {hours.length > 0 && (
            <div className="contact-tile contact-tile--hours">
              <span className="contact-tile__icon"><Clock /></span>
              <span className="contact-tile__label">Office hours</span>
              <span className="contact-tile__value">
                {hours.map((h, i) => <span key={i} className="contact-tile__hours"><span>{h.days}</span>{h.time && <b>{h.time}</b>}</span>)}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Form + map */}
      <section className="section--tight" style={{ paddingTop: 0 }}>
        <div className="wrap contact-main">
          <div className="card contact-form">
            <div className="card__head"><div><h3>Send a message</h3><span className="muted">The Bar office replies within two working days.</span></div></div>
            <form className="card__pad" onSubmit={submit}>
              <div className="form-grid">
                <div className="field"><label htmlFor="c-name">Full name<span className="req">*</span></label><input id="c-name" name="name" className="input" required maxLength={120} autoComplete="name" /></div>
                <div className="field"><label htmlFor="c-phone">Mobile number<span className="req">*</span></label><input id="c-phone" name="phone" className="input" required maxLength={20} type="tel" inputMode="tel" placeholder="+91" autoComplete="tel" /></div>
                <div className="field span-2"><label htmlFor="c-email">Email</label><input id="c-email" name="email" className="input" maxLength={120} type="email" autoComplete="email" /></div>
                <div className="field span-2"><label htmlFor="c-msg">Message<span className="req">*</span></label><textarea id="c-msg" name="message" className="textarea" required maxLength={5000} rows={5} placeholder="How can the Association help? Members: please include your enrolment number." /></div>
                <div className="field span-2"><Recaptcha onChange={setToken} resetKey={captchaKey} /></div>
              </div>
              <div className="form-actions" style={{ marginTop: 18 }}>
                <button className="btn btn--primary btn--lg" type="submit" disabled={!token || busy}>{busy ? <Loader2 className="spin" /> : <Send />} {busy ? 'Sending…' : 'Send message'}</button>
                {!token && <span className="muted" style={{ fontSize: 'var(--fs-xs)' }}>Tick “I'm not a robot” to send.</span>}
                {sent && !busy && <span className="badge badge--ok">Sent</span>}
              </div>
            </form>
          </div>

          <div className="contact-mapcard">
            <div className="contact-map">
              <iframe title="Google Map — Judicial Courts Complex, Sector 76, SAS Nagar" src={site.mapEmbed} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
            </div>
            <a className="btn btn--dark btn--lg btn--block" href={site.mapDirections} target="_blank" rel="noreferrer"><Navigation /> Get directions in Google Maps</a>
          </div>
        </div>
      </section>
    </>
  );
}
