import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ArrowLeft, KeyRound, LogIn, ShieldCheck, Smartphone, Upload, User } from 'lucide-react';
import Brand from '../../components/Brand';
import Recaptcha from '../../components/Recaptcha';
import { PRACTICE_AREAS } from '../../data/members';
import { plans } from '../../data/misc';
import { inr } from '../../lib/dates';
import { useToast } from '../../components/ui';

function Visual({ quote, by }) {
  return (
    <aside className="auth__visual">
      <img src="/images/courts-complex-front.webp" alt="" />
      <Brand light large />
      <div className="auth__quote">
        <p>{quote}</p>
        <span>{by}</span>
      </div>
    </aside>
  );
}

export function Login() {
  const nav = useNavigate();
  const [role, setRole] = useState('advocate');
  const [mode, setMode] = useState('password');
  const [token, setToken] = useState(null);
  const [otpSent, setOtpSent] = useState(false);

  const submit = (e) => {
    e.preventDefault();
    // Later: POST /api/auth/login → session cookie / JWT, then route by role.
    nav(role === 'admin' ? '/admin' : '/diary');
  };

  return (
    <div className="auth">
      <Visual quote="Next dates, case history and the Bar's notices — ready before you reach the courts." by="Advocate e-Diary · District Bar Association, SAS Nagar" />
      <main className="auth__panel">
        <div className="auth__box">
          <div className="auth__mobile-brand"><Brand /></div>
          <Link to="/" className="link-arrow" style={{ marginBottom: 28, color: 'var(--muted)' }}><ArrowLeft /> Back to website</Link>
          <h1>Sign in</h1>
          <p>Use the enrolment number or mobile number registered with the Bar office.</p>

          <div className="segmented" role="group" aria-label="Account type" style={{ marginBottom: 24, width: '100%' }}>
            <button type="button" style={{ flex: 1, justifyContent: 'center' }} aria-pressed={role === 'advocate'} onClick={() => setRole('advocate')}><User /> Advocate</button>
            <button type="button" style={{ flex: 1, justifyContent: 'center' }} aria-pressed={role === 'admin'} onClick={() => setRole('admin')}><ShieldCheck /> Bar office (admin)</button>
          </div>

          <form onSubmit={submit} className="grid" style={{ gap: 18 }}>
            <div className="field">
              <label htmlFor="l-id">{role === 'admin' ? 'Admin username' : 'Enrolment no. or mobile number'}</label>
              <input id="l-id" className="input" required placeholder={role === 'admin' ? 'secretary' : 'P/1337/2015 or 98XXXXXXXX'} autoComplete="username" />
            </div>

            {mode === 'password' ? (
              <div className="field">
                <div className="pw-row"><label htmlFor="l-pw">Password</label><a href="#forgot" onClick={(e) => e.preventDefault()}>Forgot password?</a></div>
                <input id="l-pw" className="input" type="password" required autoComplete="current-password" />
              </div>
            ) : (
              <div className="field">
                <label htmlFor="l-otp">One-time password</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input id="l-otp" className="input mono" inputMode="numeric" maxLength={6} placeholder="6-digit OTP" required={otpSent} />
                  <button type="button" className="btn" onClick={() => setOtpSent(true)}>{otpSent ? 'Resend' : 'Send OTP'}</button>
                </div>
                {otpSent && <span className="field__hint">OTP sent by SMS / WhatsApp to the registered mobile number.</span>}
              </div>
            )}

            <Recaptcha onChange={setToken} />

            <label className="check"><input type="checkbox" defaultChecked /> Keep me signed in on this device</label>

            <button className="btn btn--primary btn--lg btn--block" type="submit" disabled={!token}><LogIn /> Sign in to {role === 'admin' ? 'admin panel' : 'Advocate Diary'}</button>
            {role === 'advocate' && (
              <button type="button" className="btn btn--ghost btn--block" onClick={() => setMode(mode === 'password' ? 'otp' : 'password')}>
                {mode === 'password' ? <><Smartphone /> Sign in with mobile OTP instead</> : <><KeyRound /> Use password instead</>}
              </button>
            )}
          </form>

          <p className="auth__switch">Not registered yet? <Link to="/register">Register as a member</Link></p>
          <p className="auth__switch" style={{ marginTop: 8, fontSize: 'var(--fs-xs)' }}>
            Design preview: tick the captcha and sign in with any details to explore the {role === 'admin' ? 'admin panel' : 'advocate dashboard'}.
          </p>
        </div>
      </main>
    </div>
  );
}

