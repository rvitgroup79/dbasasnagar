// A date field that works the same in every browser: type the date as dd/mm/yyyy
// (the slashes are added as you type), or pick it from the calendar, which has
// month and year lists for dates years back. Clicking the box or the calendar
// button opens the calendar; from the box, typing still works and the calendar
// follows the typed date. Weeks start on Monday, as on the site's calendars.
// Keyboard: ↓ in the box goes into the calendar, arrows move by day/week,
// Page Up/Down by month (with Shift: by year), Enter picks, Esc closes.
//
// In a form it sends YYYY-MM-DD under `name` (a hidden input), like
// <input type="date">; `required` and other input attributes go on the text box.
// A typed text that is not a real date (or is outside min/max) stops a form that
// the browser checks, with a message on the box; in a noValidate form the typed
// text is sent instead, so the form's own check can say so.
//   <DateInput id="x" name="since" max={iso(today())} />                 uncontrolled
//   <DateInput value={d} onChange={setD} />                              controlled
import { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { iso, parse, today } from '../lib/dates';

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = Array.from({ length: 12 }, (_, m) => new Intl.DateTimeFormat('en-IN', { month: 'long' }).format(new Date(2000, m, 1)));
const dayLabel = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 'YYYY-MM-DD' → 'dd/mm/yyyy' */
const toText = (s) => (s && ISO_RE.test(s) ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : s || '');

/** 'dd/mm/yyyy' (also d/m/yyyy, dd-mm-yyyy, dd.mm.yyyy, ddmmyyyy) → 'YYYY-MM-DD', or null if not a real date. */
function fromText(t) {
  const s = t.trim();
  const m = s.match(/^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{4})$/) || s.match(/^(\d{2})(\d{2})(\d{4})$/);
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d ? iso(dt) : null;
}

/** What the form receives for this text: '' / 'YYYY-MM-DD' / the text itself if it is not a date. */
const valueOf = (t) => (t.trim() ? fromText(t) ?? t.trim() : '');

const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const addMonths = (s, n) => {
  const d = parse(s);
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate(); // 31 Jan + 1 month → 28/29 Feb
  return iso(new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last)));
};
const clamp = (s, min, max) => (s < min ? min : s > max ? max : s);

const POP_WIDTH = 312; // .datepop's width in components.css
const EDGE = 8; // the calendar keeps this far from the edge that would cut it off

/**
 * How far to move the calendar from the field's left edge (px; usually 0, or less than 0 to move it left),
 * so that it is not cut off by the drawer, dialog or window it is in. In a drawer it would otherwise stick
 * out on the right: the drawer then scrolls sideways and the whole form moves left.
 */
function popShift(wrap) {
  const at = wrap.getBoundingClientRect();
  let lo = 0;
  let hi = document.documentElement.clientWidth;
  for (let el = wrap.parentElement; el && el !== document.body; el = el.parentElement) {
    if (getComputedStyle(el).overflowX !== 'visible') { // the nearest box that scrolls or clips: its inside edges
      const r = el.getBoundingClientRect();
      lo = Math.max(lo, r.left + el.clientLeft);
      hi = Math.min(hi, r.left + el.clientLeft + el.clientWidth);
      break;
    }
  }
  const width = Math.min(POP_WIDTH, window.innerWidth - 32); // as max-width in the CSS
  let x = 0;
  if (at.left + width > hi - EDGE) x = hi - EDGE - width - at.left;
  if (at.left + x < lo + EDGE) x = lo + EDGE - at.left;
  return Math.round(x);
}

/** The 42 days (6 weeks, Monday first) shown for a month. */
function monthDays(y, m) {
  const lead = (new Date(y, m, 1).getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => iso(new Date(y, m, 1 - lead + i)));
}

