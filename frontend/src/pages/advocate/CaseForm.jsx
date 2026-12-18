import { useEffect, useMemo, useRef, useState } from 'react';
import { CASE_STATUSES } from '../../config/constants';
import DateInput from '../../components/DateInput';
import { Drawer, useToast } from '../../components/ui';
import { api, useApi } from '../../lib/api';
import { useCourtList } from '../../lib/courts';
import { addDays, iso, parse, today } from '../../lib/dates';
import { closedReason } from '../../lib/holidays';

/** For the My Cases filter: the courts in the database plus any other court this advocate has used. */
export function useCourts() {
  const { courts } = useCourtList();
  const q = useApi('/diary/courts');
  return useMemo(() => [...new Set([...courts, ...(q.data || [])])], [courts, q.data]);
}

// Form fields in order: the first one with a problem gets the cursor.
const FIELDS = ['title', 'caseNo', 'type', 'client', 'court', 'prDate', 'nextDate', 'stage', 'status', 'proceedings', 'notes'];
// "Update next date" sends some fields under other names (backend routes/diary.js).
const API_FIELD = { hearingDate: 'prDate', nextPurpose: 'stage' };
// Changing one of these can make another field's message wrong, so clear that too.
const RELATED = { prDate: ['nextDate'], status: ['nextDate'] };

// Case numbers as courts write them: CS/1182/2024, CRM-M-1234-2024, Crl. A. 45/2023.
const CASE_NO_CHARS = /^[A-Za-z0-9][A-Za-z0-9 ./()-]*$/;
const EARLIEST = '1950-01-01';
const NEXT_DATE_YEARS = 5; // a next date further away than this is almost always a typo
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/; // DateInput gives YYYY-MM-DD, or the typed text if it is not a real date
const REAL_DATE = 'Enter a real date as dd/mm/yyyy, e.g. 15/05/2019.';
const dmy = (s) => s.split('-').reverse().join('/');
const plusYears = (s, n) => `${Number(s.slice(0, 4)) + n}${s.slice(4)}`;

/** No hearing can be listed on a Sunday or a court holiday. A date that was already saved with the case is left alone. */
function closedProblem(date, holidays, saved) {
  const reason = ISO_RE.test(date) && date !== saved && closedReason(date, holidays);
  return reason ? `The courts are closed on ${dmy(date)} (${reason}). Choose another date.` : null;
}

/**
 * The same rules as the API (backend routes/diary.js), checked here first so every problem
 * shows under its own field at once.
 * Add / edit checks dates only when they change, so an old case can always be edited.
 * → { field: message }
 */
