import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  ArrowRight, ArrowUpRight, BadgePercent, BookOpen, ChevronLeft, ChevronRight, CalendarDays, Clock, Crown, Gavel, HandHeart, Landmark,
  Mail, MapPin, Megaphone, Navigation, Phone, Quote, Users, Search, Scale, ShieldCheck } from 'lucide-react';
import { links, site } from '../../config/site';
import { HOLIDAY_TYPES } from '../../config/constants';
import { useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useOffice } from '../../lib/office';
import { Loading, Modal } from '../../components/ui';
import PersonCard, { PersonPhoto } from '../../components/PersonCard';
import HeroSlider from '../../components/HeroSlider';
import { daysFrom, fmtDate, fmtShort } from '../../lib/dates';

/**
 * Ads & promotions (Admin → Ads & Promotions): the ones running today, above the Notice board.
 * Several take turns every few seconds; nothing is shown when none is running.
 */
/** A message longer than 2 lines in the box: cut, with "Read more" for the whole text. */
const promoIsLong = (m) => Boolean(m) && (m.length > 80 || m.split('\n').length > 2);

function PromoBox({ ads }) {
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const [open, setOpen] = useState(null); // the ad whose whole message is shown
  useEffect(() => {
    if (ads.length < 2 || paused || open) return undefined;
    const t = setTimeout(() => setAt((i) => (i + 1) % ads.length), 6000); // 6 s on every ad, also one just picked
    return () => clearTimeout(t);
  }, [ads.length, paused, open, at]);
  if (!ads.length) return null;
  const cur = at % ads.length;
  const go = (step) => setAt((i) => (i + step + ads.length) % ads.length);
  return (
    <>
      <div className="card side-box promo" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} aria-roledescription="carousel" aria-label="Ads and promotions">
        <div className="side-box__head">
          <h3><BadgePercent /> Ads &amp; Promotions</h3>
          {ads.length > 1 && (
            <div className="promo__nav">
              <button type="button" onClick={() => go(-1)} aria-label="Previous promotion"><ChevronLeft /></button>
              <span>{cur + 1}/{ads.length}</span>
              <button type="button" onClick={() => go(1)} aria-label="Next promotion"><ChevronRight /></button>
            </div>
          )}
        </div>
        <div className="promo__stack">
          {ads.map((ad, i) => (
            <div key={ad.id} className={`promo__slide${i === cur ? ' is-current' : ''}`} aria-hidden={i !== cur}>
              {ad.image ? <img className="promo__img" src={ad.image} alt={ad.title} loading="lazy" /> : (
                // No image: the Association's own banner, so every ad has the same layout and height.
                <div className="promo__img promo__default" aria-hidden="true">
                  <img src="/logo.svg" alt="" width="56" height="56" />
                  <span><b>District Bar Association</b><small>SAS Nagar, Mohali</small></span>
                </div>
              )}
              <h4>{ad.title}</h4>
              {ad.message && <p className="promo__msg">{ad.message}</p>}
              {promoIsLong(ad.message) && <button type="button" className="promo__more" tabIndex={i === cur ? 0 : -1} onClick={() => setOpen(ad)}>Read more <ArrowRight /></button>}
            </div>
          ))}
        </div>
        {ads.length > 1 && (
          <div className="promo__dots" role="tablist" aria-label="Choose a promotion">
            {ads.map((x, i) => <button key={x.id} type="button" role="tab" aria-selected={i === cur} aria-label={x.title} onClick={() => setAt(i)} />)}
          </div>
        )}
      </div>
      {open && (
        <Modal title={open.title} onClose={() => setOpen(null)} footer={<button className="btn btn--primary" onClick={() => setOpen(null)}>Close</button>}>
          {open.image && <img className="promo__img" src={open.image} alt={open.title} />}
          <p className="promo__full">{open.message}</p>
        </Modal>
      )}
    </>
  );
}

// Advocate e-Diary box in the home sidebar. Hidden for now: set to true to show it again.
const SHOW_EDIARY_BOX = false;

// Presidents box: how many to list (the rest are on Past Office Bearers). On a wide screen the number is
// fitted so the sidebar ends about where the main column does (it changes with the ads running today);
// one under the other (phone), PRESIDENTS_SHOWN.
const PRESIDENTS_SHOWN = 4;
const PRESIDENTS_MIN = 1;
const PRESIDENTS_MAX = 15;

