// Services → Online Membership Forms (/membership-fees): the registration form with the Provisional period
// plans, and beside it the steps that follow. Services → Online Subscription Fees (/online-payment): renewing an expired
// membership (Renewal.jsx).
import { Link } from 'react-router';
import { Lock, Phone, Receipt, ShieldCheck } from 'lucide-react';
import { useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useOffice } from '../../lib/office';
import { PageHero } from '../../components/ui';
import { RegisterForm } from './Auth';
import RenewalForm from './Renewal';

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

/** Beside the renewal form: for members who are not here to renew an expired membership. */
function OtherWaysCard() {
  const { user } = useAuth();
  return (
    <aside className="card payinfo__aside">
      <h3>Not expired yet?</h3>
      <p>Pay your subscription ahead, and download your receipts, in your Advocate e-Diary.</p>
      <Link className="btn btn--block" to={PAY}><Lock /> {user ? 'Pay subscription' : 'Sign in to pay'}</Link>
      {!user && <p className="payinfo__small">New to the Bar? <Link to="/membership-fees">Register as a new member</Link></p>}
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
        lede="New members register here and choose a Provisional period plan. We email you how to pay once the Secretary has approved your registration."
      />
      <section className="section--tight">
        <div className="wrap payinfo fees">
          {/* New members start in the Provisional period: they register here, with its plans in the form. */}
          {user ? (
            <div className="card fees__card">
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
            <div className="card fees__card" id="register">
              <h2>Register as a new member</h2>
              <p className="fees__intro">Fill in the form and upload your enrolment certificate. You can sign in after the President’s final approval.</p>
              <RegisterForm feeCategories={['PROVISIONAL']} />
              <p className="payinfo__more fees__signin">Already registered? <Link to="/login">Sign in</Link></p>
            </div>
          )}

          <aside className="card payinfo__aside">
            <h2 className="fees__next">What happens next</h2>
            <ol className="fees__steps">
              <li><strong>Secretary’s approval</strong><span>You get a reference number by email. The Secretary checks your registration, and we email you as soon as it is approved.</span></li>
              <li><strong>Pay the membership fee</strong><span>The email has a UPI QR code. Pay with any UPI app, then upload the payment receipt.</span></li>
              <li><strong>Payment verified</strong><span>The Treasurer checks the payment. If something is wrong, we email you the reason and you can send it again.</span></li>
              <li><strong>President’s final approval</strong><span>You get your Member ID (BAM number) and your account becomes active. We email you, and you can sign in to the Advocate e-Diary.</span></li>
            </ol>
            <p className="payinfo__more">Already a member? If your membership has expired, <Link to="/online-payment">renew it online</Link>. If not, pay from your e-Diary.</p>
          </aside>
        </div>
      </section>
    </>
  );
}

export function OnlinePayment() {
  const methodsQ = useApi('/payments/methods');

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Services' }, { label: 'Online Subscription Fees' }]}
        eyebrow="Online payment"
        title="Renew your membership"
        lede="For existing members whose membership has expired: find your record, choose a plan, pay, and send your payment receipt."
      />
      <section className="section--tight">
        <div className="wrap payinfo">
          <div className="payinfo__main">
            <RenewalForm card={methodsQ.data?.razorpay} />

            <h2>Pay safely</h2>
            <ul className="payinfo__facts">
              <li><ShieldCheck /><span>Pay the Association only on this page, from your Advocate e-Diary, or at the Bar office.</span></li>
              <li><Lock /><span>The Association never asks for your UPI PIN, OTP or card details by phone, WhatsApp or email.</span></li>
              <li><Receipt /><span>Keep the UTR / reference number until your payment is confirmed. Every receipt has a number starting with TXN.</span></li>
            </ul>
          </div>
          <OtherWaysCard />
        </div>
      </section>
    </>
  );
}