function checkCase(f, mode, initial, holidays) {
  const e = {};
  const t = iso(today());
  const latest = plusYears(t, NEXT_DATE_YEARS);
  const v = (k) => String(f[k] ?? '').trim();
  const max = (k, n) => { if (!e[k] && v(k).length > n) e[k] = `Use at most ${n} characters.`; };

  if (mode !== 'update') {
    if (!v('title')) e.title = 'Enter the case title, e.g. Party A vs. Party B.';
    max('title', 250);
    const no = v('caseNo').replace(/\s+/g, ' ');
    if (!no) e.caseNo = 'Enter the case number, e.g. CS/1182/2024.';
    else if (no.length > 60) e.caseNo = 'Use at most 60 characters.';
    else if (!CASE_NO_CHARS.test(no)) e.caseNo = 'Use only letters, numbers, spaces and / - . ( )';
    else if (!/\d/.test(no)) e.caseNo = 'Include the number, e.g. CS/1182/2024.';
    max('type', 80);
    max('client', 60);
    max('notes', 4000);
  } else {
    max('proceedings', 4000);
  }
  if (!v('court')) e.court = 'Choose the court.';
  max('stage', 160);

  const pr = v('prDate');
  const disposed = f.status === 'Disposed';
  const next = disposed ? '' : v('nextDate');
  const prOk = ISO_RE.test(pr);
  if (mode === 'update') {
    const prev = initial.prDate;
    if (!pr) e.prDate = 'Enter the hearing date.';
    else if (!prOk) e.prDate = REAL_DATE;
    else if (pr > t) e.prDate = 'The hearing date can’t be in the future.';
    else if (prev && pr < prev) e.prDate = `Can’t be before the previous date (${dmy(prev)}).`;
    if (next && !ISO_RE.test(next)) e.nextDate = REAL_DATE;
    else if (next && prOk && next <= pr) e.nextDate = 'Must be after the hearing date.';
    else if (next && next > latest) e.nextDate = `Enter a date within the next ${NEXT_DATE_YEARS} years.`;
    else if (!next && !disposed && f.status !== 'Reserved') e.nextDate = 'Enter the next date, or set the status to Reserved or Disposed.';
  } else if (!initial?.id) {
    // A new case: only its next date (there is no previous date yet).
    if (next && !ISO_RE.test(next)) e.nextDate = REAL_DATE;
    else if (next && next < t) e.nextDate = 'The next date can’t be in the past.';
    else if (next && next > latest) e.nextDate = `Enter a date within the next ${NEXT_DATE_YEARS} years.`;
    else if (!next && !disposed && f.status !== 'Reserved') e.nextDate = 'Enter the next date, or set the status to Reserved or Disposed.';
  } else {
    const prChanged = pr !== (initial?.prDate || '');
    const nextChanged = next !== (initial?.nextDate || '');
    if (pr && !prOk) e.prDate = REAL_DATE; // not required: a case added with only its next date has none
    else if (prChanged && pr > t) e.prDate = 'The Pr. date can’t be in the future.';
    else if (prChanged && pr < EARLIEST) e.prDate = `Enter a date from ${dmy(EARLIEST)} onwards.`;
    if (next && !ISO_RE.test(next)) e.nextDate = REAL_DATE;
    else if (next && (prChanged || nextChanged)) {
      if (prOk && next <= pr) e.nextDate = `Must be after the Pr. date (${dmy(pr)}).`;
      else if (next > latest) e.nextDate = `Enter a date within the next ${NEXT_DATE_YEARS} years.`;
    }
  }
  const closed = !e.nextDate && next && closedProblem(next, holidays, initial?.nextDate);
  if (closed) e.nextDate = closed;
  return e;
}

/**
 * Add / edit a case, or record a hearing ("update" mode):
 * the old Next date becomes the Pr. date and a new Next date is entered.
 * Saves through the API and calls onSave(savedCase).
 */
/** The court list's last option: type a court that is not in the list. */
const OTHER_COURT = '__other__';

