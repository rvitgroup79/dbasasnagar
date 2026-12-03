import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import {
  BookOpen, CalendarDays, ChevronDown, ChevronRight, Clock, Download, Globe, HelpCircle, Home,
  Image, Landmark, Mail, MapPin, Megaphone, Menu, MessageSquareQuote, Phone, Users, UserRound, X,
  History, ScrollText, Building2, Newspaper, Gavel, Scale, ExternalLink, IndianRupee, ShieldCheck,
} from 'lucide-react';
import Brand from './Brand';
import InstallApp from './InstallApp';
import { links, site } from '../config/site';
import { useAuth } from '../lib/auth';
import { OfficeProvider, useOffice } from '../lib/office';

/* One list drives the desktop bar, the mobile menu and the footer.
   Items with `href` open an external site in a new tab. */
export const PUBLIC_NAV = [
  { to: '/', label: 'Home', end: true, icon: Home },
  { to: '/about', label: 'About Us', icon: Landmark, desc: 'History, office bearers, rules', match: ['/about', '/presidents-message', '/office-bearers', '/past-office-bearers', '/rules', '/facilities'] },
  { to: '/executive-committee', label: 'Executive Committee', icon: Users, desc: 'Office bearers and executive members' },
  { to: '/judicial-officers', label: 'Judicial Officers', icon: Gavel, desc: 'Judges, court rooms and leave' },
  { to: '/directory', label: 'e-Directory', icon: Users, desc: 'Find any member advocate' },
  { to: '/notices', label: 'Notices & News', icon: Megaphone, desc: 'Notices, resolutions, news and events', match: ['/notices', '/events'] },
  { to: '/calendar', label: 'Holidays', icon: CalendarDays, desc: 'Court holiday calendar' },
  { to: '/forms', label: 'Forms', icon: Download, desc: 'Forms in PDF' },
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
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { phoneHref } = useOffice();

  return (
    <>
      <a href="#main" className="skip-link">Skip to main content</a>
      <header className="masthead">
        <div className="wrap masthead__inner">
          <Brand large />
          <div className="masthead__right">
            <div className="masthead__main">
              {user ? (
                <>
                  {user.isAdmin && <Link to="/admin" className="btn btn--lg masthead__register"><ShieldCheck /> Admin panel</Link>}
                  <Link to="/diary" className="btn btn--primary btn--lg masthead__login"><BookOpen /> <span>My e-Diary <em>Open</em></span></Link>
                </>
              ) : (
                <>
                  <Link to="/register" className="btn btn--lg masthead__register"><UserRound /> New member</Link>
                  <Link to="/login" className="btn btn--primary btn--lg masthead__login"><BookOpen /> <span>Advocate e-Diary <em>Login</em></span></Link>
                </>
              )}
            </div>
            <button className="btn btn--lg menu-btn" onClick={() => setOpen(true)} aria-label="Open menu"><Menu /> Menu</button>
          </div>
        </div>
      </header>

      <nav className="navbar" aria-label="Main">
        <div className="wrap navbar__inner">
          {PUBLIC_NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end}
              className={({ isActive }) => `navbar__link${isActive || n.match?.some((p) => pathname.startsWith(p)) ? ' active' : ''}`}>{n.label}</NavLink>
          ))}
        </div>
      </nav>

      {open && (
        <div className="mobile-nav" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="mobile-nav__top">
            <Brand light />
            <button className="btn btn--light" onClick={() => setOpen(false)}><X /> Close</button>
          </div>
          <TextSize />
          <InstallApp className="btn btn--light btn--lg btn--block" label="Install app on this phone" />
          {user ? (
            <>
              <Link to="/diary" className="btn btn--primary btn--lg btn--block" style={{ marginBottom: user.isAdmin ? 8 : 20 }}><BookOpen /> My e-Diary</Link>
              {user.isAdmin && <Link to="/admin" className="btn btn--light btn--lg btn--block" style={{ marginBottom: 20 }}><ShieldCheck /> Admin panel</Link>}
            </>
          ) : (
            <Link to="/login" className="btn btn--primary btn--lg btn--block" style={{ marginBottom: 20 }}><BookOpen /> Advocate e-Diary Login</Link>
          )}
          <nav className="mobile-nav__list">
            {PUBLIC_NAV.map((n) => <MobileItem key={n.to} item={n} />)}
            <Link to="/help">
              <span className="mobile-nav__icon"><HelpCircle /></span>
              <span><strong>Help — how to use this website</strong></span>
              <ChevronRight />
            </Link>
          </nav>
          {phoneHref && (
            <div className="mobile-nav__foot">
              <a href={phoneHref} className="btn btn--light btn--lg btn--block"><Phone /> Call the Bar office</a>
            </div>
          )}
        </div>
      )}
    </>
  );
}

