import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import {
  BookOpen, CalendarDays, ChevronDown, ChevronRight, Clock, Download, Globe, HelpCircle, Home,
  Image, Landmark, Mail, MapPin, Megaphone, Menu, MessageSquareQuote, Phone, Users, UserRound, X,
  History, ScrollText, Building2, Newspaper, Gavel, Scale, ExternalLink, IndianRupee,
} from 'lucide-react';
import Brand from './Brand';
import { links, site } from '../config/site';

/* One list drives the desktop bar, the mobile menu and the footer.
   Items with `href` open an external site in a new tab. */
export const PUBLIC_NAV = [
  { to: '/', label: 'Home', end: true, icon: Home },
  {
    label: 'About Us', icon: Landmark,
    children: [
      { to: '/about', label: 'About the Association', desc: 'History, aims and the Bar Room', icon: Landmark },
      { to: '/presidents-message', label: "President's Message", desc: 'A word from the President', icon: MessageSquareQuote },
      { to: '/office-bearers', label: 'Office Bearers', desc: 'President, Secretary and other office bearers', icon: UserRound },
      { to: '/executive-committee', label: 'Executive Committee', desc: 'Elected executive members', icon: Users },
      { to: '/past-office-bearers', label: 'Past Office Bearers', desc: 'Former Presidents and Secretaries', icon: History },
      { to: '/rules', label: 'Rules & Bye-laws', desc: 'Constitution of the Association', icon: ScrollText },
      { to: '/facilities', label: 'Facilities', desc: 'Bar Room, library, chambers, canteen', icon: Building2 },
    ],
  },
  { to: '/directory', label: 'e-Directory', icon: Users, desc: 'Find any member advocate' },
  {
    label: 'Notices', icon: Megaphone,
    children: [
      { to: '/notices', label: 'Notices & Circulars', desc: 'Numbered DBA notifications', icon: Megaphone },
      { to: '/events', label: 'News & Events', desc: 'Meetings, lectures and celebrations', icon: Newspaper },
    ],
  },
  { to: '/calendar', label: 'Holiday Calendar', icon: CalendarDays, desc: 'Court holiday calendar' },
  { to: '/forms', label: 'Forms', icon: Download, desc: 'Forms in PDF' },
  {
    label: 'Legal Resources', icon: Globe,
    children: [
      { to: '/resources', label: 'Legal Resources', desc: 'Indian Kanoon, Supreme Court, High Court', icon: Globe },
      { to: '/judges', label: "Hon'ble Judges", desc: 'Courts and court rooms at SAS Nagar', icon: Gavel },
      { to: '/lok-adalat', label: 'National Lok Adalat', desc: '2026 schedule and how to refer cases', icon: Scale },
      { href: links.districtCourt.href, label: 'eCourts — SAS Nagar', desc: 'Case status, cause list, orders', icon: ExternalLink },
      { href: links.courtFee.href, label: 'e-Court Fee', desc: 'Pay court fee online (SHCIL)', icon: IndianRupee },
    ],
  },
  { to: '/gallery', label: 'Gallery', icon: Image, desc: 'Photos of events and the complex' },
  { to: '/contact', label: 'Contact', icon: Phone, desc: 'Address, map and phone' },
];

/* ── Text size (A- A A+) — familiar from government websites ── */
const SIZES = [['A−', '93.75%', 'Smaller text'], ['A', '100%', 'Normal text'], ['A+', '112.5%', 'Larger text'], ['A++', '125%', 'Largest text']];
function TextSize() {
  const [size, setSize] = useState(() => { try { return localStorage.getItem('textSize') || '100%'; } catch { return '100%'; } });
  useEffect(() => {
    document.documentElement.style.fontSize = size;
    try { localStorage.setItem('textSize', size); } catch { /* storage blocked — size still applies for this visit */ }
  }, [size]);
  return (
    <div className="textsize" role="group" aria-label="Text size">
      <span className="utility__hide">Text size</span>
      {SIZES.map(([l, v, t]) => (
        <button key={v} aria-pressed={size === v} title={t} aria-label={t} onClick={() => setSize(v)}>{l}</button>
      ))}
    </div>
  );
}