export default function CaseForm({ initial, mode = 'edit', onSave, onClose }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const adding = mode === 'edit' && !initial?.id; // a new case: only the next date is asked
  const blank = { caseNo: '', type: '', title: '', client: '', court: '', prDate: '', nextDate: '', stage: '', status: 'Active', notes: '' };
  const [f, setF] = useState(() => {
    if (mode === 'update' && initial) {
      // The hearing being recorded: the listed next date once it has come, otherwise today.
      const t = iso(today());
      const heard = initial.nextDate && initial.nextDate <= t ? initial.nextDate : t;
      return { ...initial, prDate: heard, nextDate: '', proceedings: '' };
    }
    return { ...blank, ...initial };
  });
  const { courts: listed, ready: courtsReady, failed: courtsFailed } = useCourtList();
  const courts = listed;
  // "Other": a court that is not in the list, typed in. A case saved with such a court opens with "Other" chosen
  // and its name in the box (also a court that is no longer offered), once the list has loaded.
  const [otherCourt, setOtherCourt] = useState(false);
  useEffect(() => {
    if (courtsReady && initial?.court && !listed.includes(initial.court)) setOtherCourt(true);
  }, [courtsReady]); // eslint-disable-line react-hooks/exhaustive-deps -- only when the list arrives
  const chooseCourt = (e) => {
    const other = e.target.value === OTHER_COURT;
    setOtherCourt(other);
    setValue('court', other ? '' : e.target.value);
    if (other) requestAnimationFrame(() => otherRef.current?.focus()); // straight on to typing the name
  };
  const otherRef = useRef(null);
  const { data: holidays } = useApi('/holidays'); // not loaded: only Sundays are checked here, the API checks the rest
  const [fieldErrors, setFieldErrors] = useState({}); // { caseNo: 'Enter the case number…' }
  // A holiday is pointed out as soon as it is chosen; the other problems on Save.
  const closed = f.status !== 'Disposed' && closedProblem(f.nextDate || '', holidays, initial?.nextDate);
  const shown = closed ? { nextDate: closed, ...fieldErrors } : fieldErrors;
  const formRef = useRef(null);

  const setValue = (k, value) => {
    setF((x) => ({ ...x, [k]: value }));
    const clear = [k, ...(RELATED[k] || [])];
    if (clear.some((n) => fieldErrors[n])) {
      setFieldErrors((errs) => {
        const nextErrs = { ...errs };
        clear.forEach((n) => delete nextErrs[n]);
        return nextErrs;
      });
    }
  };
  const set = (k) => (e) => setValue(k, e.target.value);
  // Mark the fields and put the cursor in the first one.
  const showFieldErrors = (errs) => {
    setFieldErrors(errs);
    const first = FIELDS.find((k) => errs[k]);
    requestAnimationFrame(() => {
      let el = formRef.current?.elements.namedItem(first);
      if (el?.type === 'hidden') el = el.parentElement.querySelector('input:not([type=hidden])'); // a DateInput: its text box
      el?.focus?.();
    });
  };
  const invalid = (name) => (shown[name] ? { 'aria-invalid': true, 'aria-describedby': `cf-err-${name}` } : {});
  const errorFor = (name) => shown[name] && <span id={`cf-err-${name}`} className="field__error">{shown[name]}</span>;

  const submit = async (e) => {
    e.preventDefault();
    const errs = checkCase({ ...f, court: (f.court || '').trim() }, mode, initial, holidays);
    if (otherCourt && errs.court) errs.court = 'Type the name of the court.';
    if (otherCourt && (f.court || '').trim().length > 120) errs.court = 'Use at most 120 characters.';
    if (Object.keys(errs).length) { showFieldErrors(errs); return; }
    setBusy(true);
    try {
      let saved;
      if (mode === 'update') {
        saved = await api.post(`/diary/cases/${initial.id}/next-date`, {
          hearingDate: f.prDate,
          purpose: initial.stage || null,
          proceedings: f.proceedings || null,
          nextDate: f.status === 'Disposed' ? null : f.nextDate || null,
          nextPurpose: f.stage || null,
          court: f.court,
          status: f.status,
        });
      } else {
        const body = {
          caseNo: f.caseNo, type: f.type || null, title: f.title, client: f.client || null, court: f.court,
          prDate: f.prDate || null, nextDate: f.status === 'Disposed' ? null : f.nextDate || null,
          stage: f.stage || null, status: f.status, notes: f.notes || null,
        };
        saved = initial?.id ? await api.patch(`/diary/cases/${initial.id}`, body) : await api.post('/diary/cases', body);
      }
      await onSave(saved);
    } catch (err) {
      // Field problems (and "already in your diary") go under their fields; anything else in a toast.
      const details = Array.isArray(err.details) ? err.details.map((d) => ({ ...d, field: API_FIELD[d?.field] ?? d?.field })) : [];
      if (details.length && details.every((d) => FIELDS.includes(d.field))) {
        const errs2 = {};
        details.forEach((d) => { errs2[d.field] ??= d.message; });
        showFieldErrors(errs2);
      } else {
        toast.error(err);
      }
    } finally {
      setBusy(false);
    }
  };

  const title = mode === 'update' ? 'Update next date' : initial?.id ? 'Edit case' : 'Add a case';
  const subtitle = mode === 'update' ? `${initial.caseNo} · ${initial.title}` : 'Fields marked * are required';
  const t = iso(today());
  const req = <span className="req" aria-hidden="true">*</span>;

  return (
    <Drawer
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      footer={<><button className="btn" onClick={onClose} disabled={busy}>Cancel</button><button className="btn btn--primary" form="case-form" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></>}
    >
      <form id="case-form" ref={formRef} onSubmit={submit} className="form-grid" noValidate>
        {mode !== 'update' && (
          <>
            <div className="field span-2"><label htmlFor="cf-title">Case title{req}</label><input id="cf-title" name="title" className="input" required maxLength={250} value={f.title} onChange={set('title')} placeholder="Party A vs. Party B" {...invalid('title')} />{errorFor('title')}</div>
            <div className="field"><label htmlFor="cf-no">Case no.{req}</label><input id="cf-no" name="caseNo" className="input mono" required maxLength={60} value={f.caseNo} onChange={set('caseNo')} placeholder="CS/1182/2024" autoComplete="off" {...invalid('caseNo')} />{errorFor('caseNo')}</div>
            <div className="field"><label htmlFor="cf-type">Case type</label><input id="cf-type" name="type" className="input" maxLength={80} value={f.type || ''} onChange={set('type')} placeholder="Civil Suit" {...invalid('type')} />{errorFor('type')}</div>
            <div className="field"><label htmlFor="cf-client">Appearing for</label><input id="cf-client" name="client" className="input" maxLength={60} value={f.client || ''} onChange={set('client')} placeholder="Plaintiff / Accused…" {...invalid('client')} />{errorFor('client')}</div>
          </>
        )}
        <div className={`field${mode === 'update' ? ' span-2' : ''}`}>
          <label htmlFor="cf-court">Court{req}</label>
          <select id="cf-court" name={otherCourt ? undefined : 'court'} className="select" required value={otherCourt ? OTHER_COURT : f.court} onChange={chooseCourt} {...(otherCourt ? {} : invalid('court'))}>
            {!f.court && !otherCourt && <option value="">{courtsReady ? 'Choose a court…' : 'Loading courts…'}</option>}
            {courts.map((c) => <option key={c}>{c}</option>)}
            {courtsReady && <option value={OTHER_COURT}>Other (type the court name)</option>}
          </select>
          {otherCourt && (
            <input ref={otherRef} name="court" className="input" style={{ marginTop: 8 }} maxLength={120} placeholder="Type the court name"
              aria-label="Court name" value={f.court || ''} onChange={set('court')} {...invalid('court')} />
          )}
          {courtsFailed && !courts.length
            ? <span className="field__error">Couldn’t load the list of courts. Close this form and open it again.</span>
            : errorFor('court')}
        </div>
        {!adding && (
          <div className="field">
            <label htmlFor="cf-pr">{mode === 'update' ? 'Hearing date' : 'Pr. date (previous)'}{mode === 'update' && req}</label>
            <DateInput id="cf-pr" name="prDate" required={mode === 'update'} value={f.prDate || ''} onChange={(v) => setValue('prDate', v)}
              min={mode === 'update' ? initial.prDate || EARLIEST : EARLIEST} max={t} {...invalid('prDate')} />
            {errorFor('prDate')}
          </div>
        )}
        <div className="field">
          <label htmlFor="cf-next">Next date{adding && f.status !== 'Disposed' && f.status !== 'Reserved' && req}</label>
          <DateInput id="cf-next" name="nextDate" value={f.nextDate || ''} onChange={(v) => setValue('nextDate', v)} disabled={f.status === 'Disposed'}
            min={adding ? t : ISO_RE.test(f.prDate || '') ? iso(addDays(parse(f.prDate), 1)) : EARLIEST} max={plusYears(t, NEXT_DATE_YEARS)} {...invalid('nextDate')} />
          {errorFor('nextDate')}
        </div>
        <div className="field"><label htmlFor="cf-stage">{mode === 'update' ? 'Next date for (stage / purpose)' : 'Stage / purpose'}</label><input id="cf-stage" name="stage" className="input" maxLength={160} value={f.stage || ''} onChange={set('stage')} placeholder="Evidence, arguments…" {...invalid('stage')} />{errorFor('stage')}</div>
        <div className="field"><label htmlFor="cf-status">Case status{req}</label>
          <select id="cf-status" name="status" className="select" value={f.status} onChange={set('status')} {...invalid('status')}>{CASE_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
          {errorFor('status')}
        </div>
        {mode === 'update' && (
          <div className="field span-2"><label htmlFor="cf-proc">What happened today (one line is enough)</label><textarea id="cf-proc" name="proceedings" className="textarea" maxLength={4000} value={f.proceedings} onChange={set('proceedings')} placeholder="e.g. PW-2 cross-examined. Adjourned for remaining evidence." {...invalid('proceedings')} />{errorFor('proceedings')}</div>
        )}
        {mode !== 'update' && (
          <div className="field span-2"><label htmlFor="cf-notes">Private notes</label><textarea id="cf-notes" name="notes" className="textarea" rows={3} maxLength={4000} value={f.notes || ''} onChange={set('notes')} placeholder="Only you can see these." {...invalid('notes')} />{errorFor('notes')}</div>
        )}
      </form>
    </Drawer>
  );
}
