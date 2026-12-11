import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, useLocation } from 'react-router';
import {
  ArrowRight, BookOpen, Building2, Car, ChevronDown, Coffee, Handshake, HeartHandshake, Landmark, MonitorSmartphone,
  Phone, Printer, Scale, Search, Users,
} from 'lucide-react';

const FACILITY_ICONS = { Landmark, BookOpen, Building2, Users, Coffee, Printer, MonitorSmartphone, Car, HeartHandshake };
import { useApi } from '../../lib/api';
import { ErrorState, Loading, PageHero } from '../../components/ui';
import PersonCard, { PersonPhoto } from '../../components/PersonCard';
import { useOffice } from '../../lib/office';
import { fmtDate, iso, today } from '../../lib/dates';
import { site } from '../../config/site';

const ABOUT_TABS = [
  ['/about', 'About the Association'],
  ['/presidents-message', "President's Message"],
  ['/office-bearers', 'Office Bearers'],
  ['/executive-committee', 'Executive Committee'],
  ['/past-office-bearers', 'Past Office Bearers'],
  ['/rules', 'Rules & Bye-laws'],
  ['/facilities', 'Facilities'],
];

/** Tabs shared by all "About Us" pages so people can move between them easily. */
export function SubNav() {
  const rowRef = useRef(null);
  const { pathname } = useLocation();
  // Phones: the tabs are a sideways strip — bring the current one into view
  // (scrolls the strip only, never the page).
  useEffect(() => {
    const row = rowRef.current;
    const tab = row?.querySelector('a.active');
    if (!tab || row.scrollWidth <= row.clientWidth) return;
    row.scrollLeft = Math.max(0, tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2);
  }, [pathname]);
  return (
    <nav className="subnav" aria-label="About Us">
      <div className="wrap" ref={rowRef}>
        {ABOUT_TABS.map(([to, label]) => <NavLink key={to} to={to} end>{label}</NavLink>)}
      </div>
    </nav>
  );
}

const crumbs = (label) => [{ label: 'About Us', to: '/about' }, { label }];

/**
 * All "About Us" pages read the page-content blocks edited in Admin → Website Content.
 * Returns the blocks with safe defaults, or null while loading / on error.
 */
function useContent() {
  const q = useApi('/content');
  const c = q.data;
  const blocks = c && {
    about: { more: [], timeline: [], objectives: [], pillars: [], stats: [], ...(c.about || {}) },
    presidentMessage: { body: [], ...(c.presidentMessage || {}) },
    officeBearers: c.officeBearers || [],
    executiveCommittee: c.executiveCommittee || [],
    pastOfficeBearers: c.pastOfficeBearers || [],
    rules: c.rules || [],
    facilities: c.facilities || [],
  };
  return { q, blocks };
}

/** Shown in place of the page body while the content loads or if it fails. */
function ContentState({ q, title, crumbsList, sub = true, hero }) {
  return (
    <>
      <PageHero crumbs={crumbsList} eyebrow="About Us" title={title} {...hero} />
      {sub && <SubNav />}
      <section className="section">
        <div className="wrap">{q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : <Loading />}</div>
      </section>
    </>
  );
}

const Empty = ({ children }) => <div className="card empty"><p>{children}</p></div>;
// The About page's hero (styles: .page-hero--navy and .page-hero--people in pages2.css): the advocates' photo on the right,
// the last word of the title in gold, and three values under the text.
const ABOUT_TITLE = <>About the <span className="page-hero__accent">Association</span></>;
const ABOUT_VALUES = [[Scale, 'Justice for All'], [Users, 'Legal Excellence'], [Handshake, 'Stronger Legal Community']];
const ABOUT_HERO = {
  photo: '/images/about-advocates.webp',
  className: 'page-hero--navy page-hero--people',
  children: (
    <ul className="page-hero__values">
      {ABOUT_VALUES.map(([Icon, label]) => <li key={label}><Icon aria-hidden="true" />{label}</li>)}
    </ul>
  ),
};
// The Executive Committee page's hero: the About page's text and background colours, with the usual faded photo.
const COMMITTEE_TITLE = <>Executive <span className="page-hero__accent">Committee</span></>;
const COMMITTEE_HERO = {
  photo: '/images/courts-complex-front.webp',
  className: 'page-hero--navy',
  eyebrow: 'District Bar Association',
  lede: 'Office bearers and elected executive members who meet every month to run the Association.',
};
const pick = (list, role) => list.find((b) => b.role?.toLowerCase() === role.toLowerCase());