function Dropdown({ item }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const { pathname } = useLocation();
  const active = item.children.some((c) => c.to && pathname.startsWith(c.to));
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  return (
    <div className="navdrop" ref={ref} onMouseLeave={() => setOpen(false)}>
      <button className={`navbar__link${active ? ' active' : ''}`} aria-expanded={open} onClick={() => setOpen((o) => !o)} onMouseEnter={() => setOpen(true)}>
        {item.label} <ChevronDown />
      </button>
      {open && (
        <div className="navdrop__menu">
          {item.children.map((c) => (c.href ? (
            <a key={c.href} href={c.href} target="_blank" rel="noreferrer" className="navdrop__item">
              <c.icon />
              <span><strong>{c.label} ↗</strong><span>{c.desc}</span></span>
            </a>
          ) : (
            <Link key={c.to} to={c.to} className="navdrop__item">
              <c.icon />
              <span><strong>{c.label}</strong><span>{c.desc}</span></span>
            </Link>
          )))}
        </div>
      )}
    </div>
  );
}

function MobileItem({ item: n }) {
  const body = (
    <>
      <span className="mobile-nav__icon"><n.icon /></span>
      <span><strong>{n.label}{n.href && ' ↗'}</strong>{n.desc && <small>{n.desc}</small>}</span>
      <ChevronRight />
    </>
  );
  return n.href
    ? <a href={n.href} target="_blank" rel="noreferrer">{body}</a>
    : <Link to={n.to}>{body}</Link>;
}

function Header({ open, setOpen }) {

  return (
    <>
      <a href="#main" className="skip-link">Skip to main content</a>
      <header className="masthead">
        <div className="wrap masthead__inner">
          <Brand large />
          <div className="masthead__right">
            <div className="masthead__main">
              <Link to="/register" className="btn btn--lg masthead__register"><UserRound /> New member</Link>
              <Link to="/login" className="btn btn--primary btn--lg masthead__login"><BookOpen /> <span>Advocate e-Diary <em>Login</em></span></Link>
            </div>
            <button className="btn btn--lg menu-btn" onClick={() => setOpen(true)} aria-label="Open menu"><Menu /> Menu</button>
          </div>
        </div>
      </header>

      <nav className="navbar" aria-label="Main">
        <div className="wrap navbar__inner">
          {PUBLIC_NAV.map((n) =>
            n.children ? <Dropdown key={n.label} item={n} /> : (
              <NavLink key={n.to} to={n.to} end={n.end} className="navbar__link">{n.label}</NavLink>
            ),
          )}
        </div>
      </nav>

      {open && (
        <div className="mobile-nav" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="mobile-nav__top">
            <Brand light />
            <button className="btn btn--light" onClick={() => setOpen(false)}><X /> Close</button>
          </div>
          <TextSize />
          <Link to="/login" className="btn btn--primary btn--lg btn--block" style={{ marginBottom: 20 }}><BookOpen /> Advocate e-Diary Login</Link>
          <nav className="mobile-nav__list">
            {PUBLIC_NAV.map((n) => (n.children ? (
              <div key={n.label} className="mobile-nav__group">
                <div className="mobile-nav__heading">{n.label}</div>
                {n.children.map((c) => <MobileItem key={c.to || c.href} item={c} />)}
              </div>
            ) : <MobileItem key={n.to} item={n} />))}
            <Link to="/help">
              <span className="mobile-nav__icon"><HelpCircle /></span>
              <span><strong>Help — how to use this website</strong></span>
              <ChevronRight />
            </Link>
          </nav>
          <div className="mobile-nav__foot">
            <a href={site.phoneHref} className="btn btn--light btn--lg btn--block"><Phone /> Call the Bar office</a>
          </div>
        </div>
      )}
    </>
  );
}