export function Register() {
  const nav = useNavigate();
  const toast = useToast();
  const [token, setToken] = useState(null);
  const [plan, setPlan] = useState('yearly');
  const [file, setFile] = useState(null);

  const submit = (e) => {
    e.preventDefault();
    // Later: POST /api/members/register (multipart, includes ID proof + captcha token).
    toast('Registration received. The Bar office will verify and activate your account.');
    nav('/login');
  };

  return (
    <div className="auth">
      <Visual quote="One registration gives you the case diary, the directory listing and the Bar's WhatsApp notices." by="Membership is verified against the Bar Council enrolment register." />
      <main className="auth__panel">
        <div className="auth__box auth__box--wide">
          <div className="auth__mobile-brand"><Brand /></div>
          <Link to="/" className="link-arrow" style={{ marginBottom: 28, color: 'var(--muted)' }}><ArrowLeft /> Back to website</Link>
          <h1>Register as a member</h1>
          <p>The Bar office checks every registration before the account is activated.</p>

          <form onSubmit={submit}>
            <div className="form-grid">
              <div className="field span-2"><label htmlFor="r-name">Full name (as on enrolment certificate)<span className="req">*</span></label><input id="r-name" className="input" required autoComplete="name" /></div>
              <div className="field"><label htmlFor="r-enr">Enrolment no.<span className="req">*</span></label><input id="r-enr" className="input mono" required placeholder="P/1234/2015" /></div>
              <div className="field"><label htmlFor="r-year">Year of enrolment<span className="req">*</span></label><input id="r-year" className="input" required inputMode="numeric" maxLength={4} placeholder="2015" /></div>
              <div className="field span-2"><label htmlFor="r-since">Member of DBA SAS Nagar since<span className="req">*</span></label><input id="r-since" className="input" required type="date" /><span className="field__hint">Members are Provisional for the first two years, then Regular. This status is seen only by the Bar office and signed-in members.</span></div>
              <div className="field"><label htmlFor="r-mob">Mobile (WhatsApp)<span className="req">*</span></label><input id="r-mob" className="input" required type="tel" placeholder="+91" autoComplete="tel" /></div>
              <div className="field"><label htmlFor="r-email">Email<span className="req">*</span></label><input id="r-email" className="input" required type="email" autoComplete="email" /></div>
              <div className="field"><label htmlFor="r-ch">Chamber no.</label><input id="r-ch" className="input" placeholder="e.g. 41" /></div>
              <div className="field"><label htmlFor="r-area">Main practice area</label>
                <select id="r-area" className="select">{PRACTICE_AREAS.map((a) => <option key={a}>{a}</option>)}</select>
              </div>
              <div className="field span-2">
                <span className="field__label">Enrolment certificate / Bar Council ID<span className="req">*</span></span>
                <label className="dropzone">
                  <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] || null)} />
                  <Upload />
                  <strong>{file ? file.name : 'Upload a scan or photo'}</strong>
                  <span>PDF, JPG or PNG · up to 5 MB</span>
                </label>
              </div>
              <div className="field span-2">
                <span className="field__label">Subscription plan</span>
                <div className="plan-grid">
                  {plans.map((p) => (
                    <button type="button" key={p.id} className="plan" aria-pressed={plan === p.id} onClick={() => setPlan(p.id)}>
                      {p.featured && <span className="badge badge--sandstone badge--plain">Best value</span>}
                      <span className="plan__name">{p.name}</span>
                      <span className="plan__price">{inr(p.amount)}<small> / {p.period}</small></span>
                      <span className="plan__note">{p.note}</span>
                    </button>
                  ))}
                </div>
                <span className="field__hint">Amounts are illustrative and will be finalised by the association. You pay after your account is approved.</span>
              </div>
              <div className="field span-2"><Recaptcha onChange={setToken} /></div>
              <label className="check span-2"><input type="checkbox" required /> I confirm the details are correct and agree to my name, enrolment number, chamber and practice area being listed in the members' e-Directory.</label>
            </div>
            <button className="btn btn--primary btn--lg btn--block" style={{ marginTop: 24 }} type="submit" disabled={!token}>Submit registration</button>
          </form>
          <p className="auth__switch">Already registered? <Link to="/login">Sign in</Link></p>
        </div>
      </main>
    </div>
  );
}
