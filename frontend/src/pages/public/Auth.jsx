import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { ArrowLeft, Info, LogIn, ShieldCheck, Upload, User } from 'lucide-react';
import Brand from '../../components/Brand';
import Recaptcha from '../../components/Recaptcha';
import { PRACTICE_AREAS } from '../../config/constants';
import { inr } from '../../lib/dates';
import { api, formData, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Loading, useToast } from '../../components/ui';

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

/** Only follow ?next= to pages inside this site. */
const safeNext = (next) => (next && next.startsWith('/') && !next.startsWith('//') ? next : null);

export function Login() {
  const nav = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const { user, loading, login } = useAuth();
  const [role, setRole] = useState(params.get('as') === 'admin' ? 'admin' : 'advocate');
  const [token, setToken] = useState(null);
  const [resetKey, setResetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const next = safeNext(params.get('next'));

  if (loading) return <div className="page-loading"><Loading label="Checking your sign-in…" /></div>;
  if (user) return <Navigate to={next || (user.isAdmin ? '/admin' : '/diary')} replace />;

  const submit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      // The server refuses an account that doesn't belong to the chosen tab.
      const res = await login({ identifier: f.get('identifier'), password: f.get('password'), recaptchaToken: token === 'unavailable' ? undefined : token, as: role });
      toast(`Welcome, ${res.user.name}.`);
      nav(next && (!next.startsWith('/admin') || res.user.isAdmin) ? next : res.redirect, { replace: true });
    } catch (err) {
      setError(err.message);
      setResetKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <Visual quote="Next dates, case history and the Bar's notices — ready before you reach the courts." by="Advocate e-Diary · District Bar Association, SAS Nagar" />
      <main className="auth__panel">
        <div className="auth__box">
          <div className="auth__mobile-brand"><Brand /></div>
          <Link to="/" className="link-arrow" style={{ marginBottom: 28, color: 'var(--muted)' }}><ArrowLeft /> Back to website</Link>
          <h1>Sign in</h1>
          <p>Use the enrolment number, mobile number or email registered with the Bar office.</p>

          <div className="segmented" role="group" aria-label="Account type" style={{ marginBottom: 24, width: '100%' }}>
            <button type="button" style={{ flex: 1, justifyContent: 'center' }} aria-pressed={role === 'advocate'} onClick={() => { setRole('advocate'); setError(''); }}><User /> Advocate</button>
            <button type="button" style={{ flex: 1, justifyContent: 'center' }} aria-pressed={role === 'admin'} onClick={() => { setRole('admin'); setError(''); }}><ShieldCheck /> Bar office (admin)</button>
          </div>

          <form onSubmit={submit} className="grid" style={{ gap: 18 }}>
            <div className="field">
              <label htmlFor="l-id">{role === 'admin' ? 'Admin username' : 'Enrolment no. or mobile number'}</label>
              <input id="l-id" name="identifier" className="input" required placeholder={role === 'admin' ? 'secretary' : 'P/1337/2015 or 98XXXXXXXX'} autoComplete="username" />
            </div>

            <div className="field">
              <div className="pw-row">
                <label htmlFor="l-pw">Password</label>
                <a href="#forgot" onClick={(e) => { e.preventDefault(); toast('Please contact the Bar office — they will reset your password and give you a new one.'); }}>Forgot password?</a>
              </div>
              <input id="l-pw" name="password" className="input" type="password" required autoComplete="current-password" />
            </div>

            <Recaptcha onChange={setToken} resetKey={resetKey} />

            {error && <div className="note" role="alert"><Info /><span>{error}</span></div>}

            <button className="btn btn--primary btn--lg btn--block" type="submit" disabled={!token || busy}>
              <LogIn /> {busy ? 'Signing in…' : `Sign in to ${role === 'admin' ? 'admin panel' : 'Advocate Diary'}`}
            </button>
          </form>

          <p className="auth__switch">Not registered yet? <Link to="/register">Register as a member</Link></p>
          {import.meta.env.DEV && (
            <p className="auth__switch" style={{ marginTop: 8, fontSize: 'var(--fs-xs)' }}>
              Demo logins (password <b>Demo@1234</b>): president, secretary, treasurer, office · advocate P/1337/2015
            </p>
          )}
        </div>
      </main>
    </div>
  );
}

