// Services → Online Membership Forms (/membership-fees): the registration form with the Provisional period
// plans. Services → Online Subscription Fees (/online-payment): the ways to pay the
// Association (from the member's own e-Diary → Pay Subscription) and the court fee portals.
import { Link } from 'react-router';
import {
  ArrowUpRight, Building2, CreditCard, Info, Lock, Phone, Receipt, ShieldCheck, Smartphone,
} from 'lucide-react';
import { useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useOffice } from '../../lib/office';
import { links } from '../../config/site';
import { PageHero } from '../../components/ui';
import { RegisterForm } from './Auth';

const PAY = '/diary/payments'; // signs the member in first, then comes back here

/** "Pay at the Bar office" with the office phone and hours from Site Settings. */
function OfficeNote() {
  const { phone, phoneHref, hours } = useOffice();
  return (
    <div className="payinfo__office">
      <h4>Pay at the Bar office</h4>
      <p>You can also pay in cash or by cheque at the Bar office, Judicial Courts Complex.</p>
      {hours.length > 0 && (
        <ul className="payinfo__hours">
          {hours.map((h) => <li key={h.days}><span>{h.days}</span>{h.time && <span>{h.time}</span>}</li>)}
        </ul>
      )}
      {phone && <a className="payinfo__phone" href={phoneHref}><Phone /> {phone}</a>}
    </div>
  );
}

function PayNowCard() {
  const { user } = useAuth();
  return (
    <aside className="card payinfo__aside">
      <h3>Pay now</h3>
      <p>Members pay from their own Advocate e-Diary, so the payment is credited to the right member.</p>
      <Link className="btn btn--primary btn--lg btn--block" to={PAY}><Lock /> {user ? 'Pay subscription' : 'Sign in to pay'}</Link>
      {!user && <p className="payinfo__small">Not a member yet? <Link to="/register">Register as a member</Link></p>}
      <hr className="divider" />
      <OfficeNote />
    </aside>
  );
}

export function MembershipFees() {
  const { user } = useAuth();
  const officeLogin = Boolean(user && !user.enrolment); // a Bar office login: no subscription of its own

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Services' }, { label: 'Online Membership Forms' }]}
        eyebrow="Services"
        title="Online membership forms"
        lede="New members register here and choose a Provisional period plan. Once approved, you pay from your Advocate e-Diary, where every receipt stays."
      />
      <section className="section--tight">
        <div className="wrap fees">
          {/* New members start in the Provisional period: they register here, with its plans in the form. */}
          {user ? (
            <div className="fees__block">
              <h2>You are signed in</h2>
              {officeLogin ? (
                <p className="fees__intro">This is a Bar office login. Members pay from their own Advocate e-Diary.</p>
              ) : (
                <>
                  <p className="fees__intro">Pay Subscription in your e-Diary shows the plans of your fee category.</p>
                  <Link className="btn btn--primary btn--lg" to={PAY}><Lock /> Go to Pay Subscription</Link>
                </>
              )}
            </div>
          ) : (
            <div className="fees__block" id="register">
              <h2>Register as a new member</h2>
              <p className="fees__intro">The Secretary checks every registration and the President gives the final approval. Then you sign in and pay from your e-Diary.</p>
              <div className="card fees__register">
                <RegisterForm feeCategories={['PROVISIONAL']} />
                <p className="payinfo__more">Already registered? <Link to="/login">Sign in</Link></p>
              </div>
            </div>
          )}

          <div className="fees__block">
            <h2>How to pay online</h2>
            <ol className="payinfo__steps fees__steps">
              <li><strong>Sign in</strong><span>To the Advocate e-Diary, with your enrolment or mobile number and your password.</span></li>
              <li><strong>Choose a plan</strong><span>Pay Subscription shows the plans of your fee category and the period you are paying for.</span></li>
              <li><strong>Pay</strong><span>By UPI: scan the QR code with any UPI app, then enter the UTR (reference) number.</span></li>
              <li><strong>Get your receipt</strong><span>A UPI payment is confirmed when the Treasurer has checked the UTR. The receipt is then in Pay Subscription.</span></li>
            </ol>
            <p className="payinfo__more">Paying something other than the subscription? See <Link to="/online-payment">Online subscription fees</Link>.</p>
          </div>
        </div>
      </section>
    </>
  );
}

export function OnlinePayment() {
  const methodsQ = useApi('/payments/methods');
  const m = methodsQ.data;
  // Only the ways that work now: card and netbanking appear once the payment gateway (Razorpay) is set up.
  const ways = [
    { key: 'upi', icon: Smartphone, title: 'UPI', text: 'Scan the QR code with any UPI app: Google Pay, PhonePe, Paytm or your bank’s app.', on: m?.upi },
    { key: 'card', icon: CreditCard, title: 'Card', text: 'Debit or credit card, through the secure payment gateway.', on: m?.razorpay },
    { key: 'nb', icon: Building2, title: 'Netbanking', text: 'Pay from your bank account, through the secure payment gateway.', on: m?.razorpay },
  ].filter((w) => w.on);
  const none = m && !m.upi && !m.razorpay;
  const court = [links.ePay, links.courtFee];

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Services' }, { label: 'Online Subscription Fees' }]}
        eyebrow="Services"
        title="Online subscription fees"
        lede="Pay the Association online from your Advocate e-Diary, and find the official portals for court fees, fines and deposits."
      />
      <section className="section--tight">
        <div className="wrap payinfo">
          <div className="payinfo__main">
            <h2>Payments to the Association</h2>
            <p className="payinfo__intro">Your membership subscription is paid online from Pay Subscription in your Advocate e-Diary. See <Link to="/membership-fees">online membership forms</Link> for the amounts.</p>
            {ways.length > 0 && (
              <div className={`payinfo__ways${ways.length === 1 ? ' payinfo__ways--one' : ''}`}>
                {ways.map(({ key, icon: I, title, text }) => (
                  <div key={key} className="payinfo__way">
                    <span className="payinfo__way-icon"><I /></span>
                    <span className="payinfo__way-body"><strong>{title}</strong><span>{text}</span></span>
                  </div>
                ))}
              </div>
            )}
            {none && <div className="note"><Info /><span>Online payment is being set up. Until then, please pay at the Bar office.</span></div>}

            <h2>Court fees, fines and deposits</h2>
            <p className="payinfo__intro">These are paid on the official government portals, not to the Association.</p>
            <div className="link-grid payinfo__links">
              {court.map((l) => (
                <a key={l.href} className="link-card" href={l.href} target="_blank" rel="noreferrer">
                  <ArrowUpRight className="link-card__arrow" />
                  <strong>{l.label}</strong>
                  <span>{l.note}</span>
                  <span className="link-card__host">{new URL(l.href).hostname}</span>
                </a>
              ))}
            </div>

            <h2>Pay safely</h2>
            <ul className="payinfo__facts">
              <li><ShieldCheck /><span>Pay the Association only from your Advocate e-Diary or at the Bar office.</span></li>
              <li><Lock /><span>The Association never asks for your UPI PIN, OTP or card details by phone, WhatsApp or email.</span></li>
              <li><Receipt /><span>Keep the UTR / reference number until your receipt appears. Every receipt has a number starting with TXN.</span></li>
            </ul>
          </div>
          <PayNowCard />
        </div>
      </section>
    </>
  );
}