export function About() {
  const { q, blocks } = useContent();
  if (!blocks) return <ContentState q={q} title={ABOUT_TITLE} crumbsList={[{ label: 'About Us' }]} hero={ABOUT_HERO} />;
  const { about, presidentMessage } = blocks;
  return (
    <>
      <PageHero crumbs={[{ label: 'About Us' }]} eyebrow="About Us" title={ABOUT_TITLE} lede={about.summary} {...ABOUT_HERO} />
      <SubNav />
      <section className="section about-intro">
        <div className="wrap about-grid">
          <div className="prose">
            <p className="prose__lead">{about.intro}</p>
            {about.more.map((p, i) => <p key={i}>{p}</p>)}
            {about.timeline.length > 0 && <>
            <h3 style={{ marginTop: 40 }}>Our journey</h3>
            <ol className="timeline timeline--years">
              {about.timeline.map((t, i) => <li key={i}><time>{t.year}</time><p>{t.text}</p></li>)}
            </ol>
            </>}
          </div>
          <div className="grid">
            {about.objectives.length > 0 && <div className="card card__pad">
              <h3>Aims of the Association</h3>
              <ul className="objective-list">
                {about.objectives.map((o, i) => <li key={i}><span>{String(i + 1).padStart(2, '0')}</span>{o}</li>)}
              </ul>
            </div>}
            {presidentMessage.name && <Link to="/presidents-message" className="card president-mini">
              <PersonPhoto name={presidentMessage.name} photo={presidentMessage.photo} />
              <span>
                <span className="bearer__role">President {presidentMessage.term}</span>
                <strong>{presidentMessage.name}</strong>
                <span className="link-arrow">Read the President's message <ArrowRight /></span>
              </span>
            </Link>}
          </div>
        </div>
      </section>
      {about.pillars.length > 0 && <section className="section--tight about-pillars">
        <div className="wrap">
          <div className="eyebrow">What we stand for</div>
          <h2 className="h-sub">{about.headline}</h2>
          <div className="pillars">
            {about.pillars.map((p, i) => <div key={i} className="card card__pad pillar"><h3>{p.title}</h3><p>{p.text}</p></div>)}
          </div>
        </div>
      </section>}
      {about.stats.length > 0 && <section className="section--tight section--paper2">
        <div className="wrap">
          <div className="welcome__stats" style={{ margin: 0 }}>
            {about.stats.map((s, i) => <div key={i}><b>{s.value}</b><span>{s.label}</span></div>)}
          </div>
        </div>
      </section>}
    </>
  );
}

