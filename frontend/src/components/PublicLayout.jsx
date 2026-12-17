import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import {
  BookOpen, CalendarDays, ChevronDown, ChevronRight, Clock, Download, Globe, Home,
  Image, Landmark, Mail, MapPin, Megaphone, Menu, MessageCircle, MessageSquareQuote, Phone, Users, UserRound, X, Briefcase,
  History, ScrollText, Building2, Newspaper, Gavel, Scale, ExternalLink, IndianRupee, ShieldCheck, CreditCard,
} from 'lucide-react';
import Brand from './Brand';
import InstallApp from './InstallApp';
import { links, site } from '../config/site';
import { useAuth } from '../lib/auth';
import { OfficeProvider, useOffice } from '../lib/office';

/* One list drives the desktop bar and the mobile menu.
   Items with `href` open an external site in a new tab. An item with `children` is a drop-down
   on the desktop bar (NavDropdown) and a group with a heading in the mobile menu. */
export const PUBLIC_NAV = [
  { to: '/', label: 'Home', end: true, icon: Home },
  { to: '/about', label: 'About Us', icon: Landmark, desc: 'History, office bearers, rules', match: ['/about', '/presidents-message', '/office-bearers', '/past-office-bearers', '/rules', '/facilities'] },
  { to: '/executive-committee', label: 'Executive Committee', icon: Users, desc: 'Office bearers and executive members' },
  { to: '/judicial-officers', label: 'Judicial Officers', icon: Gavel, desc: 'Judges, court rooms and leave' },
  { to: '/directory', label: 'e-Directory', icon: Users, desc: 'Find any member advocate' },
  { to: '/notices', label: 'Notices & News', icon: Megaphone, desc: 'Notices, resolutions, news and events', match: ['/notices', '/events'] },
  { to: '/calendar', label: 'Holidays', icon: CalendarDays, desc: 'Court holiday calendar' },
  {
    label: 'Services', icon: Briefcase,
    children: [
      { to: '/membership-fees', label: 'Online Membership Forms', icon: IndianRupee, desc: 'Register as a new member' },
      { to: '/online-payment', label: 'Online Subscription Fees', icon: CreditCard, desc: 'Renew an expired membership' },
      { to: '/forms', label: 'Forms', icon: Download, desc: 'Vakalatnama, affidavits and more' },
    ],
  },
  { to: '/gallery', label: 'Gallery', icon: Image, desc: 'Photos of events and the complex' },
  { to: '/contact', label: 'Contact', icon: Phone, desc: 'Address, map and phone' },
];



/** A menu-bar item that opens a list of pages (Services → Forms). It opens when a mouse points at it,
 * and on a click or tap; Escape, a click outside or tabbing away closes it. */
