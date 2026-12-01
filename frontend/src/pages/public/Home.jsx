import { Link } from 'react-router';
import {
  ArrowRight, ArrowUpRight, BookOpen, CalendarDays, Clock, Gavel, Landmark,
  Mail, MapPin, Megaphone, Navigation, Phone, Quote, Users, Search, Scale, ShieldCheck } from 'lucide-react';
import { links, site } from '../../config/site';
import { holidays, HOLIDAY_TYPES } from '../../data/holidays';
import { notices } from '../../data/misc';
import { about, albums, events, gallery, officeBearers, presidentMessage, ticker } from '../../data/association';
import PersonCard, { PersonPhoto } from '../../components/PersonCard';
import { daysFrom, fmtDate, fmtShort } from '../../lib/dates';

/* Quick links shown in the contact fold — plain words for what each site is for. */
const QUICK_LINKS = [
  { ...links.highCourt, label: 'P&H High Court', text: 'Cause list & case status', icon: Landmark },
  { ...links.districtCourt, label: 'District Court, Mohali', text: 'eCourts portal for SAS Nagar', icon: Gavel },
  { ...links.ecourts, label: 'eCourts Services', text: 'Case status & orders', icon: Search },
  { ...links.supremeCourt, label: 'Supreme Court', text: 'Judgments & cause lists', icon: Scale },
  { ...links.indianKanoon, label: 'Indian Kanoon', text: 'Search judgments free', icon: BookOpen },
  { ...links.eJagriti, label: 'e-Jagriti (Consumer)', text: 'Consumer cases — case status & filing, like eCourts', icon: ShieldCheck },
];

