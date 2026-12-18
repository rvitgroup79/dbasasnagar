import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { AlertTriangle, CheckCircle2, ChevronRight, Loader2, RotateCcw, X } from 'lucide-react';

/* ── Toasts ───────────────────────────────────────────────── */
const ToastCtx = createContext(() => {});
/**
 * const toast = useToast();
 * toast('Saved.')                 — success
 * toast.error(err)                — error (an Error or a message)
 */
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((msg, tone = 'ok') => {
    const id = Math.random().toString(36).slice(2);
    setItems((x) => [...x, { id, msg, tone }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), tone === 'error' ? 6000 : 3600);
  }, []);
  const value = useMemo(() => Object.assign((msg) => push(msg), {
    error: (err) => push(typeof err === 'string' ? err : err?.message || 'Something went wrong.', 'error'),
  }), [push]);
  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div className={`toast${t.tone === 'error' ? ' toast--error' : ''}`} key={t.id}>
            {t.tone === 'error' ? <AlertTriangle /> : <CheckCircle2 />} <span>{t.msg}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ── Loading / error states for API data ──────────────────── */
export function Loading({ label = 'Loading…', inline = false }) {
  return (
    <div className={inline ? 'loading loading--inline' : 'loading'} role="status">
      <Loader2 className="spin" /> <span>{label}</span>
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="empty" role="alert">
      <AlertTriangle />
      <p style={{ margin: '0 0 12px' }}>{error?.message || 'Could not load this information.'}</p>
      {onRetry && <button className="btn btn--sm" onClick={onRetry}><RotateCcw /> Try again</button>}
    </div>
  );
}

/**
 * Wrap a section that depends on useApi():
 *   <Async state={q}>{(data) => …}</Async>
 * Shows a spinner on first load and an error with "Try again".
 */
export function Async({ state, children, loading }) {
  if (state.error && state.data === undefined) return <ErrorState error={state.error} onRetry={state.reload} />;
  if (state.data === undefined) return loading ?? <Loading />;
  return children(state.data);
}

/* ── Overlays ─────────────────────────────────────────────── */
function useEscape(onClose) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [onClose]);
}

export function Drawer({ title, subtitle, onClose, children, footer }) {
  useEscape(onClose);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={title}>
        <header className="drawer__head">
          <div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div>
          <button className="btn btn--ghost btn--icon" onClick={onClose} aria-label="Close"><X /></button>
        </header>
        <div className="drawer__body">{children}</div>
        {footer && <footer className="drawer__foot">{footer}</footer>}
      </aside>
    </div>
  );
}

export function Modal({ title, subtitle, onClose, children, footer, wide = false }) {
  useEscape(onClose);
  return (
    <div className="overlay overlay--center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? ' modal--wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal__head">
          <div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div>
          <button className="btn btn--ghost btn--icon" onClick={onClose} aria-label="Close"><X /></button>
        </header>
        <div className="modal__body">{children}</div>
        {footer && <footer className="modal__foot">{footer}</footer>}
      </div>
    </div>
  );
}

/* ── Confirm dialog (instead of the browser's window.confirm / prompt) ── */
const ConfirmCtx = createContext(async () => false);
/**
 * const confirm = useConfirm();
 * if (!(await confirm('Delete this photo?'))) return;
 * await confirm({ title: 'Disable sign-in?', message: '…', confirmLabel: 'Disable', danger: true });
 * const reason = await confirm({ title, message, input: { label: 'Reason (optional)' } }); // text, or null if cancelled
 */
export const useConfirm = () => useContext(ConfirmCtx);

export function ConfirmProvider({ children }) {
  const [dialog, setDialog] = useState(null);
  const confirm = useCallback((opts) => new Promise((resolve) => {
    setDialog({ ...(typeof opts === 'string' ? { message: opts } : opts), resolve });
  }), []);
  const done = (value) => {
    dialog?.resolve(value);
    setDialog(null);
  };
  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      {dialog && <ConfirmDialog {...dialog} onDone={done} />}
    </ConfirmCtx.Provider>
  );
}

