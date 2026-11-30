import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { CheckCircle2, ChevronRight, X } from 'lucide-react';

/* ── Toasts ───────────────────────────────────────────────── */
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((msg) => {
    const id = Math.random().toString(36).slice(2);
    setItems((x) => [...x, { id, msg }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 3600);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div className="toast" key={t.id}><CheckCircle2 /> <span>{t.msg}</span></div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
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

export function Modal({ title, subtitle, onClose, children, footer }) {
  useEscape(onClose);
  return (
    <div className="overlay overlay--center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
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

/* ── Small pieces ─────────────────────────────────────────── */
const STATUS_TONE = {
  Active: 'ok', Adjourned: 'warn', Reserved: 'info', Disposed: 'ink',
  Paid: 'ok', Pending: 'warn', Failed: 'bad', Overdue: 'bad',
  'Dues pending': 'warn', Approved: 'ok', 'Awaiting approval': 'warn',
  Delivered: 'ok', Scheduled: 'info', Draft: 'ink',
};
export const StatusBadge = ({ status }) => (
  <span className={`badge badge--${STATUS_TONE[status] || 'ink'}`}>{status}</span>
);

export function PageHero({ title, lede, crumbs = [], aside, photo, eyebrow }) {
  return (
    <section className={`page-hero jaali-bg${photo ? ' page-hero--photo' : ''}`}>
      {photo && <div className="page-hero__photo" style={{ backgroundImage: `url(${photo})` }} aria-hidden="true" />}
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
          <h1>{title}</h1>
          {lede && <p className="lede">{lede}</p>}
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