function Ticker() {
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

function Hero() {
  return (
    <section className="hero">
      <picture>
        <source media="(max-width: 900px)" srcSet="/images/courts-complex-hero-1100.webp" />
        <img className="hero__img" src="/images/courts-complex-hero.webp" alt="Judicial Courts Complex, Sector 76, SAS Nagar" fetchPriority="high" />
      </picture>
      <div className="hero__shade" />
      <div className="wrap hero__grid">
        <div className="hero__inner">
          <div className="eyebrow eyebrow--light">{site.tagline}</div>
          <h1 className="hero__title">District Bar Association, S.A.S.&nbsp;Nagar (Mohali)</h1>
          <p className="hero__pa pa" lang="pa">ਜ਼ਿਲ੍ਹਾ ਬਾਰ ਐਸੋਸੀਏਸ਼ਨ, ਐਸ.ਏ.ਐਸ. ਨਗਰ (ਮੋਹਾਲੀ)</p>
          <p className="hero__slogan">{site.slogan}</p>
          <p className="hero__lede">A professional home for advocates, built around service, solidarity and the rule of law.</p>
          <div className="hero__actions">
            <Link to="/about" className="btn btn--primary btn--lg"><Landmark /> About the Association</Link>
            <Link to="/directory" className="btn btn--light btn--lg"><Users /> e-Directory</Link>
          </div>
        </div>
      </div>
      <span className="hero__credit">Judicial Courts Complex, Sector 76 · Photo: Biswarup Ganguly, CC BY 3.0</span>
    </section>
  );
}

export default function Home() {
  const upcoming = holidays.filter((h) => daysFrom(h.date) >= 0).slice(0, 4);

  return (
    <>
      <Hero />
      <Ticker />

      {/* ── Main content + right sidebar ─────────────── */}
      <section className="section home-main-section">
        <div className="wrap home-main">
          <div className="home-main__body">
            {/* About */}
            <div className="home-block">
              <div className="eyebrow">Who we are</div>
              <h2>{about.headline}</h2>
              <p className="lede">{about.summary}</p>
              <ul className="ticks">{about.pillars.map((p) => <li key={p.title}><strong>{p.title}</strong> — {p.text}</li>)}</ul>
              <div className="home-stats">
                {about.stats.map((st) => <div key={st.label}><b>{st.value}</b><span>{st.label}</span></div>)}
              </div>
              <Link to="/about" className="btn btn--dark">Read more about us <ArrowRight /></Link>
            </div>

            {/* President */}
            <div className="home-block home-president">
              <div className="home-president__photo">
                <PersonPhoto name={presidentMessage.name} photo={presidentMessage.photo} />
              </div>
              <div>
                <div className="eyebrow">From the President's desk</div>
                <Quote className="president__quote" />
                <p className="home-president__lead">{presidentMessage.short}</p>
                <p className="home-president__name"><strong>{presidentMessage.name}</strong><span>{presidentMessage.role}, {presidentMessage.term}</span></p>
                <Link to="/presidents-message" className="link-arrow">Read the full message <ArrowRight /></Link>
              </div>
            </div>

            {/* Office bearers */}
            <div className="home-block">
              <div className="section-head">
                <div>
                  <div className="eyebrow">Office Bearers {presidentMessage.term}</div>
                  <h2>The people who run your Association</h2>
                </div>
                <Link to="/office-bearers" className="link-arrow">All office bearers <ArrowRight /></Link>
              </div>
              <div className="bearers home-bearers">
                {officeBearers.map((b) => <PersonCard key={b.role} name={b.name} role={b.role} photo={b.photo} />)}
              </div>
            </div>
          </div>

          {/* ── Right column: 4 boxes ── */}
          <aside className="home-side" aria-label="Notices and updates">
            <div className="card side-box">
              <div className="side-box__head"><h3><Megaphone /> Notice board</h3><Link to="/notices" className="link-arrow">All <ArrowRight /></Link></div>
              <ul className="side-list">
                {notices.slice(0, 5).map((n, k) => (
                  <li key={n.id}>
                    <time className="mono">{fmtDate(n.date)}</time>
                    <Link to={`/notices/${n.id}`} className="plain-link">{n.title}</Link>{k < 2 && <em className="new">NEW</em>}
                  </li>
                ))}
              </ul>
            </div>

            <div className="card side-box">
              <div className="side-box__head"><h3><CalendarDays /> Latest news &amp; events</h3><Link to="/events" className="link-arrow">All <ArrowRight /></Link></div>
              <ul className="hol-list side-dated">
                {[...events].sort((a, b) => Math.abs(daysFrom(a.date)) - Math.abs(daysFrom(b.date))).slice(0, 4).sort((a, b) => b.date.localeCompare(a.date)).map((e) => (
                  <li key={e.id}>
                    <span className="hol-date"><b>{fmtShort(e.date).split(' ')[0]}</b><span>{fmtShort(e.date).split(' ')[1]}</span></span>
                    <span><strong><Link to={`/events/${e.id}`} className="plain-link">{e.title}</Link></strong><span className="muted" style={{ fontSize: 'var(--fs-xs)' }}>{e.place}</span></span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="card side-box">
              <div className="side-box__head"><h3><Gavel /> Coming court holidays</h3><Link to="/calendar" className="link-arrow">Calendar <ArrowRight /></Link></div>
              <ul className="hol-list side-dated">
                {upcoming.map((h) => (
                  <li key={h.date + h.name}>
                    <span className="hol-date"><b>{fmtShort(h.date).split(' ')[0]}</b><span>{fmtShort(h.date).split(' ')[1]}</span></span>
                    <span><strong>{h.name}</strong><span className={`badge badge--${HOLIDAY_TYPES[h.type].tone} badge--plain`}>{HOLIDAY_TYPES[h.type].label}</span></span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="side-box side-diary">
              <BookOpen className="side-diary__icon" />
              <h3>Advocate e-Diary</h3>
              <p>Your private case diary — today's cases, next dates and subscription, on your phone.</p>
              <Link to="/login" className="btn btn--primary btn--block">Login to e-Diary</Link>
              <Link to="/register" className="side-diary__reg">New member? Register <ArrowRight /></Link>
            </div>
          </aside>
        </div>
      </section>

      {/* ── Gallery ───────────────────────────────────── */}
      <section className="section section--paper2">
        <div className="wrap">
          <div className="section-head">
            <div><div className="eyebrow">Photo Gallery</div><h2>Events &amp; the courts complex</h2></div>
            <Link to="/gallery" className="link-arrow">Open gallery <ArrowRight /></Link>
          </div>
          <div className="gallery-strip">
            {[gallery[0], ...albums.slice(1, 5).map((a) => ({ src: a.cover, title: a.title, albumId: a.id }))].map((g) => (
              <Link to={g.albumId ? `/gallery/${g.albumId}` : '/gallery'} key={g.src + g.title} className="gallery-strip__item">
                <img src={g.src} alt={g.title} loading="lazy" />
                <span>{g.title}</span>
              </Link>
            ))}
          </div>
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
              <li><MapPin /><span>{site.address.line1}<br />{site.address.line2}<br />{site.address.city}</span></li>
              <li><Phone /><a href={site.phoneHref}>{site.phone}</a></li>
              <li><Mail /><a href={`mailto:${site.email}`}>{site.email}</a></li>
              <li><Clock /><span>{site.officeHours.map((h) => <span key={h.days} className="hours"><b>{h.days}</b> {h.time}</span>)}</span></li>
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
