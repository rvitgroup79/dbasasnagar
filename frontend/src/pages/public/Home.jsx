import { Fragment } from 'react';
import { Link } from 'react-router';
import {
  ArrowRight, ArrowUpRight, BookOpen, CalendarDays, Clock, Gavel, Landmark,
  Mail, MapPin, Megaphone, Navigation, Phone, Quote, Users, Search, Scale, ShieldCheck } from 'lucide-react';
import { links, site } from '../../config/site';
import { HOLIDAY_TYPES } from '../../config/constants';
import { useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useOffice } from '../../lib/office';
import { Loading } from '../../components/ui';
import PersonCard, { PersonPhoto } from '../../components/PersonCard';
import HeroSlider from '../../components/HeroSlider';
import { daysFrom, fmtDate, fmtShort } from '../../lib/dates';

const typeOf = (t) => HOLIDAY_TYPES[t] || { label: t || 'Holiday', tone: 'ink' };

/**
 * Loading / error / empty handling for one box on the home page, so a slow or
 * failed request only affects that box and never the whole page.
 */
function BoxBody({ state, empty, isEmpty, children }) {
  if (state.error && state.data === undefined) {
    return (
      <p className="muted" style={{ fontSize: 'var(--fs-sm)', margin: '8px 0' }}>
        Could not load. <button className="link-btn" onClick={state.reload}>Try again</button>
      </p>
    );
  }
  if (state.data === undefined) return <Loading inline />;
  if (isEmpty?.(state.data)) return <p className="muted" style={{ fontSize: 'var(--fs-sm)', margin: '8px 0' }}>{empty}</p>;
  return children(state.data);
}

/* Quick links shown in the contact fold — plain words for what each site is for. */
const QUICK_LINKS = [
  { ...links.highCourt, label: 'P&H High Court', text: 'Cause list & case status', icon: Landmark },
  { ...links.districtCourt, label: 'District Court, Mohali', text: 'eCourts portal for SAS Nagar', icon: Gavel },
  { ...links.ecourts, label: 'eCourts Services', text: 'Case status & orders', icon: Search },
  { ...links.supremeCourt, label: 'Supreme Court', text: 'Judgments & cause lists', icon: Scale },
  { ...links.indianKanoon, label: 'Indian Kanoon', text: 'Search judgments free', icon: BookOpen },
  { ...links.eJagriti, label: 'e-Jagriti (Consumer)', text: 'Consumer cases — case status & filing, like eCourts', icon: ShieldCheck },
];

function Ticker({ ticker }) {
  if (!ticker?.length) return null;
  const items = [...ticker, ...ticker];
  return (
    <div className="ticker" role="region" aria-label="Latest updates">
      <div className="wrap ticker__inner">
        <span className="ticker__label"><Megaphone /> Latest</span>
        <div className="ticker__track"><div className="ticker__move">{items.map((t, i) => <Link key={i} to="/notices">{t}</Link>)}</div></div>
      </div>
    </div>
  );
}

// Homepage photos (frontend/public/images/hero), from the District Court, SAS Nagar website.
const HERO_SLIDES = [
  { src: '/images/hero/courts-complex-slide-1.webp', small: '/images/hero/courts-complex-slide-1-900.webp', alt: 'Judicial Courts Complex, Sector 76, SAS Nagar, with the National Flag in front', position: '58% 50%' },
  { src: '/images/hero/courts-complex-slide-2.webp', small: '/images/hero/courts-complex-slide-2-900.webp', alt: 'Judicial Courts Complex seen across the front lawn', position: '30% 50%' },
  { src: '/images/hero/courts-complex-slide-3.webp', small: '/images/hero/courts-complex-slide-3-900.webp', alt: 'Main entrance of the Judicial Courts Complex', position: '55% 50%' },
  { src: '/images/hero/courts-complex-slide-4.webp', small: '/images/hero/courts-complex-slide-4-900.webp', alt: 'Front of the Judicial Courts Complex, SAS Nagar', position: '60% 50%' },
];

function Hero() {
  return (
    <section className="hero hero--slider">
      <HeroSlider slides={HERO_SLIDES} label="Photos of the Judicial Courts Complex" />
      <div className="wrap hero-slider__content">
        <div className="hero-slider__panel">
          <div className="hero-slider__lead">
            <div className="eyebrow eyebrow--light">{site.tagline}</div>
            <h1 className="hero__title">District Bar Association, S.A.S.&nbsp;Nagar (Mohali)</h1>
            <p className="hero__pa pa" lang="pa">ਜ਼ਿਲ੍ਹਾ ਬਾਰ ਐਸੋਸੀਏਸ਼ਨ, ਐਸ.ਏ.ਐਸ. ਨਗਰ (ਮੋਹਾਲੀ)</p>
          </div>
          <div className="hero-slider__more">
            <p className="hero__slogan">{site.slogan}</p>
            <p className="hero__lede">A professional home for advocates, built around service, solidarity and the rule of law.</p>
            <div className="hero__actions">
              <Link to="/about" className="btn btn--primary btn--lg"><Landmark /> About the Association</Link>
              <Link to="/directory" className="btn btn--light btn--lg"><Users /> e-Directory</Link>
            </div>
          </div>
        </div>
      </div>
      <span className="hero__credit">Judicial Courts Complex, Sector 76 · Photos: District Court, SAS Nagar</span>
    </section>
  );
}