function ConfirmDialog({ title = 'Please confirm', message, confirmLabel = 'OK', cancelLabel = 'Cancel', danger = false, input, onDone }) {
  const [text, setText] = useState(input?.defaultValue ?? '');
  const cancel = () => onDone(input ? null : false);
  return (
    <Modal title={title} onClose={cancel}
      footer={(
        <>
          {/* Destructive actions start on Cancel, so a stray Enter doesn't delete anything. */}
          <button type="button" className="btn" onClick={cancel} autoFocus={danger && !input}>{cancelLabel}</button>
          <button type="submit" form="confirm-dialog" className={`btn ${danger ? 'btn--danger' : 'btn--primary'}`} autoFocus={!danger && !input}>{confirmLabel}</button>
        </>
      )}>
      <form id="confirm-dialog" onSubmit={(e) => { e.preventDefault(); onDone(input ? text.trim() : true); }}>
        {message && <p style={{ margin: 0 }}>{message}</p>}
        {input && (
          <div className="field" style={{ marginTop: message ? 16 : 0 }}>
            <label htmlFor="confirm-input">{input.label}</label>
            <input id="confirm-input" className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={input.placeholder} maxLength={input.maxLength ?? 300} autoFocus />
          </div>
        )}
      </form>
    </Modal>
  );
}

/* ── Small pieces ─────────────────────────────────────────── */
const STATUS_TONE = {
  Active: 'ok', Adjourned: 'warn', Reserved: 'info', Disposed: 'ink',
  Paid: 'ok', Pending: 'warn', Failed: 'bad', Overdue: 'bad', Undated: 'bad',
  'Dues pending': 'warn', Approved: 'ok', 'Awaiting approval': 'warn',
  Delivered: 'ok', Scheduled: 'info', Draft: 'ink',
};
export const StatusBadge = ({ status }) => (
  <span className={`badge badge--${STATUS_TONE[status] || 'ink'}`}>{status}</span>
);

export const HeroPhoto = ({ src = '/images/courts-complex-front.webp' }) => (
  <div className="page-hero__photo" style={{ backgroundImage: `url(${src})` }} aria-hidden="true" />
);

/** "Legal resources" → "Legal" in white, "resources" in gold. A one-word title stays white. */
function GoldEnd({ text }) {
  const at = text.lastIndexOf(' ') + 1;
  return at ? <>{text.slice(0, at)}<span className="page-hero__accent">{text.slice(at)}</span></> : text;
}

/** The banner of every public page except Home. `plainTitle`: no gold word, for titles typed by the office. */
export function PageHero({ title, plainTitle = false, lede, crumbs = [], aside, photo, eyebrow, className = '', children }) {
  return (
    <section className={`page-hero jaali-bg${className ? ` ${className}` : ''}`}>
      <HeroPhoto src={photo} />
      <div className="wrap">
        <div>
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            {crumbs.map((c) => (
              <span key={c.label} style={{ display: 'contents' }}>
                <ChevronRight />
                {c.to ? <Link to={c.to}>{c.label}</Link> : <span>{c.label}</span>}
              </span>
            ))}
          </nav>
          {eyebrow && <div className="eyebrow eyebrow--light">{eyebrow}</div>}
          <h1>{plainTitle ? title : <GoldEnd text={title} />}</h1>
          {lede && <p className="lede">{lede}</p>}
          {children}
        </div>
        {aside && <div className="page-hero__aside">{aside}</div>}
      </div>
    </section>
  );
}

export function AppHead({ title, sub, actions }) {
  return (
    <div className="app-head">
      <div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
      {actions && <div className="toolbar">{actions}</div>}
    </div>
  );
}

/** Placeholder portrait until the association uploads real photographs. */
export function Portrait({ src, alt = '', className = '' }) {
  if (src) return <img className={`portrait ${className}`} src={src} alt={alt} />;
  return (
    <svg className={`portrait ${className}`} viewBox="0 0 120 140" role="img" aria-label="Photo to be added">
      <rect width="120" height="140" fill="#EBE2D3" />
      <circle cx="60" cy="54" r="24" fill="#D2C6B2" />
      <path d="M14 140c2-30 22-48 46-48s44 18 46 48z" fill="#D2C6B2" />
      <path d="M48 92l12 22 12-22" fill="#EBE2D3" />
    </svg>
  );
}

export function Stat({ icon: Icon, label, value, foot }) {
  return (
    <div className="card stat">
      <div className="stat__label">{Icon && <Icon />} {label}</div>
      <div className="stat__value">{value}</div>
      {foot && <div className="stat__foot">{foot}</div>}
    </div>
  );
}
