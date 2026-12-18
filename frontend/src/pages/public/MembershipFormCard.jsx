// The online membership form, on an applicant's own registration page while it is FORM_PENDING: the form's details,
// a photo, four documents and the undertaking. "View form" shows it as the printed BAR membership form;
// "Submit form" sends it all (POST /registration/:token/form), and the registration goes to the Secretary.
import { useEffect, useMemo, useRef, useState } from 'react';
import { BadgeIndianRupee, Briefcase, Camera, Eye, FileText, Home, Info, Scale, Send, Upload, User } from 'lucide-react';
import { api, formData } from '../../lib/api';
import { fmtDate, iso, today } from '../../lib/dates';
import { adv } from '../../lib/format';
import { PHOTO_ACCEPT, PHOTO_MAX_MB, photoProblem } from '../../lib/photo';
import { BLOOD_GROUPS } from '../../config/constants';
import DateInput from '../../components/DateInput';
import FilePicker from '../../components/FilePicker';
import { MembershipFormModal, UNDERTAKING } from '../../components/MembershipForm';
import { useToast } from '../../components/ui';
import { FormPart } from './Auth';

// The documents, as the API names them (backend lib/members.js MEMBER_DOCUMENTS).
const DOCUMENTS = [
  { kind: 'aadhaar', label: 'Aadhaar card', name: 'Aadhaar card', hint: 'Both sides, in one file' },
  { kind: 'law-degree', label: 'Law degree (LL.B.)', name: 'law degree', hint: 'The degree certificate' },
  { kind: 'enrolment', label: 'Enrolment certificate', name: 'enrolment certificate', hint: 'From the Bar Council of Punjab & Haryana' },
  { kind: 'cop', label: 'Certificate of Practice (COP)', name: 'Certificate of Practice (COP)', hint: 'Issued by the Bar Council · optional', optional: true },
];
// In page order: the first one with a problem gets the cursor.
const FIELDS = [
  'feeCategory', 'fatherName', 'bloodGroup', 'residence', 'address',
  'enrolmentDate', 'placeOfPractice', 'mentorName', 'mentorChamber', 'votePlace', 'otherBarMembership', 'pastService',
  'photo', ...DOCUMENTS.map((d) => d.kind), 'undertaking',
];

/** The membership types a new member can apply as (the fees: Admin → Subscription Fees). */
const FEE_TYPES = {
  NEW_MEMBER: { label: 'New member', hint: 'Joining the Bar Association as a practising advocate.' },
  RETIRED: { label: 'After retirement', hint: 'Joining after retiring from Govt / Semi Govt / Private service, or a pensioner.' },
};

/** An answer as saved ("No", or the particulars; "Yes" from before particulars were asked) → { answer: '' | 'no' | 'yes', text }. */
const yesNo = (saved) => (saved == null ? { answer: '', text: '' } : saved === 'No' ? { answer: 'no', text: '' } : { answer: 'yes', text: saved === 'Yes' ? '' : saved });
const answerOf = ({ answer, text }) => (answer === 'no' ? 'No' : answer === 'yes' ? text.trim() : '');

/** Items 10 and 13 of the paper form: No, or Yes with the particulars in a box. */
function YesNo({ id, label, placeholder, value, onChange, invalid, error }) {
  return (
    <div className="field span-2" id={`mf-${id}`} tabIndex={-1}>
      <span className="field__label">{label}<span className="req">*</span></span>
      <div className="yesno" role="radiogroup" aria-label={label}>
        <label className="check"><input type="radio" name={id} checked={value.answer === 'no'} onChange={() => onChange({ ...value, answer: 'no' })} {...invalid} /> <span>No</span></label>
        <label className="check"><input type="radio" name={id} checked={value.answer === 'yes'} onChange={() => onChange({ ...value, answer: 'yes' })} /> <span>Yes</span></label>
      </div>
      {value.answer === 'yes' && (
        <input id={`mf-${id}-text`} className="input" maxLength={300} placeholder={placeholder} aria-label={`${label} Give the particulars`}
          value={value.text} onChange={(e) => onChange({ answer: 'yes', text: e.target.value })} {...invalid} autoFocus={!value.text} />
      )}
      {error}
    </div>
  );
}