export default function Home() {
  const { user } = useAuth();
  const office = useOffice();
  const content = useApi('/content');
  const noticesQ = useApi('/notices?pageSize=5');
  const eventsQ = useApi('/events');
  const holidaysQ = useApi('/holidays?upcoming=4');
  const galleryQ = useApi('/gallery');

  const c = content.data;
  const about = { pillars: [], stats: [], ...(c?.about || {}) };
  const presidentMessage = c?.presidentMessage || {};
  const officeBearers = c?.officeBearers || [];

  return (
    <>
      <Hero />
      <Ticker ticker={c?.ticker} />

      {/* ── Main content + right sidebar ─────────────── */}
      <section className="section home-main-section">
        <div className="wrap home-main">
          <div className="home-main__body">
            {/* About */}
            <div className="home-block">
              <div className="eyebrow">Who we are</div>
              <h2>{about.headline || 'A professional home for advocates'}</h2>
              <BoxBody state={content}>{() => (<>
                {about.summary && <p className="lede">{about.summary}</p>}
                {about.pillars.length > 0 && <ul className="ticks">{about.pillars.map((p, i) => <li key={i}><strong>{p.title}</strong> — {p.text}</li>)}</ul>}
                {about.stats.length > 0 && <div className="home-stats">
                  {about.stats.map((st, i) => <div key={i}><b>{st.value}</b><span>{st.label}</span></div>)}
                </div>}
              </>)}</BoxBody>
              <Link to="/about" className="btn btn--dark">Read more about us <ArrowRight /></Link>
            </div>

            {/* President */}
            {presidentMessage.name && <div className="home-block home-president">
              <div className="home-president__photo">
                <PersonPhoto name={presidentMessage.name} photo={presidentMessage.photo} />
              </div>
              <div>
                <div className="eyebrow">From the President's desk</div>
                <Quote className="president__quote" />
                {presidentMessage.short && <p className="home-president__lead">{presidentMessage.short}</p>}
                <p className="home-president__name"><strong>{presidentMessage.name}</strong><span>{[presidentMessage.role, presidentMessage.term].filter(Boolean).join(', ')}</span></p>
                <Link to="/presidents-message" className="link-arrow">Read the full message <ArrowRight /></Link>
              </div>
            </div>}

            {/* Office bearers */}
            <div className="home-block">
              <div className="section-head">
                <div>
                  <div className="eyebrow">Office Bearers {presidentMessage.term || ''}</div>
                  <h2>The people who run your Association</h2>
                </div>
                <Link to="/office-bearers" className="link-arrow">All office bearers <ArrowRight /></Link>
              </div>
              <BoxBody state={content} isEmpty={() => officeBearers.length === 0} empty="The office bearers for this term will be listed here.">{() => (
                <div className="bearers home-bearers">
                  {officeBearers.map((b, i) => <PersonCard key={`${b.role}-${i}`} name={b.name} role={b.role} photo={b.photo} />)}
                </div>
              )}</BoxBody>
            </div>
          </div>

          {/* ── Right column: 4 boxes ── */}
          <aside className="home-side" aria-label="Notices and updates">
            <div className="card side-box">
              <div className="side-box__head"><h3><Megaphone /> Notice board</h3><Link to="/notices" className="link-arrow">All <ArrowRight /></Link></div>
              <BoxBody state={noticesQ} isEmpty={(d) => !d.items.length} empty="No notices yet.">{(d) => (
                <ul className="side-list">
                  {d.items.slice(0, 5).map((n) => (
                    <li key={n.id}>
                      <time className="mono">{fmtDate(n.date)}</time>
                      <Link to={`/notices/${n.id}`} className="plain-link">{n.title}</Link>{daysFrom(n.date) > -7 && <em className="new">NEW</em>}
                    </li>
                  ))}
                </ul>
              )}</BoxBody>
            </div>

            <div className="card side-box">
              <div className="side-box__head"><h3><CalendarDays /> Latest news &amp; events</h3><Link to="/events" className="link-arrow">All <ArrowRight /></Link></div>
              <BoxBody state={eventsQ} isEmpty={(d) => !d.length} empty="No news or events yet.">{(events) => (
                <ul className="hol-list side-dated">
                  {/* The four events closest to today (either side), newest first. */}
                  {[...events].sort((a, b) => Math.abs(daysFrom(a.date)) - Math.abs(daysFrom(b.date))).slice(0, 4).sort((a, b) => b.date.localeCompare(a.date)).map((e) => (
                    <li key={e.id}>
                      <span className="hol-date"><b>{fmtShort(e.date).split(' ')[0]}</b><span>{fmtShort(e.date).split(' ')[1]}</span></span>
                      <span><strong><Link to={`/events/${e.id}`} className="plain-link">{e.title}</Link></strong>{e.place && <span className="muted" style={{ fontSize: 'var(--fs-xs)' }}>{e.place}</span>}</span>
                    </li>
                  ))}
                </ul>
              )}</BoxBody>
            </div>

            <div className="card side-box">
              <div className="side-box__head"><h3><Gavel /> Coming court holidays</h3><Link to="/calendar" className="link-arrow">Calendar <ArrowRight /></Link></div>
              <BoxBody state={holidaysQ} isEmpty={(d) => !d.length} empty="No holidays coming up.">{(upcoming) => (
                <ul className="hol-list side-dated">
                  {upcoming.map((h) => (
                    <li key={h.id}>
                      <span className="hol-date"><b>{fmtShort(h.date).split(' ')[0]}</b><span>{fmtShort(h.date).split(' ')[1]}</span></span>
                      <span><strong>{h.name}</strong><span className={`badge badge--${typeOf(h.type).tone} badge--plain`}>{typeOf(h.type).label}</span></span>
                    </li>
                  ))}
                </ul>
              )}</BoxBody>
            </div>

            <div className="side-box side-diary">
              <BookOpen className="side-diary__icon" />
              <h3>Advocate e-Diary</h3>
              <p>Your private case diary — today's cases, next dates and subscription, on your phone.</p>
              {user ? (
                <>
                  <Link to="/diary" className="btn btn--primary btn--block">Open my e-Diary</Link>
                  {user.isAdmin && <Link to="/admin" className="side-diary__reg">Admin panel <ArrowRight /></Link>}
                </>
              ) : (
                <>
                  <Link to="/login" className="btn btn--primary btn--block">Login to e-Diary</Link>
                  <Link to="/register" className="side-diary__reg">New member? Register <ArrowRight /></Link>
                </>
              )}
            </div>
          </aside>
        </div>
      </section>

      {/* ── Gallery ───────────────────────────────────── */}
      <section className="section section--paper2 home-gallery">
        <div className="wrap">
          <div className="section-head">
            <div><div className="eyebrow">Photo Gallery</div><h2>Events &amp; the courts complex</h2></div>
            <Link to="/gallery" className="link-arrow">Open gallery <ArrowRight /></Link>
          </div>
          <BoxBody state={galleryQ} isEmpty={(d) => !d.some((a) => a.cover)} empty="Photos will be added soon.">{(albums) => (
            <div className="gallery-strip">
              {albums.filter((a) => a.cover).slice(0, 5).map((a) => (
                <Link to={`/gallery/${a.id}`} key={a.id} className="gallery-strip__item">
                  <img src={a.cover} alt={a.title} loading="lazy" />
                  <span>{a.title}</span>
                </Link>
              ))}
            </div>
          )}</BoxBody>
        </div>
      </section>

      {/* ── Contact ───────────────────────────────────── */}
      <section className="section">
        <div className="wrap">
          <div className="quick-links">
            <h3>Important links</h3>
            <div className="quick-pills">
              {QUICK_LINKS.map((l) => (
                <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className="quick-pill" title={l.text}>
                  <l.icon /> {l.label}
                </a>
              ))}
            </div>
          </div>
        </div>
        <div className="wrap visit">
          <div className="visit__info">
            <div className="eyebrow">Contact us</div>
            <h2>Bar Office, Judicial Courts Complex</h2>
            <ul className="contact-list">
              {office.addressLines.length > 0 && <li><MapPin /><span>{office.addressLines.map((l, i) => <Fragment key={i}>{i > 0 && <br />}{l}</Fragment>)}</span></li>}
              {office.phone && <li><Phone /><a href={office.phoneHref}>{office.phone}</a></li>}
              {office.email && <li><Mail /><a href={`mailto:${office.email}`}>{office.email}</a></li>}
              {office.hours.length > 0 && <li><Clock /><span>{office.hours.map((h, i) => <span key={i} className="hours"><b>{h.days}</b> {h.time}</span>)}</span></li>}
            </ul>
            <div className="form-actions">
              <a className="btn btn--dark btn--lg" href={site.mapDirections} target="_blank" rel="noreferrer"><Navigation /> Get directions</a>
              <Link to="/contact" className="btn btn--lg"><Gavel /> Write to the office</Link>
            </div>
          </div>
          <div className="visit__map">
            <iframe title="Map — Judicial Courts Complex, Sector 76, Mohali" src={site.mapEmbed} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
          </div>
        </div>
      </section>
    </>
  );
}