/** → the number of presidents to list, refitted when either column changes size. */
function useFittedPresidents(bodyRef, sideRef, available) {
  const [n, setN] = useState(PRESIDENTS_SHOWN);
  useLayoutEffect(() => {
    const body = bodyRef.current;
    const side = sideRef.current;
    if (!body || !side) return undefined;
    const fit = () => {
      const row = side.querySelector('.side-presidents li');
      const sideBySide = Math.abs(body.getBoundingClientRect().top - side.getBoundingClientRect().top) < 4;
      if (!row || !sideBySide) { setN(PRESIDENTS_SHOWN); return; }
      const step = row.getBoundingClientRect().height + 1; // a row and its divider
      // The ads box fits the ad on show; count it at its tallest ad, so the list doesn't change as the ads take turns.
      const slides = [...side.querySelectorAll('.promo__slide')].map((el) => el.getBoundingClientRect().height);
      const current = side.querySelector('.promo__slide.is-current')?.getBoundingClientRect().height ?? 0;
      const sideHeight = side.getBoundingClientRect().height + (slides.length ? Math.max(...slides) - current : 0);
      const spare = body.getBoundingClientRect().height - sideHeight; // > 0: the sidebar is shorter
      setN((cur) => {
        const shown = Math.min(cur, available);
        const next = Math.max(PRESIDENTS_MIN, Math.min(PRESIDENTS_MAX, available, shown + Math.floor(spare / step)));
        return next === shown ? cur : next;
      });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(body);
    ro.observe(side);
    return () => ro.disconnect();
  }, [bodyRef, sideRef, available]);
  return n;
}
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

// Homepage photo: the courts complex (frontend/public/images/hero, from the District Court, SAS Nagar
// website). With one photo the slider shows no arrows or dots.
const HERO_SLIDES = [
  { src: '/images/hero/courts-complex-slide-3.webp', small: '/images/hero/courts-complex-slide-3-900.webp', alt: 'Main entrance of the Judicial Courts Complex', position: '55% 50%' },
];

function Hero() {
  return (
    <section className="hero hero--slider">
      {/* The text and buttons sit at the bottom left, over the photos (on phones the text is at the top); the slider is behind them (see pages2.css). */}
      <div className="wrap hero__grid">
        <div className="hero__inner">
          <div className="eyebrow eyebrow--light hero__eyebrow">
            {site.tagline.split(' · ').map((word, i) => (
              <Fragment key={word}>{i > 0 && <> <span className="hero__dot" aria-hidden="true">•</span> </>}{word}</Fragment>
            ))}
          </div>
          {/* Not shown over the photos (the header already has the name); kept for search engines and screen readers. */}
          <h1 className="sr-only">District Bar Association, S.A.S.&nbsp;Nagar (Mohali)</h1>
          <p className="hero__slogan">{site.slogan}</p>
          <div className="hero__actions">
            <Link to="/about" className="btn btn--primary btn--lg hero__btn"><Users /> About the Association <ArrowRight /></Link>
            <Link to="/directory" className="btn btn--lg hero__btn hero__btn--line"><Gavel /> e-Directory</Link>
          </div>
        </div>
      </div>
      <HeroSlider slides={HERO_SLIDES} label="Photo of the Judicial Courts Complex" />
    </section>
  );
}

export default function Home() {
  const { user } = useAuth();
  const office = useOffice();
  const content = useApi('/content');
  const noticesQ = useApi('/notices?pageSize=4');
  const eventsQ = useApi('/events');
  const holidaysQ = useApi('/holidays?upcoming=3');
  const promosQ = useApi('/promotions');
  const ads = promosQ.data ?? [];
  const galleryQ = useApi('/gallery');

  const c = content.data;
  const about = { pillars: [], stats: [], ...(c?.about || {}) };
  const presidentMessage = c?.presidentMessage || {};
  const officeBearers = c?.officeBearers || [];
  // Presidents box: the current President (Office Bearers) first, then the past ones (Past Office Bearers).
  const curPresident = officeBearers.find((b) => b.role?.toLowerCase() === 'president');
  const bodyRef = useRef(null);
  const sideRef = useRef(null);
  const allPresidents = [
    ...(curPresident ? [{ name: curPresident.name, photo: curPresident.photo, term: presidentMessage.term, current: true }] : []),
    ...(c?.pastOfficeBearers || []).filter((p) => p.president).map((p) => ({ name: p.president, photo: p.presidentPhoto, term: p.term })),
  ];
  const presidents = allPresidents.slice(0, useFittedPresidents(bodyRef, sideRef, allPresidents.length));

  return (
    <>
      <Hero />
      <Ticker ticker={c?.ticker} />

      {/* ── Main content + right sidebar ─────────────── */}
      <section className="section home-main-section">
        <div className="wrap home-main">
          <div className="home-main__body" ref={bodyRef}>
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
          <aside className="home-side" ref={sideRef} aria-label="Notices and updates">
            <PromoBox ads={ads} />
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

            {SHOW_EDIARY_BOX && <div className="side-box side-diary">
              <div className="side-diary__title"><BookOpen className="side-diary__icon" /><h3>Advocate e-Diary</h3></div>
              <p>Your private case diary — today's cases, next dates and subscription, on your phone.</p>
              {user ? (
                <>
                  <Link to="/diary" className="btn btn--primary btn--block">Open my e-Diary</Link>
                </>
              ) : (
                <>
                  <Link to="/login" className="btn btn--primary btn--block">Login to e-Diary</Link>
                  <Link to="/register" className="side-diary__reg">New member? Register <ArrowRight /></Link>
                </>
              )}
            </div>}

            <Link to="/donation-tickets" className="side-box side-donate">
              <div className="side-diary__title"><HandHeart className="side-diary__icon" /><h3>Donation &amp; Tickets</h3><span className="side-donate__open">Open <ArrowRight /></span></div>
              <p>Support the Bar Association and buy tickets online.</p>
            </Link>

            {presidents.length > 0 && <div className="card side-box">
              <div className="side-box__head"><h3><Crown /> Presidents</h3><Link to="/past-office-bearers" className="link-arrow">All <ArrowRight /></Link></div>
              <ul className="side-list side-presidents">
                {presidents.map((p, i) => (
                  <li key={`${p.term}-${i}`}>
                    <PersonPhoto name={p.name} photo={p.photo} className="mini-portrait" />
                    <span>
                      <span className="side-presidents__name">{p.name}</span>
                      <time>{p.term}{p.current && <span className="badge badge--ok">Current</span>}</time>
                    </span>
                  </li>
                ))}
              </ul>
            </div>}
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