export function PresidentsMessage() {
  const { q, blocks } = useContent();
  if (!blocks) return <ContentState q={q} title="President's Message" crumbsList={crumbs("President's Message")} />;
  const m = blocks.presidentMessage;
  return (
    <>
      <PageHero crumbs={crumbs("President's Message")} eyebrow="About Us" title="President's Message" lede={[m.role, m.term].filter(Boolean).join(' · ')} />
      <SubNav />
      <section className="section letter-section">
        <div className="wrap">
          <article className="letter">
            <div className="letter__head">
              <PersonPhoto name={m.name} photo={m.photo} />
              <div><strong className="serif letter__name">{m.name}</strong><span className="muted">{m.role}</span></div>
            </div>
            {m.body.length === 0 && <p className="muted">The President's message will be published here.</p>}
            {m.body.map((p, i) => <p key={i}>{p}</p>)}
            <div className="letter__sign">
              <p style={{ marginBottom: 6 }}>With regards,</p>
              <strong>{m.name}</strong>
              <span>President, District Bar Association, SAS Nagar</span>
            </div>
          </article>
        </div>
      </section>
    </>
  );
}

export function OfficeBearers() {
  const { q, blocks } = useContent();
  if (!blocks) return <ContentState q={q} title="Office Bearers" crumbsList={crumbs('Office Bearers')} />;
  const [lead, ...rest] = blocks.officeBearers;
  const term = blocks.presidentMessage.term;
  return (
    <>
      <PageHero crumbs={crumbs('Office Bearers')} eyebrow={term ? `About Us · ${term}` : 'About Us'} title="Office Bearers"
        lede="Elected by the members of the Association to manage its affairs for the year." />
      <SubNav />
      <section className="section">
        <div className="wrap">
          {lead ? (
            <div className="bearers-layout">
              <PersonCard {...lead} highlight />
              <div className="bearers bearers--rest">
                {rest.map((b, i) => <PersonCard key={`${b.role}-${i}`} {...b} />)}
              </div>
            </div>
          ) : <Empty>The office bearers for this term will be listed here.</Empty>}
          <div className="form-actions" style={{ marginTop: 32 }}>
            <Link to="/executive-committee" className="btn btn--dark">Executive Committee <ArrowRight /></Link>
            <Link to="/past-office-bearers" className="btn">Past Office Bearers</Link>
          </div>
        </div>
      </section>
    </>
  );
}

export function ExecutiveCommittee() {
  const { q, blocks } = useContent();
  if (!blocks) return <ContentState q={q} title={COMMITTEE_TITLE} crumbsList={[{ label: 'Executive Committee' }]} sub={false} hero={COMMITTEE_HERO} />;
  const [president, ...bearers] = blocks.officeBearers;
  const { executiveCommittee } = blocks;
  const term = blocks.presidentMessage.term;
  return (
    <>
      <PageHero crumbs={[{ label: 'Executive Committee' }]} title={COMMITTEE_TITLE} {...COMMITTEE_HERO} />
      <section className="section exec">
        <div className="wrap">
          <div className="exec__title">
            <span className="exec__eyebrow">Executive Committee{term ? ` (${term})` : ''}</span>
            <h2>District Bar Association, SAS Nagar</h2>
          </div>

          {!president && <Empty>The executive committee for this term will be listed here.</Empty>}
          {president && <article className="exec-card exec-card--lead">
            <div className="exec-card__photo"><PersonPhoto name={president.name} photo={president.photo} /></div>
            <div className="exec-card__body">
              <h3>{president.name}</h3>
              <p className="exec-card__role">{president.role}</p>
            </div>
          </article>}

          <div className="exec-grid">
            {bearers.map((m, i) => (
              <article key={`${m.role}-${i}`} className="exec-card">
                <div className="exec-card__photo"><PersonPhoto name={m.name} photo={m.photo} /></div>
                <div className="exec-card__body">
                  <h3>{m.name}</h3>
                  <p className="exec-card__role">{m.role}</p>
                </div>
              </article>
            ))}
          </div>

          {executiveCommittee.length > 0 && <div className="exec__title exec__title--sub">
            <span className="exec__eyebrow">Elected</span>
            <h2>Executive Members</h2>
          </div>}
          <div className="exec-grid exec-grid--members">
            {executiveCommittee.map((m, i) => (
              <article key={`${m.name}-${i}`} className="exec-card exec-card--small">
                <div className="exec-card__photo"><PersonPhoto name={m.name} photo={m.photo} /></div>
                <div className="exec-card__body">
                  <h3>{m.name}</h3>
                  <p className="exec-card__role">{m.role}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export function PastOfficeBearers() {
  const { q, blocks } = useContent();
  if (!blocks) return <ContentState q={q} title="Past Office Bearers" crumbsList={crumbs('Past Office Bearers')} />;
  const { officeBearers, pastOfficeBearers } = blocks;
  const term = blocks.presidentMessage.term;
  const curPresident = pick(officeBearers, 'President') || officeBearers[0];
  const curSecretary = pick(officeBearers, 'Secretary');
  return (
    <>
      <PageHero crumbs={crumbs('Past Office Bearers')} eyebrow="About Us" title="Past Office Bearers"
        lede="Presidents and Secretaries who have led the Association since the courts moved to Sector 76." />
      <SubNav />
      <section className="section">
        <div className="wrap" style={{ maxWidth: 960 }}>
          <div className="card">
            <div className="table-wrap">
              <table className="table table--stack terms-table">
                <thead><tr><th>Term</th><th>President</th><th>Secretary</th></tr></thead>
                <tbody>
                  {curPresident && (
                    <tr className="row-current">
                      <td data-label="Term" className="term"><span className="mono strong">{term}</span> <span className="badge badge--ok" style={{ marginLeft: 6 }}>Current</span></td>
                      <td data-label="President"><div className="member-cell"><PersonPhoto name={curPresident.name} photo={curPresident.photo} className="mini-portrait" /><span><span className="strong">{curPresident.name}</span><span className="term-role">President</span></span></div></td>
                      <td data-label="Secretary">{curSecretary ? <div className="member-cell"><PersonPhoto name={curSecretary.name} photo={curSecretary.photo} className="mini-portrait" /><span>{curSecretary.name}<span className="term-role">Secretary</span></span></div> : '—'}</td>
                    </tr>
                  )}
                  {pastOfficeBearers.map((p, i) => (
                    <tr key={`${p.term}-${i}`}>
                      <td data-label="Term" className="term"><span className="mono strong">{p.term}</span></td>
                      <td data-label="President"><div className="member-cell"><PersonPhoto name={p.president} photo={p.presidentPhoto} className="mini-portrait" /><span>{p.president}<span className="term-role">President</span></span></div></td>
                      <td data-label="Secretary"><div className="member-cell"><PersonPhoto name={p.secretary} photo={p.secretaryPhoto} className="mini-portrait" /><span>{p.secretary}<span className="term-role">Secretary</span></span></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {!curPresident && pastOfficeBearers.length === 0 && <Empty>No records have been added yet.</Empty>}
        </div>
      </section>
    </>
  );
}

export function Rules() {
  const [q, setQ] = useState('');
  const { q: res, blocks } = useContent();
  const shown = !!blocks;
  // While the rules are shown, printing (the button or Ctrl+P) prints only the full rules sheet:
  // every rule with all its clauses, whatever is open or searched on screen.
  useEffect(() => {
    if (!shown) return undefined;
    document.body.classList.add('print-rules');
    return () => document.body.classList.remove('print-rules');
  }, [shown]);
  if (!blocks) return <ContentState q={res} title="Rules & Bye-laws" crumbsList={crumbs('Rules & Bye-laws')} />;
  const rules = blocks.rules.map((r) => ({ ...r, points: r.points || [] }));
  const list = rules.filter((r) => !q || (r.title + r.points.join(' ')).toLowerCase().includes(q.toLowerCase()));
  const print = () => {
    const title = document.title;
    document.title = `Rules and Bye-laws - ${site.shortName}`; // the file name when saved as PDF
    window.addEventListener('afterprint', () => { document.title = title; }, { once: true });
    window.print();
  };
  return (
    <>
      <PageHero crumbs={crumbs('Rules & Bye-laws')} eyebrow="About Us" title="Rules & Bye-laws"
        lede="The constitution of the Association — membership, subscription, elections and the use of the Bar Room and library." />
      <SubNav />
      <section className="section rules-section">
        <div className="wrap" style={{ maxWidth: 900 }}>
          <div className="toolbar" style={{ marginBottom: 20 }}>
            <div className="input-icon grow"><Search /><input className="input" placeholder="Search the rules" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the rules" /></div>
            <button className="btn rules-print" type="button" onClick={print} disabled={!rules.length} aria-label="Print / save as PDF" title={rules.length ? 'Print / save as PDF' : 'No rules to print yet'}><Printer /> <span className="rules-print__text">Print / save as PDF</span></button>
          </div>
          <div className="help-steps">
            {list.map((r, i) => (
              <details key={`${r.title}-${rules.indexOf(r)}`} className="card help-topic" open={i === 0 || !!q}>
                <summary>
                  <span className="rule-no">{String(rules.indexOf(r) + 1).padStart(2, '0')}</span>
                  <span><strong>{r.title}</strong><span>{r.points.length} {r.points.length === 1 ? 'clause' : 'clauses'}</span></span>
                  <ChevronDown />
                </summary>
                <ol className="rule-points">{r.points.map((p, k) => <li key={k}><span className="mono">{rules.indexOf(r) + 1}.{k + 1}</span>{p}</li>)}</ol>
              </details>
            ))}
          </div>
          {list.length === 0 && <Empty>{q ? 'No rule matches your search.' : 'The Association’s bye-laws will be published here.'}</Empty>}
        </div>
      </section>
      {createPortal(<RulesSheet rules={rules} />, document.body)}
    </>
  );
}

/** The printed rules (hidden on screen): letterhead, then every rule with all its clauses. */
function RulesSheet({ rules }) {
  const { addressLines, phone, email } = useOffice();
  return (
    <div className="rules-sheet" aria-hidden="true">
      <header className="rules-sheet__head">
        <img src="/logo.svg" alt="" />
        <div>
          <strong>{site.association}</strong>
          <span className="rules-sheet__pa pa" lang="pa">ਜ਼ਿਲ੍ਹਾ ਬਾਰ ਐਸੋਸੀਏਸ਼ਨ, ਐਸ.ਏ.ਐਸ. ਨਗਰ</span>
          <span>{addressLines.join(', ') || 'S.A.S. Nagar (Mohali), Punjab'}</span>
          {(phone || email) && <span>{[phone && `Phone ${phone}`, email].filter(Boolean).join(' · ')}</span>}
        </div>
      </header>
      <h1>Rules &amp; Bye-laws</h1>
      <p className="rules-sheet__lede">The constitution of the Association — membership, subscription, elections and the use of the Bar Room and library.</p>
      {rules.length === 0 && <p>The Association’s bye-laws have not been published yet.</p>}
      {rules.map((r, i) => (
        <section key={i} className="rules-sheet__rule">
          <h2><span>{i + 1}.</span> {r.title}</h2>
          {r.points.length > 0 && <ol>{r.points.map((p, k) => <li key={k}><span className="mono">{i + 1}.{k + 1}</span><span>{p}</span></li>)}</ol>}
        </section>
      ))}
      <footer className="rules-sheet__foot">Printed on {fmtDate(iso(today()))} · {site.domain}/rules</footer>
    </div>
  );
}

export function Facilities() {
  const { q, blocks } = useContent();
  const { phone, phoneHref } = useOffice();
  if (!blocks) return <ContentState q={q} title="Facilities for members" crumbsList={crumbs('Facilities')} />;
  const { facilities } = blocks;
  return (
    <>
      <PageHero crumbs={crumbs('Facilities')} eyebrow="About Us" title="Facilities for members"
        lede="What the Association provides for its members in the Judicial Courts Complex, Sector 76." photo="/images/courts-entrance.webp" />
      <SubNav />
      <section className="section facilities-section">
        <div className="wrap">
          <div className="facility-grid">
            {facilities.length === 0 && <Empty>Facilities will be listed here.</Empty>}
            {facilities.map((f, i) => {
              const I = FACILITY_ICONS[f.icon] || Landmark;
              return (
                <div key={i} className="card facility">
                  <span className="task__icon"><I /></span>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </div>
              );
            })}
          </div>
          <div className="help-call" style={{ marginTop: 32 }}>
            <div><h3>Need a chamber or a library card?</h3><p>Apply at the Bar office or call during office hours.</p></div>
            {phone
              ? <a href={phoneHref} className="btn btn--primary btn--lg"><Phone /> {phone}</a>
              : <Link to="/contact" className="btn btn--primary btn--lg"><Phone /> Contact the Bar office</Link>}
          </div>
        </div>
      </section>
    </>
  );
}