export default function DateInput({
  value, defaultValue = '', onChange, name, id, min, max, disabled, className = '', placeholder = 'dd/mm/yyyy', ...inputProps
}) {
  const thisYear = today().getFullYear();
  const lo = min || `${thisYear - 100}-01-01`;
  const hi = max || `${thisYear + 10}-12-31`;
  const controlled = value !== undefined;
  const [text, setText] = useState(() => toText(controlled ? value : defaultValue));
  const [open, setOpen] = useState(false);
  const [focusDay, setFocusDay] = useState(null); // the day the keyboard is on, while open
  const [shift, setShift] = useState(0); // popShift, worked out when the calendar opens
  const wrap = useRef(null);
  const field = useRef(null);
  const toggle = useRef(null);
  const grid = useRef(null);
  const pop = useRef(null);
  const moveFocus = useRef(false); // put the cursor on focusDay after the next render (opening, arrow keys)

  // Controlled: follow a new value from outside (but not while it is the one being typed).
  useEffect(() => {
    if (controlled && value !== valueOf(text)) setText(toText(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const current = valueOf(text);
  const emit = (t) => { setText(t); onChange?.(valueOf(t)); };

  // Forms the browser checks (no noValidate) stop on this box with this message when
  // the text is not a real date or is outside min/max. An empty box: only `required` decides.
  const problem = !text.trim() ? ''
    : !ISO_RE.test(current) ? 'Enter a real date as dd/mm/yyyy, e.g. 15/05/2019.'
      : current < lo ? `Choose a date on or after ${toText(lo)}.`
        : current > hi ? `Choose a date on or before ${toText(hi)}.` : '';
  useEffect(() => { field.current?.setCustomValidity(problem); }, [problem]);

  const onType = (e) => {
    let t = e.target.value.replace(/[^\d/.\-\s]/g, '').replace(/([/.\-\s])[/.\-\s]+/g, '$1'); // typing "/" after an added "/" keeps one
    if (t.length > text.length && (/^\d{2}$/.test(t) || /^\d{1,2}\/\d{2}$/.test(t))) t += '/'; // 15 → 15/, 15/05 → 15/05/
    emit(t);
    const v = open && fromText(t);
    if (v) setFocusDay(clamp(v, lo, hi)); // the open calendar turns to the typed date
  };
  const onBlur = () => { // tidy a typed date: 1/5/2019 → 01/05/2019
    const v = fromText(text);
    if (v && toText(v) !== text) emit(toText(v));
  };

  // From the button the cursor goes into the calendar; from the box it stays in the box.
  const openCalendar = (intoCalendar = true) => {
    moveFocus.current = intoCalendar;
    setFocusDay(clamp(ISO_RE.test(current) ? current : iso(today()), lo, hi));
    setShift(wrap.current ? popShift(wrap.current) : 0);
    setOpen(true);
  };
  const close = (refocus) => {
    setOpen(false);
    if (refocus) toggle.current?.focus();
  };
  const pick = (s) => {
    emit(toText(s));
    setOpen(false);
    field.current?.focus();
  };
  const onFieldKey = (e) => { // ↓ in the box: into the calendar (opening it first)
    if (e.key !== 'ArrowDown') return;
    e.preventDefault();
    if (open) grid.current?.querySelector(`[data-day="${focusDay}"]`)?.focus();
    else openCalendar();
  };

  // Opening the calendar or moving with the keys puts the cursor on that day.
  // (Changing the month/year lists or the arrow buttons leaves the cursor where it is.)
  useEffect(() => {
    if (!open || !focusDay || !moveFocus.current) return;
    moveFocus.current = false;
    grid.current?.querySelector(`[data-day="${focusDay}"]`)?.focus();
  }, [open, focusDay]);

  // An opened calendar is scrolled fully into view: near the bottom of the screen, or
  // in a scrolling box such as a drawer, its lower part would otherwise be hidden.
  useEffect(() => {
    if (open) pop.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [open]);

  // Close on a click outside, and on Esc when nothing has the focus (Safari does not
  // focus a clicked button; Esc inside the field is handled on the wrapper below).
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape' && document.activeElement === document.body) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const onGridKey = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    let next = null;
    if (step) next = addDays(focusDay, step);
    else if (e.key === 'PageUp' || e.key === 'PageDown') next = addMonths(focusDay, (e.key === 'PageUp' ? -1 : 1) * (e.shiftKey ? 12 : 1));
    else if (e.key === 'Home') next = addDays(focusDay, -((parse(focusDay).getDay() + 6) % 7));
    else if (e.key === 'End') next = addDays(focusDay, 6 - ((parse(focusDay).getDay() + 6) % 7));
    if (next) {
      e.preventDefault();
      moveFocus.current = true;
      setFocusDay(clamp(next, lo, hi));
    }
  };

  const shown = focusDay ? parse(focusDay) : today();
  const y = shown.getFullYear();
  const m = shown.getMonth();
  const goMonth = (yy, mm) => {
    const last = new Date(yy, mm + 1, 0).getDate();
    setFocusDay(clamp(iso(new Date(yy, mm, Math.min(parse(focusDay).getDate(), last))), lo, hi));
  };
  const years = [];
  for (let yy = Number(hi.slice(0, 4)); yy >= Number(lo.slice(0, 4)); yy -= 1) years.push(yy);
  const todayIso = iso(today());

  return (
    <div
      className="datefield" ref={wrap}
      onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); close(document.activeElement !== field.current); } }}
      // Tabbing out of the field closes the calendar. (No relatedTarget = a click, which the outside-click check handles.)
      onBlur={(e) => { if (open && e.relatedTarget && !wrap.current?.contains(e.relatedTarget)) setOpen(false); }}
    >
      <input
        ref={field} id={id} type="text" inputMode="numeric" autoComplete="off" maxLength={10} placeholder={placeholder}
        className={`input ${className}`.trim()} value={text} onChange={onType} onBlur={onBlur} disabled={disabled}
        onClick={() => { if (!open) openCalendar(false); }} onKeyDown={onFieldKey} {...inputProps}
      />
      {name && <input type="hidden" name={name} value={current} />}
      <button
        ref={toggle} type="button" className="datefield__toggle" disabled={disabled}
        aria-label="Choose a date from the calendar" aria-haspopup="dialog" aria-expanded={open}
        onClick={() => (open ? close(false) : openCalendar())}
      ><Calendar /></button>

      {open && (
        <div className="datepop" ref={pop} role="dialog" aria-label="Choose a date" style={shift ? { left: shift } : undefined}>
          <div className="datepop__head">
            <button type="button" className="datepop__nav" aria-label="Previous month" disabled={iso(new Date(y, m, 0)) < lo} onClick={() => goMonth(y, m - 1)}><ChevronLeft /></button>
            <select className="select select--sm" aria-label="Month" value={m} onChange={(e) => goMonth(y, Number(e.target.value))}>
              {MONTHS.map((name, i) => <option key={name} value={i}>{name}</option>)}
            </select>
            <select className="select select--sm" aria-label="Year" value={y} onChange={(e) => goMonth(Number(e.target.value), m)}>
              {years.map((yy) => <option key={yy} value={yy}>{yy}</option>)}
            </select>
            <button type="button" className="datepop__nav" aria-label="Next month" disabled={iso(new Date(y, m + 1, 1)) > hi} onClick={() => goMonth(y, m + 1)}><ChevronRight /></button>
          </div>
          <div className="datepop__grid" ref={grid} onKeyDown={onGridKey}>
            {DOW.map((d) => <span key={d} className="datepop__dow" aria-hidden="true">{d}</span>)}
            {monthDays(y, m).map((s) => {
              const out = s < lo || s > hi;
              return (
                <button
                  key={s} type="button" data-day={s} tabIndex={s === focusDay ? 0 : -1} disabled={out}
                  className={`datepop__day${s.slice(5, 7) !== String(m + 1).padStart(2, '0') ? ' is-other' : ''}${s === todayIso ? ' is-today' : ''}`}
                  aria-pressed={s === current} aria-label={dayLabel.format(parse(s))}
                  onClick={() => pick(s)}
                >{Number(s.slice(8))}</button>
              );
            })}
          </div>
          <div className="datepop__foot">
            <button type="button" className="btn btn--ghost btn--sm" disabled={todayIso < lo || todayIso > hi} onClick={() => pick(todayIso)}>Today</button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => { emit(''); close(false); field.current?.focus(); }}>Clear</button>
          </div>
        </div>
      )}
    </div>
  );
}