/* Phone-only bottom bar: the five things people do most. */
function BottomBar({ onMenu }) {
  return (
    <nav className="bottombar" aria-label="Quick">
      <NavLink to="/" end><Home /><span>Home</span></NavLink>
      <NavLink to="/login"><BookOpen /><span>e-Diary</span></NavLink>
      <NavLink to="/directory"><Users /><span>Directory</span></NavLink>
      <NavLink to="/notices"><Megaphone /><span>Notices</span></NavLink>
      <button onClick={onMenu}><Menu /><span>Menu</span></button>
    </nav>
  );
}

function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="site-footer jaali-bg">
      {/* Band 2: links */}
      <div className="wrap footer-main">
        <div>
          <h4>About Us</h4>
          <ul>
            <li><Link to="/about">About the Association</Link></li>
            <li><Link to="/presidents-message">President's Message</Link></li>
            <li><Link to="/office-bearers">Office Bearers</Link></li>
            <li><Link to="/executive-committee">Executive Committee</Link></li>
            <li><Link to="/rules">Rules &amp; Bye-laws</Link></li>
            <li><Link to="/gallery">Photo Gallery</Link></li>
          </ul>
        </div>
        <div>
          <h4>For Members</h4>
          <ul>
            <li><Link to="/login">Advocate e-Diary Login</Link></li>
            <li><Link to="/register">New member registration</Link></li>
            <li><Link to="/directory">e-Directory</Link></li>
            <li><Link to="/diary/payments">Pay Subscription</Link></li>
            <li><Link to="/notices">Notices &amp; Circulars</Link></li>
            <li><Link to="/events">News &amp; Events</Link></li>
          </ul>
        </div>
        <div>
          <h4>Courts &amp; Legal</h4>
          <ul>
            <li><Link to="/judges">Hon'ble Judges</Link></li>
            <li><Link to="/calendar">Holiday Calendar</Link></li>
            <li><Link to="/lok-adalat">National Lok Adalat</Link></li>
            <li><Link to="/forms">Forms (PDF)</Link></li>
            <li><Link to="/resources">Legal Resources</Link></li>
            <li><a href={links.courtFee.href} target="_blank" rel="noreferrer">e-Court Fee ↗</a></li>
          </ul>
        </div>
        <div className="footer-office">
          <h4>Bar Office</h4>
          <ul className="footer-contact">
            <li><MapPin /><span>{site.address.line1},<br />{site.address.line2},<br />{site.address.city}</span></li>
            <li><Phone /><a href={site.phoneHref}>{site.phone}</a></li>
            <li><Mail /><a href={`mailto:${site.email}`}>{site.email}</a></li>
          </ul>
          <table className="footer-hours">
            <tbody>
              {site.officeHours.map((h) => <tr key={h.days}><th>{h.days}</th><td>{h.time}</td></tr>)}
            </tbody>
          </table>
          <Link to="/contact" className="btn btn--sm footer-office__btn">Contact form <ChevronRight /></Link>
        </div>
      </div>

      {/* Band 3: legal line */}
      <div className="footer-bottom">
        <div className="wrap">
          <span>© {year} District Bar Association, S.A.S. Nagar (Mohali). All rights reserved.</span>
          <nav aria-label="Footer">
            <Link to="/sitemap">Site map</Link>
            <Link to="/policies">Disclaimer &amp; privacy</Link>
          </nav>
          <span className="footer-credit">Designed by <a href={site.designer.href} target="_blank" rel="noreferrer">{site.designer.name}</a></span>
        </div>
      </div>
    </footer>
  );
}

export default function PublicLayout() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => { document.body.style.overflow = open ? 'hidden' : ''; }, [open]);
  return (
    <>
      <Header open={open} setOpen={setOpen} />
      <main id="main" tabIndex={-1}><Outlet /></main>
      <Footer />
      <BottomBar onMenu={() => setOpen(true)} />
    </>
  );
}