/** What is wrong with a chosen document, or null (PDF, JPG or PNG, up to 5 MB, as the API). */
function documentProblem(file) {
  if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) return 'Upload a PDF, JPG or PNG file.';
  if (file.size > 5 * 1024 * 1024) return 'The file is larger than 5 MB. Please upload a smaller scan or photo.';
  return null;
}

/** A picture's address while it is shown (a chosen file), or the saved one. */
function usePictureSrc(file, saved) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return url ?? saved ?? null;
}

export default function MembershipFormCard({ token, reg, onSubmitted }) {
  const toast = useToast();
  const saved = reg.form;
  const fees = (reg.joiningFees ?? []).filter((f) => FEE_TYPES[f.category]); // the membership types open now
  const uploaded = Object.fromEntries(saved.documents.map((d) => [d.kind, d.uploaded])); // from an earlier try
  const [values, setValues] = useState({
    fatherName: saved.fatherName ?? '', residence: saved.residence ?? '', address: saved.address ?? '',
    bloodGroup: saved.bloodGroup ?? '', feeCategory: saved.feeCategory ?? 'NEW_MEMBER',
    enrolmentDate: saved.enrolmentDate ?? '', placeOfPractice: saved.placeOfPractice ?? '', votePlace: saved.votePlace ?? '',
    mentorName: saved.mentorName ?? '', mentorChamber: saved.mentorChamber ?? '',
  });
  const [otherBar, setOtherBar] = useState(() => yesNo(saved.otherBarMembership));
  const [service, setService] = useState(() => yesNo(saved.pastService));
  const [photo, setPhoto] = useState(null);
  const [docs, setDocs] = useState({}); // kind → File
  const [undertaking, setUndertaking] = useState(false);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState(false);
  const formRef = useRef(null);
  const photoSrc = usePictureSrc(photo, saved.photo);

  const clear = (name) => setErrors((e) => { if (!e[name]) return e; const next = { ...e }; delete next[name]; return next; });
  const set = (name) => (e) => { setValues((v) => ({ ...v, [name]: e.target.value })); clear(name); };
  // A chosen file is checked at once, so a wrong one is not found out only after filling in the rest.
  const choose = (name, store, problem) => (file) => {
    store(file);
    const message = file && problem(file);
    if (message) setErrors((e) => ({ ...e, [name]: message })); else clear(name);
  };
  const invalid = (name) => (errors[name] ? { 'aria-invalid': true, 'aria-describedby': `mf-err-${name}` } : {});
  const errorFor = (name) => errors[name] && <span id={`mf-err-${name}`} className="field__error">{errors[name]}</span>;

  const check = () => {
    const e = {};
    if (!values.fatherName.trim()) e.fatherName = 'Enter your father’s or husband’s name.';
    if (!fees.some((f) => f.category === values.feeCategory)) e.feeCategory = 'Choose your membership type.';
    if (!values.residence.trim()) e.residence = 'Enter your permanent address.';
    if (!values.enrolmentDate) e.enrolmentDate = 'Enter the date on your licence.';
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(values.enrolmentDate)) e.enrolmentDate = 'Enter a valid date, as dd/mm/yyyy.';
    else if (values.enrolmentDate > iso(today())) e.enrolmentDate = 'The date can’t be in the future.';
    else if (saved.enrolmentYear && +values.enrolmentDate.slice(0, 4) !== saved.enrolmentYear) e.enrolmentDate = `The date must be in ${saved.enrolmentYear}, your year of enrolment.`;
    if (!values.placeOfPractice.trim()) e.placeOfPractice = 'Enter your place of practice.';
    if (!values.mentorName.trim()) e.mentorName = 'Enter the name of the advocate.';
    if (!values.votePlace.trim()) e.votePlace = 'Say where you would like to cast your vote.';
    if (!answerOf(otherBar)) e.otherBarMembership = otherBar.answer === 'yes' ? 'Give the particulars.' : 'Choose No or Yes.';
    if (!answerOf(service)) e.pastService = service.answer === 'yes' ? 'Give the particulars.' : 'Choose No or Yes.';
    if (!photo && !saved.photo) e.photo = 'Upload your photo.';
    else if (photo && photoProblem(photo)) e.photo = photoProblem(photo);
    DOCUMENTS.forEach((d) => {
      if (!docs[d.kind] && !uploaded[d.kind]) { if (!d.optional) e[d.kind] = `Upload your ${d.name}.`; }
      else if (docs[d.kind] && documentProblem(docs[d.kind])) e[d.kind] = documentProblem(docs[d.kind]);
    });
    if (!undertaking) e.undertaking = 'Please tick to accept the undertaking.';
    return e;
  };
  const show = (errs) => {
    setErrors(errs);
    setError(Object.keys(errs).length === 1 ? 'Please correct the highlighted field.' : 'Please correct the highlighted fields.');
    const first = FIELDS.find((k) => errs[k]);
    requestAnimationFrame(() => {
      const el = document.getElementById(`mf-${first}`);
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el?.focus?.({ preventScroll: true });
    });
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = check();
    if (Object.keys(errs).length) { show(errs); return; }
    setBusy(true);
    setError('');
    try {
      const page = await api.post(`/registration/${token}/form`, formData({ ...values, otherBarMembership: answerOf(otherBar), pastService: answerOf(service), undertaking, photo, ...docs }));
      toast('Membership form submitted. We have emailed you a confirmation.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      onSubmitted(page);
    } catch (err) {
      const details = err.details ?? [];
      if (details.length && details.every((d) => FIELDS.includes(d?.field))) {
        const errs = {};
        details.forEach((d) => { errs[d.field] ??= d.message; });
        show(errs);
      } else setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  // The form as it would print: what is typed now, the chosen photo, and which documents are attached.
  const preview = {
    name: reg.name, referenceNo: reg.referenceNo, enrolment: reg.enrolment, enrolledYear: saved.enrolmentYear,
    fatherName: values.fatherName.trim(), dateOfBirth: saved.dateOfBirth, bloodGroup: values.bloodGroup, phone: saved.mobile, email: reg.email,
    residence: values.residence.trim(), address: values.address.trim(), chamberNo: saved.chamber ?? '',
    enrolmentDate: values.enrolmentDate, placeOfPractice: values.placeOfPractice.trim(), votePlace: values.votePlace.trim(),
    mentorName: values.mentorName.trim(), mentorChamber: values.mentorChamber.trim(),
    otherBarMembership: answerOf(otherBar) || null, pastService: answerOf(service) || null,
    photoSrc,
    documentList: DOCUMENTS.map((d) => [d.label, docs[d.kind]?.name ?? (uploaded[d.kind] ? 'Uploaded' : null)]),
  };

  return (
    <form ref={formRef} className="card fees__card register-form" onSubmit={submit} noValidate>
      <h2>Membership form</h2>
      <p className="fees__intro">Fill in the form, upload your photo and documents, and accept the undertaking. Use <b>View form</b> to check it, then <b>Submit form</b>. Your registration is reviewed after you submit it.</p>

      <FormPart icon={BadgeIndianRupee} title="Membership type">
        <div className="form-grid">
          <div className="field span-2" id="mf-feeCategory" tabIndex={-1}>
            <span className="field__label">Apply as<span className="req">*</span></span>
            <div className="feetype" role="radiogroup" aria-label="Membership type">
              {fees.map((f) => (
                <label key={f.category} className={`feetype__option${values.feeCategory === f.category ? ' is-on' : ''}`}>
                  <input type="radio" name="feeCategory" value={f.category} checked={values.feeCategory === f.category} onChange={set('feeCategory')} {...invalid('feeCategory')} />
                  <span className="feetype__text">
                    <b>{FEE_TYPES[f.category].label}</b>
                    <span className="feetype__hint">{FEE_TYPES[f.category].hint}</span>
                  </span>
                </label>
              ))}
            </div>
            {errorFor('feeCategory')}
          </div>
        </div>
      </FormPart>

      <FormPart icon={User} title="Personal details">
        <div className="form-grid">
          <div className="field span-2"><span className="field__label">Full name</span><p className="strong" style={{ margin: 0 }}>{adv(reg.name)}</p><span className="field__hint">As you registered. Date of birth: {saved.dateOfBirth ? fmtDate(saved.dateOfBirth) : '—'} · Mobile: {saved.mobile} · Enrolment no.: {reg.enrolment}{saved.enrolmentDate ? `, dated ${fmtDate(saved.enrolmentDate)}` : ''}</span></div>
          <div className="field span-2"><label htmlFor="mf-fatherName">Father’s / husband’s name<span className="req">*</span></label><input id="mf-fatherName" className="input" maxLength={120} value={values.fatherName} onChange={set('fatherName')} {...invalid('fatherName')} />{errorFor('fatherName')}</div>
          <div className="field field--half"><label htmlFor="mf-bloodGroup">Blood group</label><select id="mf-bloodGroup" className="select" value={values.bloodGroup} onChange={set('bloodGroup')}><option value="">—</option>{BLOOD_GROUPS.map((b) => <option key={b}>{b}</option>)}</select></div>
        </div>
      </FormPart>

      <FormPart icon={Home} title="Address">
        <div className="form-grid">
          <div className="field span-2"><label htmlFor="mf-residence">Permanent address<span className="req">*</span></label><textarea id="mf-residence" className="input" rows={2} maxLength={200} value={values.residence} onChange={set('residence')} {...invalid('residence')} />{errorFor('residence')}</div>
          <div className="field span-2"><label htmlFor="mf-address">Correspondence address</label><textarea id="mf-address" className="input" rows={2} maxLength={200} value={values.address} onChange={set('address')} {...invalid('address')} />{errorFor('address') || <span className="field__hint">Leave empty if it is the same as your permanent address. Shown in the members’ e-Directory.</span>}</div>
        </div>
      </FormPart>

      <FormPart icon={Scale} title="Enrolment and practice">
        <div className="form-grid">
          <div className="field field--half"><label htmlFor="mf-enrolmentDate">Date on licence issued<span className="req">*</span></label><DateInput id="mf-enrolmentDate" min="1950-01-01" max={iso(today())} value={values.enrolmentDate} onChange={(v) => { setValues((x) => ({ ...x, enrolmentDate: v })); clear('enrolmentDate'); }} {...invalid('enrolmentDate')} />{errorFor('enrolmentDate') || <span className="field__hint">Enrolment date, as on the licence issued by the Bar Council.</span>}</div>
          <div className="field field--half"><label htmlFor="mf-placeOfPractice">Place of practice<span className="req">*</span></label><input id="mf-placeOfPractice" className="input" maxLength={120} placeholder="e.g. District Courts, SAS Nagar (Mohali)" value={values.placeOfPractice} onChange={set('placeOfPractice')} {...invalid('placeOfPractice')} />{errorFor('placeOfPractice')}</div>
          <div className="field field--half"><label htmlFor="mf-mentorName">Advocate under whom you will start practice<span className="req">*</span></label><input id="mf-mentorName" className="input" maxLength={120} placeholder="Name of the advocate" value={values.mentorName} onChange={set('mentorName')} {...invalid('mentorName')} />{errorFor('mentorName') || <span className="field__hint">Their signature is needed on the printed form.</span>}</div>
          <div className="field field--half"><label htmlFor="mf-mentorChamber">Chamber no. of the advocate</label><input id="mf-mentorChamber" className="input" maxLength={20} placeholder="e.g. 41" value={values.mentorChamber} onChange={set('mentorChamber')} {...invalid('mentorChamber')} />{errorFor('mentorChamber')}</div>
          <div className="field span-2"><label htmlFor="mf-votePlace">Where would you like to cast your vote?<span className="req">*</span></label><input id="mf-votePlace" className="input" maxLength={120} placeholder="e.g. District Bar Association, SAS Nagar (Mohali)" value={values.votePlace} onChange={set('votePlace')} {...invalid('votePlace')} />{errorFor('votePlace') || <span className="field__hint">Once you are confirmed as a permanent member after two years. A separate application is made to the President for the right to vote.</span>}</div>
        </div>
      </FormPart>

      <FormPart icon={Briefcase} title="Other details">
        <div className="form-grid">
          <YesNo id="otherBarMembership" label="Are you a member of any other Bar Association?" placeholder="Name of the Bar Association and particulars"
            value={otherBar} onChange={(v) => { setOtherBar(v); clear('otherBarMembership'); }} invalid={invalid('otherBarMembership')} error={errorFor('otherBarMembership')} />
          <YesNo id="pastService" label="Have you been in any Govt / Semi Govt / private service?" placeholder="Particulars of the service; if pensioner, the PPO order details"
            value={service} onChange={(v) => { setService(v); clear('pastService'); }} invalid={invalid('pastService')} error={errorFor('pastService')} />
        </div>
      </FormPart>

      <FormPart icon={Camera} title="Photo" text="A recent passport-size photo. It is shown in the e-Directory and on your ID card once you are a member.">
        <div className="form-grid">
          <div className="field field--half field--full-phone" id="mf-photo" tabIndex={-1}>
            <span className="field__label">Your photo<span className="req">*</span></span>
            <FilePicker photo accept={PHOTO_ACCEPT} file={photo} onChange={choose('photo', setPhoto, photoProblem)}
              icon={Camera} title={saved.photo ? 'Photo uploaded · choose to replace' : 'Choose a photo of yourself'} hint={`JPG, PNG or WebP · up to ${PHOTO_MAX_MB} MB`} alt="The photo you chose" aria-label="Your photo" {...invalid('photo')} />
            {errorFor('photo')}
          </div>
        </div>
      </FormPart>

      <FormPart icon={FileText} title="Documents" text="A clear scan or photo of each: PDF, JPG or PNG, up to 5 MB.">
        <div className="form-grid">
          {DOCUMENTS.map((d, i) => (
            <div key={d.kind} className="field" id={`mf-${d.kind}`} tabIndex={-1}>
              <span className="field__label">{i + 1}. {d.label}{!d.optional && <span className="req">*</span>}</span>
              <FilePicker accept=".pdf,.jpg,.jpeg,.png" file={docs[d.kind] ?? null} onChange={choose(d.kind, (f) => setDocs((x) => ({ ...x, [d.kind]: f })), documentProblem)}
                icon={Upload} title={uploaded[d.kind] ? 'Uploaded · choose to replace' : `Upload your ${d.name}`} hint={d.hint} alt={`The ${d.label} you chose`} aria-label={d.label} {...invalid(d.kind)} />
              {errorFor(d.kind)}
            </div>
          ))}
        </div>
      </FormPart>

      <div className="field regconfirm" id="mf-undertaking" tabIndex={-1}>
        <span className="field__label">Undertaking<span className="req">*</span></span>
        <label className="check"><input type="checkbox" checked={undertaking} onChange={(e) => { setUndertaking(e.target.checked); clear('undertaking'); }} {...invalid('undertaking')} /> <span>{UNDERTAKING}</span></label>
        {errorFor('undertaking')}
      </div>

      {error && <div className="note" role="alert" style={{ marginTop: 16 }}><Info /><span>{error}</span></div>}
      <div className="mf-actions" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 24 }}>
        <button type="button" className="btn btn--lg" style={{ flex: '1 1 200px' }} onClick={() => setViewing(true)}><Eye /> View form</button>
        <button type="submit" className="btn btn--primary btn--lg" style={{ flex: '1 1 200px' }} disabled={busy}><Send /> {busy ? 'Submitting…' : 'Submit form'}</button>
      </div>
      {viewing && <MembershipFormModal m={preview} preview onClose={() => setViewing(false)} />}
    </form>
  );
}