/* Phone-only bottom bar: the five things people do most. */
function BottomBar({ onMenu }) {
  const { user } = useAuth();
  return (
    <nav className="bottombar" aria-label="Quick">
      <NavLink to="/" end><Home /><span>Home</span></NavLink>
      <NavLink to={user ? '/diary' : '/login'}><BookOpen /><span>e-Diary</span></NavLink>
      <NavLink to="/directory"><Users /><span>Directory</span></NavLink>
      <NavLink to="/notices"><Megaphone /><span>Notices</span></NavLink>
      <button onClick={onMenu}><Menu /><span>Menu</span></button>
    </nav>
  );
}

function Footer() {
  const year = new Date().getFullYear();
  const { user } = useAuth();
  const { addressLines, phone, phoneHref, email, hours } = useOffice();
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
            {user
              ? <li><Link to="/diary">My e-Diary</Link></li>
              : <>
                <li><Link to="/login">Advocate e-Diary Login</Link></li>
                <li><Link to="/register">New member registration</Link></li>
              </>}
            <li><Link to="/directory">e-Directory</Link></li>
            <li><Link to="/diary/payments">Pay Subscription</Link></li>
            <li><Link to="/notices">Notices &amp; Circulars</Link></li>
            <li><Link to="/notices?tag=Resolution">Resolutions</Link></li>
            <li><Link to="/events">News &amp; Events</Link></li>
          </ul>
        </div>
        <div>
          <h4>Courts &amp; Legal</h4>
          <ul>
            <li><Link to="/judicial-officers">Judicial Officers</Link></li>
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
            {addressLines.length > 0 && <li><MapPin /><span>{addressLines.map((l, i) => <Fragment key={i}>{i > 0 && <br />}{l}</Fragment>)}</span></li>}
            {phone && <li><Phone /><a href={phoneHref}>{phone}</a></li>}
            {email && <li><Mail /><a href={`mailto:${email}`}>{email}</a></li>}
          </ul>
          {hours.length > 0 && (
            <table className="footer-hours">
              <tbody>
                {hours.map((h, i) => <tr key={i}>{h.time ? <><th>{h.days}</th><td>{h.time}</td></> : <td colSpan={2} className="footer-hours__line">{h.days}</td>}</tr>)}
              </tbody>
            </table>
          )}
          <Link to="/contact" className="btn btn--sm footer-office__btn">Contact form <ChevronRight /></Link>
          <InstallApp className="btn btn--sm footer-office__btn footer-install" label="Install app" />
        </div>
      </div>

      {/* Band 3: legal line */}
      <div className="footer-bottom">
        <div className="wrap">
          <span>© {year} District Bar Association, S.A.S. Nagar (Mohali). All rights reserved.<em className="footer-line">{site.footerLine}</em></span>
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
    <OfficeProvider>
      <Header open={open} setOpen={setOpen} />
      <main id="main" tabIndex={-1}><Outlet /></main>
      <Footer />
      <BottomBar onMenu={() => setOpen(true)} />
    </OfficeProvider>
  );
}