// Registration fields in form order (names match the API, plus the repeat password).
const REGISTER_FIELDS = ['name', 'enrolmentNo', 'enrolmentYear', 'memberSince', 'mobile', 'email', 'password', 'password2', 'chamber', 'practiceArea'];

export function Register() {
  const nav = useNavigate();
  const toast = useToast();
  const settings = useApi('/settings/public');
  const plans = settings.data?.plans ?? [];
  const [token, setToken] = useState(null);
  const [resetKey, setResetKey] = useState(0);
  const [plan, setPlan] = useState('yearly');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({}); // { chamber: 'Use at most 20 characters.' }
  const formRef = useRef(null);

  useEffect(() => {
    if (plans.length && !plans.some((p) => p.id === plan)) setPlan(plans.find((p) => p.featured)?.id ?? plans[0].id);
  }, [plans, plan]);

  // Mark the rejected fields, say so above the button, and put the cursor in the first one.
  const showFieldErrors = (errs) => {
    const count = Object.keys(errs).length;
    setFieldErrors(errs);
    setError(count === 1 ? 'Please correct the highlighted field.' : 'Please correct the highlighted fields.');
    const first = REGISTER_FIELDS.find((k) => errs[k]);
    requestAnimationFrame(() => formRef.current?.elements.namedItem(first)?.focus());
  };
  // Editing a field clears its message (both password fields clear together).
  const clearFieldError = (e) => {
    const n = e.target.name;
    const names = n === 'password' || n === 'password2' ? ['password', 'password2'] : [n];
    if (!names.some((k) => fieldErrors[k])) return;
    setFieldErrors((errs) => {
      const next = { ...errs };
      names.forEach((k) => delete next[k]);
      return next;
    });
  };
  const invalid = (name) => (fieldErrors[name] ? { 'aria-invalid': true, 'aria-describedby': `r-err-${name}` } : {});
  const errorFor = (name) => fieldErrors[name] && <span id={`r-err-${name}`} className="field__error">{fieldErrors[name]}</span>;

  const submit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setFieldErrors({});
    if (f.get('password') !== f.get('password2')) {
      showFieldErrors({ password2: 'The two passwords do not match.' });
      return;
    }
    if (!file) {
      setError('Please upload your enrolment certificate or Bar Council ID.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('The file is larger than 5 MB. Please upload a smaller scan or photo.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await api.post('/auth/register', formData({
        name: f.get('name'),
        enrolmentNo: f.get('enrolmentNo'),
        enrolmentYear: f.get('enrolmentYear'),
        memberSince: f.get('memberSince'),
        mobile: f.get('mobile'),
        email: f.get('email'),
        password: f.get('password'),
        chamber: f.get('chamber'),
        practiceArea: f.get('practiceArea'),
        recaptchaToken: token === 'unavailable' ? undefined : token,
        document: file,
      }));
      toast(res.message);
      nav('/login');
    } catch (err) {
      // Field problems go under their fields; anything else (duplicate enrolment no., captcha) above the button.
      const details = err.details ?? [];
      if (details.length && details.every((d) => REGISTER_FIELDS.includes(d?.field))) {
        const errs = {};
        details.forEach((d) => { errs[d.field] ??= d.message; });
        showFieldErrors(errs);
      } else {
        setError(err.message);
      }
      setResetKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <Visual quote="One registration gives you the case diary, the directory listing and the Bar's WhatsApp notices." by="Membership is verified against the Bar Council enrolment register." />
      <main className="auth__panel">
        <div className="auth__box auth__box--wide">
          <div className="auth__mobile-brand"><Brand /></div>
          <Link to="/" className="link-arrow" style={{ marginBottom: 28, color: 'var(--muted)' }}><ArrowLeft /> Back to website</Link>
          <h1>Register as a member</h1>
          <p>The Secretary checks every registration, and the President gives the final approval. You can sign in once it is approved.</p>

          {/* maxLength values match the API's limits (backend/src/routes/auth.js registerSchema). */}
          <form ref={formRef} onSubmit={submit} onInput={clearFieldError}>
            <div className="form-grid">
              <div className="field span-2"><label htmlFor="r-name">Full name (as on enrolment certificate)<span className="req">*</span></label><input id="r-name" name="name" className="input" required maxLength={120} autoComplete="name" {...invalid('name')} />{errorFor('name')}</div>
              <div className="field"><label htmlFor="r-enr">Enrolment no.<span className="req">*</span></label><input id="r-enr" name="enrolmentNo" className="input mono" required maxLength={40} placeholder="P/1234/2015" {...invalid('enrolmentNo')} />{errorFor('enrolmentNo')}</div>
              <div className="field"><label htmlFor="r-year">Year of enrolment<span className="req">*</span></label><input id="r-year" name="enrolmentYear" className="input" required inputMode="numeric" pattern="\d{4}" maxLength={4} placeholder="2015" {...invalid('enrolmentYear')} />{errorFor('enrolmentYear')}</div>
              <div className="field span-2"><label htmlFor="r-since">Member of DBA SAS Nagar since<span className="req">*</span></label><input id="r-since" name="memberSince" className="input" required type="date" max={new Date().toISOString().slice(0, 10)} {...invalid('memberSince')} />{errorFor('memberSince')}<span className="field__hint">Members are Provisional for the first two years, then Regular. This status is seen only by the Bar office and signed-in members.</span></div>
              <div className="field"><label htmlFor="r-mob">Mobile (WhatsApp)<span className="req">*</span></label><input id="r-mob" name="mobile" className="input" required maxLength={20} type="tel" placeholder="+91" autoComplete="tel" {...invalid('mobile')} />{errorFor('mobile')}</div>
              <div className="field"><label htmlFor="r-email">Email<span className="req">*</span></label><input id="r-email" name="email" className="input" required maxLength={120} type="email" autoComplete="email" {...invalid('email')} />{errorFor('email')}</div>
              <div className="field"><label htmlFor="r-pw">Choose a password<span className="req">*</span></label><input id="r-pw" name="password" className="input" required type="password" minLength={8} maxLength={200} autoComplete="new-password" {...invalid('password')} />{errorFor('password')}<span className="field__hint">At least 8 characters.</span></div>
              <div className="field"><label htmlFor="r-pw2">Repeat password<span className="req">*</span></label><input id="r-pw2" name="password2" className="input" required type="password" minLength={8} maxLength={200} autoComplete="new-password" {...invalid('password2')} />{errorFor('password2')}</div>
              <div className="field"><label htmlFor="r-ch">Chamber no.</label><input id="r-ch" name="chamber" className="input" maxLength={20} placeholder="e.g. 41" {...invalid('chamber')} />{errorFor('chamber') || <span className="field__hint">Up to 20 characters.</span>}</div>
              <div className="field"><label htmlFor="r-area">Main practice area</label>
                <select id="r-area" name="practiceArea" className="select" {...invalid('practiceArea')}>{PRACTICE_AREAS.map((a) => <option key={a}>{a}</option>)}</select>
                {errorFor('practiceArea')}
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
              {plans.length > 0 && (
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
                  <span className="field__hint">You pay from your e-Diary after your account is approved.</span>
                </div>
              )}
              <div className="field span-2"><Recaptcha onChange={setToken} resetKey={resetKey} /></div>
              <label className="check span-2"><input type="checkbox" required /> I confirm the details are correct and agree to my name, enrolment number, chamber and practice area being listed in the members' e-Directory.</label>
            </div>
            {error && <div className="note" role="alert" style={{ marginTop: 16 }}><Info /><span>{error}</span></div>}
            <button className="btn btn--primary btn--lg btn--block" style={{ marginTop: 24 }} type="submit" disabled={!token || busy}>{busy ? 'Submitting…' : 'Submit registration'}</button>
          </form>
          <p className="auth__switch">Already registered? <Link to="/login">Sign in</Link></p>
        </div>
      </main>
    </div>
  );
}