function NavDropdown({ item }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const button = useRef(null);
  const openedByHover = useRef(false); // so the click that follows pointing at it keeps it open
  const { pathname } = useLocation();
  const menuId = `navdrop-${item.label.toLowerCase().replace(/\W+/g, '-')}`;
  const active = item.children.some((c) => c.to && pathname.startsWith(c.to));

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      if (box.current?.contains(document.activeElement)) button.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', esc); };
  }, [open]);

  // Hover only for a mouse: a tap also sends pointerenter, and would open then close it at once.
  const hover = (on) => (e) => {
    if (e.pointerType !== 'mouse') return;
    openedByHover.current = on;
    setOpen(on);
  };
  const toggle = () => {
    if (openedByHover.current) { openedByHover.current = false; setOpen(true); return; }
    setOpen((o) => !o);
  };

  return (
    <div className="navdrop" ref={box} onPointerEnter={hover(true)} onPointerLeave={hover(false)}
      onBlur={(e) => { if (!box.current?.contains(e.relatedTarget)) setOpen(false); }}>
      <button ref={button} type="button" className={`navbar__link${active ? ' active' : ''}`} aria-expanded={open} aria-controls={menuId} onClick={toggle}>
        {item.label} <ChevronDown className="navdrop__chev" />
      </button>
      {open && (
        // A click on a link closes it, also on the page already open (the address does not change).
        <div className="navdrop__menu" id={menuId} onClick={(e) => { if (e.target.closest('a')) setOpen(false); }}>
          {item.children.map((c) => (c.href
            ? <a key={c.href} href={c.href} target="_blank" rel="noreferrer" className="navdrop__item">{c.label} ↗</a>
            : <Link key={c.to} to={c.to} className={`navdrop__item${pathname.startsWith(c.to) ? ' is-current' : ''}`} aria-current={pathname.startsWith(c.to) ? 'page' : undefined}>{c.label}</Link>))}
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
  const { pathname } = useLocation();
  const { user } = useAuth();
  // A tap on any link in the menu closes it — also a link to the page already open, where the
  // address does not change and the close-on-navigation effect alone would leave the menu open
  // (that page then goes back to its top).
  const closeOnLink = (e) => {
    const a = e.target.closest('a');
    if (!a) return;
    setOpen(false);
    if (a.origin === window.location.origin && a.pathname === window.location.pathname) window.scrollTo(0, 0);
  };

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
                  <Link to="/register" className="btn btn--lg masthead__register"><UserRound /> Online New Member</Link>
                  <Link to="/login" className="btn btn--primary btn--lg masthead__login"><BookOpen /> <span>Advocate e-Diary <em>Login</em></span></Link>
                </>
              )}
            </div>
            <button className="btn btn--lg menu-btn" onClick={() => setOpen(true)} aria-label="Open menu" title="Menu"><Menu /> <span className="menu-btn__text">Menu</span></button>
          </div>
        </div>
      </header>

      <nav className="navbar" aria-label="Main">
        <div className="wrap navbar__inner">
          {PUBLIC_NAV.map((n) => (n.children ? <NavDropdown key={n.label} item={n} /> : (
            <NavLink key={n.to} to={n.to} end={n.end}
              className={({ isActive }) => `navbar__link${isActive || n.match?.some((p) => pathname.startsWith(p)) ? ' active' : ''}`}>{n.label}</NavLink>
          )))}
        </div>
      </nav>

      {open && (
        <div className="mobile-nav" role="dialog" aria-modal="true" aria-label="Menu" onClick={closeOnLink}>
          <div className="mobile-nav__top">
            <Brand light large />
            <button className="btn btn--light mobile-nav__close" onClick={() => setOpen(false)} aria-label="Close menu" title="Close menu"><X /></button>
          </div>
          <div className="mobile-nav__actions">
            {user ? (
              <>
                <Link to="/diary" className="btn btn--primary btn--lg btn--block"><BookOpen /> My e-Diary</Link>
                {user.isAdmin && <Link to="/admin" className="btn btn--light btn--lg btn--block"><ShieldCheck /> Admin panel</Link>}
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn--primary btn--lg btn--block"><BookOpen /> Advocate e-Diary Login</Link>
                <Link to="/register" className="btn btn--light btn--lg btn--block"><UserRound /> Online New Member</Link>
              </>
            )}
          </div>
          <nav className="mobile-nav__list">
            {PUBLIC_NAV.map((n) => (n.children ? (
              <div key={n.label} className="mobile-nav__group" role="group" aria-label={n.label}>
                <div className="mobile-nav__heading" aria-hidden="true">{n.label}</div>
                {n.children.map((c) => <MobileItem key={c.to || c.href} item={c} />)}
              </div>
            ) : <MobileItem key={n.to} item={n} />))}
          </nav>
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
  const { addressLines, phone, phoneHref, email, hours, channelUrl } = useOffice();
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
            <li><Link to="/diary/payments">Subscription</Link></li>
            <li><Link to="/notices">Notices &amp; Circulars</Link></li>
            <li><Link to="/notices?tag=Resolution">Resolutions</Link></li>
            <li><Link to="/events">News &amp; Events</Link></li>
          </ul>
        </div>
        <div className="footer-courts">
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
            {channelUrl && <li><MessageCircle /><a href={channelUrl} target="_blank" rel="noreferrer">Follow our WhatsApp Channel ↗</a></li>}
          </ul>
          {hours.length > 0 && (
            <table className="footer-hours">
              <tbody>
                {hours.map((h, i) => <tr key={i}>{h.time ? <><th>{h.days}</th><td>{h.time}</td></> : <td colSpan={2} className="footer-hours__line">{h.days}</td>}</tr>)}
              </tbody>
            </table>
          )}
          <div className="footer-office__actions">
            <Link to="/contact" className="btn btn--sm footer-office__btn">Contact form <ChevronRight /></Link>
            <InstallApp className="btn btn--sm footer-office__btn footer-install" label="Install app" />
          </div>
        </div>
      </div>

      {/* Band 3: legal line */}
      <div className="footer-bottom">
        <div className="wrap">
          <span>© {year} District Bar Association, S.A.S.{'\u00a0'}Nagar{'\u00a0'}(Mohali). All{'\u00a0'}rights{'\u00a0'}reserved.<em className="footer-line">{site.footerLine}</em></span>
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
