import { useEffect, useId, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { ArrowLeft, Camera, Eye, EyeOff, FileText, IndianRupee, Info, Lock, LogIn, Scale, ShieldCheck, Upload, User } from 'lucide-react';
import Brand from '../../components/Brand';
import DateInput from '../../components/DateInput';
import FilePicker from '../../components/FilePicker';
import Recaptcha from '../../components/Recaptcha';
import { inr, iso, today } from '../../lib/dates';
import { FEE_GROUPS, plansFor } from '../../lib/fees';
import { PH_FROM_YEAR, enrolmentProblem, formatEnrolmentNumber, joinEnrolment } from '../../lib/enrolment';
import { api, formData, useApi } from '../../lib/api';
import { plainName } from '../../lib/format';
import { PHOTO_ACCEPT, PHOTO_MAX_MB, photoProblem } from '../../lib/photo';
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

export function Login() {
  const nav = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const { user, loading, login } = useAuth();
  const [role, setRole] = useState(params.get('as') === 'admin' ? 'admin' : 'advocate');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [registration, setRegistration] = useState(null); // not approved yet: the link to their registration page
  const next = safeNext(params.get('next'));
  // A different tab is a different kind of account: its fields start empty (key={role} on them below).
  const switchTo = (r) => {
    if (r === role) return;
    setRole(r);
    setError('');
    setRegistration(null);
  };

  if (loading) return <div className="page-loading"><Loading label="Checking your sign-in…" /></div>;
  if (user) return <Navigate to={next || (user.isAdmin ? '/admin' : '/diary')} replace />;

  const submit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    setRegistration(null);
    try {
      // The server refuses an account that doesn't belong to the chosen tab.
      const res = await login({ identifier: f.get('identifier'), password: f.get('password'), recaptchaToken: await captchaToken('login'), as: role });
      toast(`Welcome, ${res.user.name}.`);
      nav(next && (!next.startsWith('/admin') || res.user.isAdmin) ? next : res.redirect, { replace: true });
    } catch (err) {
      setError(err.message);
      setRegistration(safeNext(err.details?.registration));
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
          <p>Use the enrolment number, mobile number or email registered with the Bar office.</p>

          <div className="segmented auth-seg" role="group" aria-label="Account type" style={{ marginBottom: 24, width: '100%' }}>
            <button type="button" style={{ flex: 1, justifyContent: 'center' }} aria-pressed={role === 'advocate'} onClick={() => switchTo('advocate')}><User /> Advocate</button>
            {/* "(admin)" is left out on narrow phones, so the label stays on one line */}
            <button type="button" style={{ flex: 1, justifyContent: 'center' }} aria-pressed={role === 'admin'} onClick={() => switchTo('admin')}><ShieldCheck /><span>Bar office<span className="auth-seg__extra"> (admin)</span></span></button>
          </div>

          <form onSubmit={submit} className="grid" style={{ gap: 18 }}>
            <div className="field">
              <label htmlFor="l-id">{role === 'admin' ? 'Admin username' : 'Enrolment no. or mobile number'}</label>
              <input key={role} id="l-id" name="identifier" className="input" required placeholder={role === 'admin' ? 'secretary' : 'P/1337/2015 or 98XXXXXXXX'} autoComplete="username" />
            </div>

            <div className="field">
              <div className="pw-row">
                <label htmlFor="l-pw">Password</label>
                <a href="#forgot" onClick={(e) => { e.preventDefault(); toast('Please contact the Bar office — they will reset your password and give you a new one.'); }}>Forgot password?</a>
              </div>
              <PasswordInput key={role} id="l-pw" name="password" className="input" required autoComplete="current-password" />
            </div>

            {error && <div className="note" role="alert"><Info /><span>{error}{registration && <> <Link to={registration}>See your registration</Link></>}</span></div>}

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

// Registration fields in form order (names match the API, plus the repeat password).
// In page order: the first one with a problem gets the cursor.
const REGISTER_FIELDS = ['name', 'mobile', 'email', 'enrolmentNo', 'enrolmentYear', 'chamber', 'memberSince', 'document', 'photo', 'password', 'password2', 'planId', 'confirm'];

/** One titled group of fields in the registration form. */
function FormPart({ icon: Icon, title, text, children }) {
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

/** What is wrong with the chosen enrolment certificate, or null. */
function documentProblem(file) {
  if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) return 'Upload a PDF, JPG or PNG file.';
  if (file.size > 5 * 1024 * 1024) return 'The file is larger than 5 MB. Please upload a smaller scan or photo.';
  return null;
}

// The same rules as the API (backend/src/routes/auth.js, registerSchema), checked here
// first so every problem shows under its own field at once. → { field: message }
function checkRegistration(f, { file, photo }) {
  const v = (k) => String(f.get(k) ?? '').trim();
  const e = {};
  const thisYear = today().getFullYear();

  if (!v('name')) e.name = 'Enter your full name.';
  else if (!plainName(v('name'))) e.name = 'Enter your name without “Adv” — it is added after your name.';
  const enrolment = joinEnrolment(v('enrolmentPrefix'), v('enrolmentNo'));
  const typedYear = Number(enrolment.match(/^PH?\/\d{1,6}\/(\d{4})$/)?.[1]);
  if (!enrolment) e.enrolmentNo = 'Enter your enrolment number.';
  else if (!typedYear) e.enrolmentNo = 'Enter the number and the year, e.g. 7890/2015.';
  else if (enrolmentProblem(enrolment)) e.enrolmentNo = `Enrolled in ${typedYear}: choose ${typedYear >= PH_FROM_YEAR ? 'PH' : 'P'} in the list.`; // P before 2021, PH from 2021

  const year = v('enrolmentYear');
  const yearInNumber = enrolment.match(/\/(\d{4})$/)?.[1]; // P/1234/2015 → 2015
  if (!year) e.enrolmentYear = 'Enter your year of enrolment.';
  else if (!/^\d{4}$/.test(year)) e.enrolmentYear = 'Enter the year as 4 digits, e.g. 2015.';
  else if (+year < 1950 || +year > thisYear) e.enrolmentYear = `Enter a year between 1950 and ${thisYear}.`;
  else if (yearInNumber && yearInNumber !== year) e.enrolmentYear = `Doesn’t match the year in your enrolment number (${yearInNumber}).`;

  const since = v('memberSince');
  if (!since) e.memberSince = 'Choose the date you joined the DBA.';
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) e.memberSince = 'Enter a real date as dd/mm/yyyy, e.g. 15/05/2019.';
  else if (since > iso(today())) e.memberSince = 'Can’t be in the future.';
  else if (!e.enrolmentYear && since < `${year}-01-01`) e.memberSince = `Can’t be before your year of enrolment (${year}).`;

  if (!v('mobile')) e.mobile = 'Enter your mobile number.';
  else if (v('mobile').replace(/\D/g, '').length < 10) e.mobile = 'Enter a 10-digit mobile number.';
  if (!v('email')) e.email = 'Enter your email address.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v('email'))) e.email = 'Enter a valid email address.';

  const pw = String(f.get('password') ?? '');
  if (!pw) e.password = 'Choose a password.';
  else if (pw.length < 8) e.password = 'Use at least 8 characters.';
  if (!f.get('password2')) e.password2 = 'Repeat your password.';
  else if (pw && f.get('password2') !== pw) e.password2 = 'The two passwords do not match.';

  if (!file) e.document = 'Upload your enrolment certificate or Bar Council ID.';
  else if (documentProblem(file)) e.document = documentProblem(file);
  if (photo && photoProblem(photo)) e.photo = photoProblem(photo);
  if (!f.get('confirm')) e.confirm = 'Please tick to confirm your details.';
  return e;
}

// A new member pays the Provisional period fees, or the After retirement ones (never the Existing members ones).
const NEW_MEMBER_FEES = ['PROVISIONAL', 'RETIRED'];

/**
 * The registration form: on the Register page, and on Services → Online Membership Forms.
 * feeCategories: the fee categories to offer, as tabs (one category: its plans without tabs).
 */
export function RegisterForm({ feeCategories = NEW_MEMBER_FEES }) {
  const nav = useNavigate();
  const toast = useToast();
  const settings = useApi('/settings/public');
  const [feeTab, setFeeTab] = useState(feeCategories[0]);
  const feeGroups = FEE_GROUPS.filter((g) => feeCategories.includes(g.id) && plansFor(settings.data?.plans, g.id).length);
  const feeGroup = feeGroups.find((g) => g.id === feeTab) ?? feeGroups[0];
  const plans = feeGroup ? plansFor(settings.data?.plans, feeGroup.id) : [];
  const [enrolment, setEnrolment] = useState({ prefix: 'P', number: '' }); // P or PH, and 7890/2015
  const [plan, setPlan] = useState('yearly');
  const [file, setFile] = useState(null); // the enrolment certificate
  const [photo, setPhoto] = useState(null); // optional
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({}); // { chamber: 'Use at most 20 characters.' }
  const formRef = useRef(null);

  // Another fee tab: keep the chosen period, monthly or yearly.
  useEffect(() => {
    if (!plans.length || plans.some((p) => p.id === plan)) return;
    const period = settings.data?.plans?.find((p) => p.id === plan)?.period ?? 'year';
    setPlan((plans.find((p) => p.period === period) ?? plans.find((p) => p.featured) ?? plans[0]).id);
  }, [plans, plan, settings.data]);

  // Mark the rejected fields, say so above the button, and put the cursor in the first one.
  const showFieldErrors = (errs) => {
    const count = Object.keys(errs).length;
    setFieldErrors(errs);
    setError(count === 1 ? 'Please correct the highlighted field.' : 'Please correct the highlighted fields.');
    const first = REGISTER_FIELDS.find((k) => errs[k]);
    requestAnimationFrame(() => {
      let el = formRef.current?.elements.namedItem(first);
      if (el?.type === 'hidden') el = el.parentElement.querySelector('input:not([type=hidden])'); // a DateInput: its text box
      if (el?.focus) el.focus();
      else document.getElementById(`r-${first}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); // the plans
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
  // The box keeps the form 7890/2015. P or PH typed or pasted in it ("PH/7890/2022") goes to the list.
  const typeEnrolment = (text) => {
    const m = text.match(/^\s*(ph?|h)\s*\/?(.*)$/i); // "h": the P typed just before it is already in the list
    const number = m ? m[2] : text;
    setEnrolment((x) => ({
      prefix: m ? (/h/i.test(m[1]) ? 'PH' : 'P') : x.prefix,
      number: formatEnrolmentNumber(number, { adding: number.startsWith(x.number) }),
    }));
  };
  const leaveEnrolment = () => setEnrolment((x) => ({ ...x, number: formatEnrolmentNumber(x.number, { adding: false, done: true }) }));
  // A chosen file is checked at once, so a wrong one is not found out only after filling in the rest.
  const chooseFile = (name, set, problem) => (chosen) => {
    set(chosen);
    const message = chosen && problem(chosen);
    if (message) setFieldErrors((errs) => ({ ...errs, [name]: message })); else clearErrors([name]);
  };
  const invalid = (name) => (fieldErrors[name] ? { 'aria-invalid': true, 'aria-describedby': `r-err-${name}` } : {});
  const errorFor = (name) => fieldErrors[name] && <span id={`r-err-${name}`} className="field__error">{fieldErrors[name]}</span>;

  const submit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setFieldErrors({});
    const errs = checkRegistration(f, { file, photo });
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
        memberSince: f.get('memberSince'),
        mobile: f.get('mobile'),
        email: f.get('email'),
        password: f.get('password'),
        chamber: f.get('chamber'),
        planId: plans.some((p) => p.id === plan) ? plan : undefined, // the membership fee they will be asked to pay
        recaptchaToken: await captchaToken('register'),
        document: file,
        photo, // optional
      }));
      toast(res.message);
      nav(res.registration); // their own registration page: the next steps, and later the payment
    } catch (err) {
      // Field problems go under their fields; anything else (the security check) above the button.
      const details = err.details ?? [];
      if (details.length && details.every((d) => REGISTER_FIELDS.includes(d?.field))) {
        const errs = {};
        details.forEach((d) => { errs[d.field] ??= d.message; });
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
          <div className="field span-2"><label htmlFor="r-name">Full name (as on enrolment certificate)<span className="req">*</span></label><input id="r-name" name="name" className="input" required maxLength={120} autoComplete="name" {...invalid('name')} />{errorFor('name') || <span className="field__hint">Without “Adv” — it is added after your name automatically.</span>}</div>
          <div className="field"><label htmlFor="r-mob">Mobile (WhatsApp)<span className="req">*</span></label><input id="r-mob" name="mobile" className="input" required maxLength={20} type="tel" placeholder="+91" autoComplete="tel" {...invalid('mobile')} />{errorFor('mobile')}</div>
          <div className="field"><label htmlFor="r-email">Email<span className="req">*</span></label><input id="r-email" name="email" className="input" required maxLength={120} type="email" autoComplete="email" {...invalid('email')} />{errorFor('email')}</div>
        </div>
      </FormPart>
      <FormPart icon={Scale} title="Enrolment and membership">
        <div className="form-grid">
          <div className="field field--half field--full-phone">
            <label htmlFor="r-enr">Enrolment no.<span className="req">*</span></label>
            <div className="enrol">
              <select name="enrolmentPrefix" className="select mono" aria-label="P or PH" value={enrolment.prefix} onChange={(e) => setEnrolment((x) => ({ ...x, prefix: e.target.value }))}><option>P</option><option>PH</option></select>
              <input id="r-enr" name="enrolmentNo" className="input mono" required maxLength={40} placeholder={enrolment.prefix === 'PH' ? '7890/2022' : '7890/2015'} inputMode="numeric" autoComplete="off" spellCheck={false} value={enrolment.number} onChange={(e) => typeEnrolment(e.target.value)} onBlur={leaveEnrolment} {...invalid('enrolmentNo')} />
            </div>
            {errorFor('enrolmentNo') || <span className="field__hint">Choose P if enrolled before 2021, PH from 2021. Then type the number and year; the / is added for you.</span>}
          </div>
          <div className="field field--half"><label htmlFor="r-year">Year of enrolment<span className="req">*</span></label><input id="r-year" name="enrolmentYear" className="input" required inputMode="numeric" pattern="\d{4}" maxLength={4} placeholder="e.g. 2015" {...invalid('enrolmentYear')} />{errorFor('enrolmentYear')}</div>
          <div className="field field--half"><label htmlFor="r-ch">Chamber no.</label><input id="r-ch" name="chamber" className="input" maxLength={20} placeholder="e.g. 41" {...invalid('chamber')} />{errorFor('chamber')}</div>
          <div className="field field--half field--full-phone"><label htmlFor="r-since">Member of DBA SAS Nagar since<span className="req">*</span></label><DateInput id="r-since" name="memberSince" required min="1950-01-01" max={iso(today())} onChange={() => clearErrors(['memberSince'])} {...invalid('memberSince')} />{errorFor('memberSince')}<span className="field__hint">Members are Provisional for the first two years, then Regular. This status is seen only by the Bar office and signed-in members.</span></div>
        </div>
      </FormPart>
      <FormPart icon={FileText} title="Documents">
        <div className="form-grid">
          <div className="field">
            <span className="field__label">Enrolment certificate / Bar Council ID<span className="req">*</span></span>
            <FilePicker name="document" accept=".pdf,.jpg,.jpeg,.png" file={file} onChange={chooseFile('document', setFile, documentProblem)}
              icon={Upload} title="Upload a scan or photo" hint="PDF, JPG or PNG · up to 5 MB" alt="The certificate you chose" aria-label="Enrolment certificate or Bar Council ID" {...invalid('document')} />
            {errorFor('document')}
          </div>
          <div className="field">
            <span className="field__label">Profile photo (optional)</span>
            <FilePicker photo name="photo" accept={PHOTO_ACCEPT} file={photo} onChange={chooseFile('photo', setPhoto, photoProblem)}
              icon={Camera} title="Choose a photo of yourself" hint={`JPG, PNG or WebP · up to ${PHOTO_MAX_MB} MB`} alt="The photo you chose" aria-label="Profile photo, optional" {...invalid('photo')} />
            {errorFor('photo') || <span className="field__hint">Shown in the e-Directory and on your ID card after your registration is approved. You can add or change it later.</span>}
          </div>
        </div>
      </FormPart>
      <FormPart icon={Lock} title="Password" text="To sign in to your Advocate e-Diary after the final approval.">
        <div className="form-grid">
          <div className="field field--half field--full-phone"><label htmlFor="r-pw">Choose a password<span className="req">*</span></label><PasswordInput id="r-pw" name="password" className="input" required minLength={8} maxLength={200} autoComplete="new-password" {...invalid('password')} />{errorFor('password')}<span className="field__hint">At least 8 characters.</span></div>
          <div className="field field--half field--full-phone"><label htmlFor="r-pw2">Repeat password<span className="req">*</span></label><PasswordInput id="r-pw2" name="password2" className="input" required minLength={8} maxLength={200} autoComplete="new-password" {...invalid('password2')} />{errorFor('password2')}</div>
        </div>
      </FormPart>
      {feeGroup && (
        <FormPart icon={IndianRupee} title="Membership fee" text="You don’t pay now. After the Secretary approves your registration, we email you how to pay.">
          <div className="field" id="r-planId">
            <span className="field__label" id="r-plan-label">Subscription plan{feeGroups.length === 1 && ` · ${feeGroup.label}`}</span>
            {/* The fee categories a new member can have (Existing members start two years after "member since"). */}
            {feeGroups.length > 1 && (
              <div className="tabs fee-tabs" role="tablist" aria-labelledby="r-plan-label">
                {feeGroups.map((g) => (
                  <button key={g.id} type="button" role="tab" id={`r-fee-${g.id}`} aria-controls="r-fee-panel" aria-selected={g.id === feeGroup.id} onClick={() => setFeeTab(g.id)}>{g.label}</button>
                ))}
              </div>
            )}
            <div id="r-fee-panel" {...(feeGroups.length > 1 ? { role: 'tabpanel', 'aria-labelledby': `r-fee-${feeGroup.id}` } : {})}>
              <p className="field__hint fee-tabs__hint">{feeGroup.hint}</p>
              <div className="plan-grid" role="group" aria-labelledby="r-plan-label">
                {plans.map((p) => (
                  <button type="button" key={p.id} className="plan" aria-pressed={plan === p.id} onClick={() => { setPlan(p.id); clearErrors(['planId']); }}>
                    {p.featured && <span className="badge badge--sandstone badge--plain">Best value</span>}
                    <span className="plan__name">{p.name}</span>
                    <span className="plan__price">{inr(p.amount)}<small> / {p.period}</small></span>
                    <span className="plan__note">{p.note}</span>
                  </button>
                ))}
              </div>
            </div>
            {feeGroups.length > 1 && <span className="field__hint">New members pay the Provisional period fees for the first two years from “member since”. Choose After retirement if you joined the Bar after retiring from service.</span>}
            {errorFor('planId')}
          </div>
        </FormPart>
      )}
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
          <p>The Secretary checks your registration, then you pay the membership fee and the President gives the final approval. You can sign in after that.</p>
          <RegisterForm />
          <p className="auth__switch">Already registered? <Link to="/login">Sign in</Link></p>
        </div>
        <AuthLegal />
      </main>
    </div>
  );
}
