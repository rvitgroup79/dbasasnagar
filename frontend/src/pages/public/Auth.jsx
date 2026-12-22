import { useId, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { ArrowLeft, CircleCheck, Eye, EyeOff, Info, Lock, LogIn, Scale, ShieldCheck, User } from 'lucide-react';
import Brand from '../../components/Brand';
import Recaptcha from '../../components/Recaptcha';
import { iso, today } from '../../lib/dates';
import DateInput from '../../components/DateInput';
import { FEE_GROUPS, plansFor } from '../../lib/fees';
import { ENROLMENT_DIGITS, PH_FROM_YEAR, enrolmentProblem, formatEnrolmentNumber, joinEnrolment, normaliseEnrolment } from '../../lib/enrolment';
import { api, formData, useApi } from '../../lib/api';
import { plainName } from '../../lib/format';
import { captchaToken } from '../../lib/recaptcha';
import { useAuth } from '../../lib/auth';
import { Loading, useToast } from '../../components/ui';
import { site } from '../../config/site';

/** A password box with an eye button that shows or hides what was typed. */
function PasswordInput(props) {
  const [shown, setShown] = useState(false);
  const label = shown ? 'Hide password' : 'Show password';
  return (
    <div className="pwfield">
      {/* While shown it is a text box: phones must not capitalise or correct what is typed. */}
      <input autoCapitalize="none" autoCorrect="off" spellCheck={false} {...props} type={shown ? 'text' : 'password'} />
      <button type="button" className="pwfield__toggle" onClick={() => setShown((s) => !s)} aria-label={label} title={label} aria-controls={props.id}>
        {shown ? <EyeOff /> : <Eye />}
      </button>
    </div>
  );
}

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

/** The copyright line at the foot of the sign-in and register panels, as in the site footer. */
function AuthLegal() {
  return (
    <footer className="auth__legal">
      <p>© {new Date().getFullYear()} District Bar Association, S.A.S.{'\u00a0'}Nagar{'\u00a0'}(Mohali). All rights reserved.</p>
      <nav aria-label="Legal">
        <Link to="/sitemap">Site map</Link>
        <Link to="/policies">Disclaimer &amp; privacy</Link>
        <span>Designed by <a href={site.designer.href} target="_blank" rel="noreferrer">{site.designer.name}</a></span>
      </nav>
    </footer>
  );
}

/** Only follow ?next= to pages inside this site. */
const safeNext = (next) => (next && next.startsWith('/') && !next.startsWith('//') ? next : null);

/**
 * A new member's first sign-in, with the temporary password from their confirmation email: they choose their own
 * password before anything else opens (the API refuses everything else until then: middleware/auth.js).
 */
export function ChooseOwnPassword() {
  const nav = useNavigate();
  const toast = useToast();
  const { user, loading, refresh, logout } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (loading) return <div className="page-loading"><Loading label="Checking your sign-in…" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.mustChangePassword) return <Navigate to={user.isAdmin ? '/admin' : '/diary'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const current = String(f.get('current') ?? '');
    const next = String(f.get('next') ?? '');
    setError('');
    if (!current) return setError('Enter the temporary password from your email.');
    if (next.length < 8) return setError('Your new password must have at least 8 characters.');
    if (next !== f.get('confirm')) return setError('The new passwords do not match.');
    if (next === current) return setError('Choose a new password, different from the temporary one.');
    setBusy(true);
    try {
      await api.post('/auth/change-password', { current, next });
      await refresh();
      toast('Your password is set. Welcome to the Advocate e-Diary.');
      nav(user.isAdmin && !user.enrolment ? '/admin' : '/diary', { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
    return undefined;
  };

  return (
    <div className="auth">
      <Visual quote="Next dates, case history and the Bar's notices — ready before you reach the courts." by="Advocate e-Diary · District Bar Association, SAS Nagar" />
      <main className="auth__panel">
        <div className="auth__box">
          <div className="auth__mobile-brand"><Brand large /></div>
          <h1>Choose your password</h1>
          <p>Welcome, {user.name}{user.barMemberId ? ` (BAR ID ${user.barMemberId})` : ''}. You signed in with a temporary password. Choose your own password to continue: use it every time you sign in from now on.</p>
          <form onSubmit={submit} className="grid" style={{ gap: 18, marginTop: 8 }} noValidate>
            <div className="field">
              <label htmlFor="cp-current">Temporary password</label>
              <PasswordInput id="cp-current" name="current" className="input" required autoComplete="current-password" />
              <span className="field__hint">As in your “Membership confirmed” email.</span>
            </div>
            <div className="field">
              <label htmlFor="cp-next">New password</label>
              <PasswordInput id="cp-next" name="next" className="input" required minLength={8} maxLength={200} autoComplete="new-password" />
              <span className="field__hint">At least 8 characters.</span>
            </div>
            <div className="field">
              <label htmlFor="cp-confirm">Repeat new password</label>
              <PasswordInput id="cp-confirm" name="confirm" className="input" required minLength={8} maxLength={200} autoComplete="new-password" />
            </div>
            {error && <div className="note" role="alert"><Info /><span>{error}</span></div>}
            <button className="btn btn--primary btn--lg btn--block" type="submit" disabled={busy}><Lock /> {busy ? 'Saving…' : 'Save my password'}</button>
          </form>
          <p style={{ marginTop: 20, textAlign: 'center' }}><a href="#signout" onClick={(e) => { e.preventDefault(); logout().then(() => nav('/login', { replace: true })); }}>Sign out</a></p>
        </div>
      </main>
    </div>
  );
}

export function Login() {
  const nav = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const { user, loading, login } = useAuth();
  const [role, setRole] = useState(params.get('as') === 'admin' ? 'admin' : 'advocate');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [registration, setRegistration] = useState(null); // not approved yet: the link to their registration page
  const [notRegistered, setNotRegistered] = useState(false); // no account with that ID: point to the registration
  const next = safeNext(params.get('next'));
  // A different tab is a different kind of account: its fields start empty (key={role} on them below).
  const switchTo = (r) => {
    if (r === role) return;
    setRole(r);
    setError('');
    setRegistration(null);
    setNotRegistered(false);
  };

  if (loading) return <div className="page-loading"><Loading label="Checking your sign-in…" /></div>;
  if (user) return <Navigate to={user.mustChangePassword ? '/change-password' : next || (user.isAdmin ? '/admin' : '/diary')} replace />;

  const submit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    setRegistration(null);
    setNotRegistered(false);
    try {
      // The server refuses an account that doesn't belong to the chosen tab.
      const res = await login({ identifier: f.get('identifier'), password: f.get('password'), recaptchaToken: await captchaToken('login'), as: role });
      toast(`Welcome, ${res.user.name}.`);
      nav(!res.user.mustChangePassword && next && (!next.startsWith('/admin') || res.user.isAdmin) ? next : res.redirect, { replace: true });
    } catch (err) {
      setError(err.message);
      setRegistration(safeNext(err.details?.registration));
      setNotRegistered(Boolean(err.details?.notRegistered));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <Visual quote="Next dates, case history and the Bar's notices — ready before you reach the courts." by="Advocate e-Diary · District Bar Association, SAS Nagar" />
      <main className="auth__panel">
        <div className="auth__box">
          <div className="auth__mobile-brand"><Brand large /></div>
          <Link to="/" className="link-arrow" style={{ marginBottom: 28, color: 'var(--muted)' }}><ArrowLeft /> Back to website</Link>
          <h1>Sign in</h1>
          <p>Use your BAR ID, enrolment number or the mobile number registered with the Bar office.</p>

          <div className="segmented auth-seg" role="group" aria-label="Account type" style={{ marginBottom: 24, width: '100%' }}>
            <button type="button" style={{ flex: 1, justifyContent: 'center' }} aria-pressed={role === 'advocate'} onClick={() => switchTo('advocate')}><User /> Advocate</button>
            {/* "(admin)" is left out on narrow phones, so the label stays on one line */}
            <button type="button" style={{ flex: 1, justifyContent: 'center' }} aria-pressed={role === 'admin'} onClick={() => switchTo('admin')}><ShieldCheck /><span>Bar office<span className="auth-seg__extra"> (admin)</span></span></button>
          </div>

          <form onSubmit={submit} className="grid" style={{ gap: 18 }}>
            <div className="field">
              <label htmlFor="l-id">{role === 'admin' ? 'Admin username' : 'BAR ID, enrolment no. or mobile number'}</label>
              <input key={role} id="l-id" name="identifier" className="input" required placeholder={role === 'admin' ? 'secretary' : 'BAM/0157, P/1337 or 98XXXXXXXX'} autoComplete="username" />
            </div>

            <div className="field">
              <div className="pw-row">
                <label htmlFor="l-pw">Password</label>
                <a href="#forgot" onClick={(e) => { e.preventDefault(); toast('Please contact the Bar office — they will reset your password and give you a new one.'); }}>Forgot password?</a>
              </div>
              <PasswordInput key={role} id="l-pw" name="password" className="input" required autoComplete="current-password" />
            </div>

            {error && <div className="note" role="alert"><Info /><span>{error}{registration && <> <Link to={registration}>See your registration</Link></>}{notRegistered && role === 'advocate' && <> <Link to="/membership-fees#register">Register as a new member</Link></>}</span></div>}

            <button className="btn btn--primary btn--lg btn--block" type="submit" disabled={busy}>
              <LogIn /> {busy ? 'Signing in…' : `Sign in to ${role === 'admin' ? 'admin panel' : 'Advocate Diary'}`}
            </button>
            <Recaptcha />
          </form>

          <p className="auth__switch">Not registered yet? <Link to="/register">Register as a member</Link></p>
        </div>
        <AuthLegal />
      </main>
    </div>
  );
}

/**
 * Applicant login: for someone who has registered but is not a member yet (not the Advocate e-Diary login). The right
 * password opens their own registration page: the membership form until it is submitted, then where it is and the payment.
 */
export function ApplicantLogin() {
  const nav = useNavigate();
  const registered = useLocation().state?.registered ?? null; // just registered (RegisterForm): their reference no.
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [member, setMember] = useState(false); // already a member: point to the e-Diary login

  const submit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    setMember(false);
    try {
      const res = await api.post('/auth/applicant-login', { identifier: f.get('identifier'), password: f.get('password'), recaptchaToken: await captchaToken('login') });
      nav(res.registration);
    } catch (err) {
      setError(err.message);
      setMember(err.status === 403 && /already a member/i.test(err.message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <Visual quote="Fill in your membership form online, with your photo and documents." by="Applicant login · District Bar Association, SAS Nagar" />
      <main className="auth__panel">
        <div className="auth__box">
          <div className="auth__mobile-brand"><Brand large /></div>
          <Link to="/membership-fees" className="link-arrow" style={{ marginBottom: 28, color: 'var(--muted)' }}><ArrowLeft /> Back to Membership Fees</Link>
          {registered && (
            <div className="note note--info" role="status" style={{ marginBottom: 20 }}>
              <CircleCheck />
              <span><b>Registration received.</b> Your reference number is <b className="mono">{registered.referenceNo}</b>. We have emailed the details to {registered.email}. Log in below with your reference number and password to fill in the membership form.</span>
            </div>
          )}
          <h1>Applicant login</h1>
          <p>For new registrations. Sign in with the reference number from our email (e.g. REF/0005), your email or your mobile number, and the password you chose when registering.</p>

          <form onSubmit={submit} className="grid" style={{ gap: 18 }}>
            <div className="field">
              <label htmlFor="al-id">Reference no., email or mobile number</label>
              <input id="al-id" name="identifier" className="input" required placeholder="REF/0005 or 98XXXXXXXX" autoComplete="username" defaultValue={registered?.referenceNo ?? ''} />
            </div>
            <div className="field">
              <div className="pw-row"><label htmlFor="al-pw">Password</label></div>
              <PasswordInput id="al-pw" name="password" className="input" required autoComplete="current-password" autoFocus={Boolean(registered)} />
            </div>

            {error && <div className="note" role="alert"><Info /><span>{error}{member && <> <Link to="/login">Advocate e-Diary Login</Link></>}</span></div>}

            <button className="btn btn--primary btn--lg btn--block" type="submit" disabled={busy}><LogIn /> {busy ? 'Signing in…' : 'Sign in'}</button>
            <Recaptcha />
          </form>

          <p className="auth__switch">Not registered yet? <Link to="/membership-fees#register">Register as a new member</Link></p>
          <p className="auth__switch" style={{ marginTop: 8 }}>Already a member? <Link to="/login">Advocate e-Diary Login</Link></p>
        </div>
        <AuthLegal />
      </main>
    </div>
  );
}

// Registration fields in form order (names match the API, plus the repeat password).
// In page order: the first one with a problem gets the cursor.
const REGISTER_FIELDS = ['name', 'email', 'dateOfBirth', 'mobile', 'enrolmentNo', 'enrolmentYear', 'enrolmentDate', 'chamber', 'password', 'password2', 'planId', 'confirm'];

/** One titled group of fields in the registration form (also the membership form, MembershipFormCard.jsx). */
export function FormPart({ icon: Icon, title, text, children }) {
  const id = useId();
  return (
    <div className="regpart" role="group" aria-labelledby={id}>
      <div className="regpart__head">
        <span className="regpart__icon" aria-hidden="true"><Icon /></span>
        <div>
          <h3 id={id}>{title}</h3>
          {text && <p>{text}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}

// The same rules as the API (backend/src/routes/auth.js, registerSchema), checked here
// first so every problem shows under its own field at once. → { field: message }
function checkRegistration(f) {
  const v = (k) => String(f.get(k) ?? '').trim();
  const e = {};
  const thisYear = today().getFullYear();

  if (!v('name')) e.name = 'Enter your full name.';
  else if (!plainName(v('name'))) e.name = 'Enter your name without “Adv” — it is added after your name.';
  const dob = v('dateOfBirth');
  const adult = new Date(thisYear - 18, today().getMonth(), today().getDate());
  if (!dob) e.dateOfBirth = 'Enter your date of birth.';
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || dob < '1920-01-01') e.dateOfBirth = 'Enter a valid date of birth.';
  else if (dob > iso(adult)) e.dateOfBirth = 'You must be at least 18 years old.';

  const year = v('enrolmentYear');
  const yearOk = /^\d{4}$/.test(year) && +year >= 1950 && +year <= thisYear;
  if (!year) e.enrolmentYear = 'Enter your year of enrolment.';
  else if (!/^\d{4}$/.test(year)) e.enrolmentYear = 'Enter the year as 4 digits, e.g. 2015.';
  else if (!yearOk) e.enrolmentYear = `Enter a year between 1950 and ${thisYear}.`;

  const number = v('enrolmentNo');
  if (!number) e.enrolmentNo = 'Enter your enrolment number.';
  else if (!new RegExp(`^\\d{1,${ENROLMENT_DIGITS}}$`).test(number)) e.enrolmentNo = `Enter the number only: up to ${ENROLMENT_DIGITS} digits, e.g. 12345.`;
  else if (yearOk && enrolmentProblem(joinEnrolment(v('enrolmentPrefix'), number), +year)) e.enrolmentNo = `Enrolled in ${year}: choose ${+year >= PH_FROM_YEAR ? 'PH' : 'P'} in the list.`; // P before 2021, PH from 2021

  if (!v('mobile')) e.mobile = 'Enter your mobile number.';
  else if (v('mobile').replace(/\D/g, '').length < 10) e.mobile = 'Enter a 10-digit mobile number.';
  if (!v('email')) e.email = 'Enter your email address.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v('email'))) e.email = 'Enter a valid email address.';

  const pw = String(f.get('password') ?? '');
  if (!pw) e.password = 'Choose a password.';
  else if (pw.length < 8) e.password = 'Use at least 8 characters.';
  if (!f.get('password2')) e.password2 = 'Repeat your password.';
  else if (pw && f.get('password2') !== pw) e.password2 = 'The two passwords do not match.';

  if (!f.get('confirm')) e.confirm = 'Please tick to confirm your details.';
  return e;
}

// A new member pays one fixed fee, or the After retirement one. There is no monthly payment when joining.
const JOINING_FEES = ['NEW_MEMBER', 'RETIRED'];

/**
 * The registration form: on the Register page, and on Services → Online Membership Forms.
 * feeCategories: the fees to offer, as tabs (only one: shown without tabs).
 */
/**
 * chamber: false hides Chamber no. (Online membership forms: not asked of a new member).
 * enrolmentDate: asks the enrolment date (as on the Bar Council licence) in place of the year; the year is taken from it.
 */
export function RegisterForm({ feeCategories = JOINING_FEES, chamber = true, enrolmentDate = false }) {
  const nav = useNavigate();
  const settings = useApi('/settings/public');
  // The membership fee is not shown on the form: the first one offered (the new member fee) is the one they are asked to pay.
  const fee = FEE_GROUPS.filter((g) => feeCategories.includes(g.id))
    .map((g) => ({ ...g, plan: plansFor(settings.data?.plans, g.id).find((p) => p.period === 'year') })).find((g) => g.plan);
  const [enrolment, setEnrolment] = useState({ prefix: 'P', number: '' }); // P or PH, and up to 5 digits
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({}); // { chamber: 'Use at most 20 characters.' }
  const formRef = useRef(null);

  // Mark the rejected fields, say so above the button, and put the cursor in the first one.
  const showFieldErrors = (errs) => {
    const count = Object.keys(errs).length;
    setFieldErrors(errs);
    setError(count === 1 ? 'Please correct the highlighted field.' : 'Please correct the highlighted fields.');
    const first = REGISTER_FIELDS.find((k) => errs[k]);
    requestAnimationFrame(() => {
      const el = document.getElementById(`r-${first}`) ?? formRef.current?.elements.namedItem(first); // by id first: the date of birth sends its value from a hidden box
      if (el?.focus) el.focus();
      else document.getElementById(`r-${first}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); // the membership fee
    });
  };
  const clearErrors = (names) => {
    if (!names.some((k) => fieldErrors[k])) return;
    setFieldErrors((errs) => {
      const next = { ...errs };
      names.forEach((k) => delete next[k]);
      return next;
    });
  };
  // Editing a field clears its message (both password fields clear together).
  const clearFieldError = (e) => {
    const n = e.target.name;
    clearErrors(n === 'password' || n === 'password2' ? ['password', 'password2'] : [n === 'enrolmentPrefix' ? 'enrolmentNo' : n]);
  };
  // The box keeps only digits (up to 5). P or PH typed or pasted in it ("PH/12345") goes to the list.
  const typeEnrolment = (text) => {
    const m = text.match(/^\s*(ph?|h)\s*\/?(.*)$/i); // "h": the P typed just before it is already in the list
    setEnrolment((x) => ({ prefix: m ? (/h/i.test(m[1]) ? 'PH' : 'P') : x.prefix, number: formatEnrolmentNumber(m ? m[2] : text) }));
  };
  const invalid = (name) => (fieldErrors[name] ? { 'aria-invalid': true, 'aria-describedby': `r-err-${name}` } : {});
  const errorFor = (name) => fieldErrors[name] && <span id={`r-err-${name}`} className="field__error">{fieldErrors[name]}</span>;

  const submit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setFieldErrors({});
    let errs = checkRegistration(f);
    if (enrolmentDate) {
      // The year comes from the date, so its problems are the date's.
      const date = String(f.get('enrolmentDate') ?? '').trim();
      f.set('enrolmentYear', date.slice(0, 4));
      errs = checkRegistration(f);
      const yearProblem = errs.enrolmentYear;
      delete errs.enrolmentYear;
      if (!date) errs.enrolmentDate = 'Enter your enrolment date.';
      else if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errs.enrolmentDate = 'Enter a valid date, as dd/mm/yyyy.';
      else if (date > iso(today())) errs.enrolmentDate = 'The date can’t be in the future.';
      else if (yearProblem) errs.enrolmentDate = yearProblem.replace('year of enrolment', 'enrolment date');
    }
    if (Object.keys(errs).length) {
      showFieldErrors(errs);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await api.post('/auth/register', formData({
        name: f.get('name'),
        enrolmentNo: joinEnrolment(f.get('enrolmentPrefix'), f.get('enrolmentNo')),
        enrolmentYear: f.get('enrolmentYear'),
        enrolmentDate: enrolmentDate ? f.get('enrolmentDate') : undefined,
        dateOfBirth: f.get('dateOfBirth'),
        mobile: f.get('mobile'),
        email: f.get('email'),
        chamber: f.get('chamber') ?? '', // not on the form when chamber={false}
        password: f.get('password'),
        planId: fee?.plan.id, // the membership fee they will be asked to pay
        recaptchaToken: await captchaToken('register'),
      }));
      // Next: Applicant login, which opens the membership form. The login page says the registration was received.
      nav('/applicant-login', { state: { registered: { referenceNo: res.referenceNo, email: f.get('email') } } });
    } catch (err) {
      // Field problems go under their fields; anything else (the security check) above the button.
      const details = err.details ?? [];
      if (details.length && details.every((d) => REGISTER_FIELDS.includes(d?.field))) {
        const errs = {};
        details.forEach((d) => { errs[enrolmentDate && d.field === 'enrolmentYear' ? 'enrolmentDate' : d.field] ??= d.message; });
        showFieldErrors(errs);
      } else {
        setError(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  // maxLength values match the API's limits (backend/src/routes/auth.js registerSchema).
  // noValidate: checkRegistration() shows every problem under its field, instead of the browser's one-at-a-time bubbles.
  return (
    <form ref={formRef} className="register-form" onSubmit={submit} onInput={clearFieldError} noValidate>
      <FormPart icon={User} title="Your details">
        <div className="form-grid">
          <div className="field field--half field--full-phone"><label htmlFor="r-name">Full name (as on enrolment certificate)<span className="req">*</span></label><input id="r-name" name="name" className="input" required maxLength={120} autoComplete="name" {...invalid('name')} />{errorFor('name') || <span className="field__hint">Without “Adv” — it is added after your name automatically.</span>}</div>
          <div className="field field--half field--full-phone"><label htmlFor="r-email">Email<span className="req">*</span></label><input id="r-email" name="email" className="input" required maxLength={120} type="email" autoComplete="email" {...invalid('email')} />{errorFor('email')}</div>
          <div className="field field--half field--full-phone"><label htmlFor="r-dateOfBirth">Date of birth<span className="req">*</span></label><DateInput id="r-dateOfBirth" name="dateOfBirth" min="1920-01-01" max={iso(today())} onChange={() => clearErrors(['dateOfBirth'])} {...invalid('dateOfBirth')} />{errorFor('dateOfBirth')}</div>
          <div className="field"><label htmlFor="r-mob">Mobile (WhatsApp)<span className="req">*</span></label><input id="r-mob" name="mobile" className="input" required maxLength={20} type="tel" placeholder="+91" autoComplete="tel" {...invalid('mobile')} />{errorFor('mobile')}</div>
        </div>
      </FormPart>
      <FormPart icon={Scale} title="Enrolment">
        <div className="form-grid">
          <div className="field field--half field--full-phone">
            <label htmlFor="r-enr">Enrolment no.<span className="req">*</span></label>
            <div className="enrol">
              <select name="enrolmentPrefix" className="select mono" aria-label="P or PH" value={enrolment.prefix} onChange={(e) => setEnrolment((x) => ({ ...x, prefix: e.target.value }))}><option>P</option><option>PH</option></select>
              <input id="r-enr" name="enrolmentNo" className="input mono" required maxLength={ENROLMENT_DIGITS} placeholder="12345" inputMode="numeric" autoComplete="off" spellCheck={false} value={enrolment.number} onChange={(e) => typeEnrolment(e.target.value)} {...invalid('enrolmentNo')} />
            </div>
            {errorFor('enrolmentNo') || <span className="field__hint">{enrolment.number
              ? <>Your enrolment no.: <b className="mono">{normaliseEnrolment(`${enrolment.prefix}/${enrolment.number}`)}</b></>
              : 'P if enrolled before 2021, PH from 2021. Type the number only, without the year.'}</span>}
          </div>
          {enrolmentDate
            ? <div className="field field--half"><label htmlFor="r-enrolmentDate">Enrolment date<span className="req">*</span></label><DateInput id="r-enrolmentDate" name="enrolmentDate" min="1950-01-01" max={iso(today())} onChange={() => clearErrors(['enrolmentDate', 'enrolmentNo'])} {...invalid('enrolmentDate')} />{errorFor('enrolmentDate') || <span className="field__hint">As on your licence issued by the Bar Council.</span>}</div>
            : <div className="field field--half"><label htmlFor="r-year">Year of enrolment<span className="req">*</span></label><input id="r-year" name="enrolmentYear" className="input" required inputMode="numeric" pattern="\d{4}" maxLength={4} placeholder="e.g. 2015" {...invalid('enrolmentYear')} />{errorFor('enrolmentYear')}</div>}
          {chamber && <div className="field field--half"><label htmlFor="r-ch">Chamber no.</label><input id="r-ch" name="chamber" className="input" maxLength={20} placeholder="e.g. 41" {...invalid('chamber')} />{errorFor('chamber')}</div>}
        </div>
      </FormPart>
      <FormPart icon={Lock} title="Password" text="To sign in with Applicant login while your registration is in progress. When your membership is confirmed, we email you a temporary password for the Advocate e-Diary.">
        <div className="form-grid">
          <div className="field field--half field--full-phone"><label htmlFor="r-pw">Choose a password<span className="req">*</span></label><PasswordInput id="r-pw" name="password" className="input" required minLength={8} maxLength={200} autoComplete="new-password" {...invalid('password')} />{errorFor('password')}<span className="field__hint">At least 8 characters.</span></div>
          <div className="field field--half field--full-phone"><label htmlFor="r-pw2">Repeat password<span className="req">*</span></label><PasswordInput id="r-pw2" name="password2" className="input" required minLength={8} maxLength={200} autoComplete="new-password" {...invalid('password2')} />{errorFor('password2')}</div>
        </div>
      </FormPart>
      <div className="field regconfirm">
        <label className="check"><input type="checkbox" name="confirm" required {...invalid('confirm')} /> <span>I confirm the details are correct and agree to my name, enrolment number and chamber being listed in the members' <span style={{ whiteSpace: 'nowrap' }}>e-Directory</span>.</span></label>
        {errorFor('confirm')}
      </div>
      {error && <div className="note" role="alert" style={{ marginTop: 16 }}><Info /><span>{error}</span></div>}
      <button className="btn btn--primary btn--lg btn--block" style={{ marginTop: 24 }} type="submit" disabled={busy}>{busy ? 'Submitting…' : 'Submit registration'}</button>
      <Recaptcha />
    </form>
  );
}

export function Register() {
  return (
    <div className="auth">
      <Visual quote="One registration gives you the case diary, the directory listing and the Bar's notices." by="Membership is verified against the Bar Council enrolment register." />
      <main className="auth__panel">
        <div className="auth__box auth__box--wide">
          <div className="auth__mobile-brand"><Brand large /></div>
          <Link to="/" className="link-arrow" style={{ marginBottom: 28, color: 'var(--muted)' }}><ArrowLeft /> Back to website</Link>
          <h1>Register as a member</h1>
          <p>After registering, you sign in with Applicant login and fill in the membership form with your photo and documents. Once it is approved, you pay the membership fee.</p>
          <div className="note note--info" style={{ marginBottom: 24, alignItems: 'center' }}>
            <Info />
            <span style={{ flex: 1 }}>Already registered? See where your registration is, or fill in your membership form.</span>
            <Link className="btn btn--sm" to="/applicant-login"><LogIn /> Check registration status</Link>
          </div>
          <RegisterForm />
          <p className="auth__switch">Already registered? <Link to="/applicant-login">Applicant login</Link></p>
        </div>
        <AuthLegal />
      </main>
    </div>
  );
}
