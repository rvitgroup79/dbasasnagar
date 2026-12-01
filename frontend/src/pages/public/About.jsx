import { useState } from 'react';
import { Link, NavLink } from 'react-router';
import {
  ArrowRight, BookOpen, Building2, Car, ChevronDown, Coffee, Download, HeartHandshake, Landmark, MonitorSmartphone,
  Phone, Printer, Search, Users,
} from 'lucide-react';

const FACILITY_ICONS = { Landmark, BookOpen, Building2, Users, Coffee, Printer, MonitorSmartphone, Car, HeartHandshake };
import {
  about, executiveCommittee, facilities, officeBearers, pastOfficeBearers, presidentMessage, rules,
} from '../../data/association';
import { PageHero } from '../../components/ui';
import PersonCard, { PersonPhoto } from '../../components/PersonCard';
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
  return (
    <nav className="subnav" aria-label="About Us">
      <div className="wrap">
        {ABOUT_TABS.map(([to, label]) => <NavLink key={to} to={to} end>{label}</NavLink>)}
      </div>
    </nav>
  );
}

const crumbs = (label) => [{ label: 'About Us', to: '/about' }, { label }];
const SampleNote = ({ children }) => <p className="sample-note">{children}</p>;

export function About() {
  return (
    <>
      <PageHero crumbs={[{ label: 'About Us' }]} eyebrow="About Us" title="About the Association"
        lede={about.summary} photo="/images/courts-complex-front.webp" />
      <SubNav />
      <section className="section">
        <div className="wrap about-grid">
          <div className="prose">
            <p className="prose__lead">{about.intro}</p>
            {about.more.map((p) => <p key={p.slice(0, 20)}>{p}</p>)}
            <h3 style={{ marginTop: 40 }}>Our journey</h3>
            <ol className="timeline timeline--years">
              {about.timeline.map((t) => <li key={t.year}><time>{t.year}</time><p>{t.text}</p></li>)}
            </ol>
          </div>
          <div className="grid">
            <div className="card card__pad">
              <h3>Aims of the Association</h3>
              <ul className="objective-list">
                {about.objectives.map((o, i) => <li key={o}><span>{String(i + 1).padStart(2, '0')}</span>{o}</li>)}
              </ul>
            </div>
            <Link to="/presidents-message" className="card president-mini">
              <PersonPhoto name={presidentMessage.name} photo={presidentMessage.photo} />
              <span>
                <span className="bearer__role">President {presidentMessage.term}</span>
                <strong>{presidentMessage.name}</strong>
                <span className="link-arrow">Read the President's message <ArrowRight /></span>
              </span>
            </Link>
          </div>
        </div>
      </section>
      <section className="section--tight">
        <div className="wrap">
          <div className="eyebrow">What we stand for</div>
          <h2 className="h-sub">{about.headline}</h2>
          <div className="pillars">
            {about.pillars.map((p) => <div key={p.title} className="card card__pad pillar"><h3>{p.title}</h3><p>{p.text}</p></div>)}
          </div>
        </div>
      </section>
      <section className="section--tight section--paper2">
        <div className="wrap">
          <div className="welcome__stats" style={{ margin: 0 }}>
            {about.stats.map((s) => <div key={s.label}><b>{s.value}</b><span>{s.label}</span></div>)}
          </div>
        </div>
      </section>
    </>
  );
}

export function PresidentsMessage() {
  const m = presidentMessage;
  return (
    <>
      <PageHero crumbs={crumbs("President's Message")} eyebrow="About Us" title="President's Message" lede={`${m.role} · ${m.term}`} />
      <SubNav />
      <section className="section">
        <div className="wrap">
          <article className="letter">
            <div className="letter__head">
              <PersonPhoto name={m.name} photo={m.photo} />
              <div><strong className="serif" style={{ fontSize: '1.5rem', display: 'block' }}>{m.name}</strong><span className="muted">{m.role}</span></div>
            </div>
            {m.body.map((p) => <p key={p.slice(0, 20)}>{p}</p>)}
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
  const [lead, ...rest] = officeBearers;
  return (
    <>
      <PageHero crumbs={crumbs('Office Bearers')} eyebrow={`About Us · ${presidentMessage.term}`} title="Office Bearers"
        lede="Elected by the members of the Association to manage its affairs for the year." />
      <SubNav />
      <section className="section">
        <div className="wrap">
          <div className="bearers-layout">
            <PersonCard {...lead} highlight />
            <div className="bearers bearers--rest">
              {rest.map((b) => <PersonCard key={b.role} {...b} />)}
            </div>
          </div>
          <div className="form-actions" style={{ marginTop: 32 }}>
            <Link to="/executive-committee" className="btn btn--dark">Executive Committee <ArrowRight /></Link>
            <Link to="/past-office-bearers" className="btn">Past Office Bearers</Link>
          </div>
          <SampleNote>Sample names are shown for office bearers other than the President, Vice President and Secretary. The Bar office adds real names and photos from Admin → Website Content.</SampleNote>
        </div>
      </section>
    </>
  );
}

export function ExecutiveCommittee() {
  const [president, ...bearers] = officeBearers;
  return (
    <>
      <PageHero crumbs={[{ label: 'Executive Committee' }]} eyebrow={`District Bar Association, SAS Nagar · ${presidentMessage.term}`} title="Executive Committee"
        lede="Office bearers and elected executive members who meet every month to run the Association." photo="/images/courts-complex-front.webp" />
      <section className="section exec">
        <div className="wrap">
          <div className="exec__title">
            <span className="exec__eyebrow">Executive Committee ({presidentMessage.term})</span>
            <h2>District Bar Association, SAS Nagar</h2>
          </div>

          <article className="exec-card exec-card--lead">
            <div className="exec-card__photo"><PersonPhoto name={president.name} photo={president.photo} /></div>
            <div className="exec-card__body">
              <h3>{president.name}</h3>
              <p className="exec-card__role">{president.role}</p>
            </div>
          </article>

          <div className="exec-grid">
            {bearers.map((m) => (
              <article key={m.role} className="exec-card">
                <div className="exec-card__photo"><PersonPhoto name={m.name} photo={m.photo} /></div>
                <div className="exec-card__body">
                  <h3>{m.name}</h3>
                  <p className="exec-card__role">{m.role}</p>
                </div>
              </article>
            ))}
          </div>

          <div className="exec__title exec__title--sub">
            <span className="exec__eyebrow">Elected</span>
            <h2>Executive Members</h2>
          </div>
          <div className="exec-grid exec-grid--members">
            {executiveCommittee.map((m) => (
              <article key={m.name} className="exec-card exec-card--small">
                <div className="exec-card__photo"><PersonPhoto name={m.name} photo={m.photo} /></div>
                <div className="exec-card__body">
                  <h3>{m.name}</h3>
                  <p className="exec-card__role">{m.role}</p>
                </div>
              </article>
            ))}
          </div>
          <SampleNote>Names other than the President, Vice President and Secretary are samples — the Bar office adds the elected committee with photos from Admin → Website Content.</SampleNote>
        </div>
      </section>
    </>
  );
}

export function PastOfficeBearers() {
  return (
    <>
      <PageHero crumbs={crumbs('Past Office Bearers')} eyebrow="About Us" title="Past Office Bearers"
        lede="Presidents and Secretaries who have led the Association since the courts moved to Sector 76." />
      <SubNav />
      <section className="section">
        <div className="wrap" style={{ maxWidth: 960 }}>
          <div className="card">
            <div className="table-wrap">
              <table className="table table--stack">
                <thead><tr><th>Term</th><th>President</th><th>Secretary</th></tr></thead>
                <tbody>
                  <tr className="row-current">
                    <td data-label="Term" className="mono strong">{presidentMessage.term} <span className="badge badge--ok" style={{ marginLeft: 6 }}>Current</span></td>
                    <td data-label="President"><div className="member-cell"><PersonPhoto name={officeBearers[0].name} photo={officeBearers[0].photo} className="mini-portrait" /><span className="strong">{officeBearers[0].name}</span></div></td>
                    <td data-label="Secretary"><div className="member-cell"><PersonPhoto name={officeBearers[2].name} className="mini-portrait" /><span>{officeBearers[2].name}</span></div></td>
                  </tr>
                  {pastOfficeBearers.map((p) => (
                    <tr key={p.term}>
                      <td data-label="Term" className="mono strong">{p.term}</td>
                      <td data-label="President"><div className="member-cell"><PersonPhoto name={p.president} className="mini-portrait" /><span>{p.president}</span></div></td>
                      <td data-label="Secretary"><div className="member-cell"><PersonPhoto name={p.secretary} className="mini-portrait" /><span>{p.secretary}</span></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <SampleNote>Sample list for the design — the Bar office will enter the Association’s actual records.</SampleNote>
        </div>
      </section>
    </>
  );
}

export function Rules() {
  const [q, setQ] = useState('');
  const list = rules.filter((r) => !q || (r.title + r.points.join(' ')).toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <PageHero crumbs={crumbs('Rules & Bye-laws')} eyebrow="About Us" title="Rules & Bye-laws"
        lede="The constitution of the Association — membership, subscription, elections and the use of the Bar Room and library." />
      <SubNav />
      <section className="section">
        <div className="wrap" style={{ maxWidth: 900 }}>
          <div className="toolbar" style={{ marginBottom: 20 }}>
            <div className="input-icon grow"><Search /><input className="input" placeholder="Search the rules" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the rules" /></div>
            <a className="btn" href="/forms/sample-form.pdf" download="DBA-SAS-Nagar-Rules.pdf"><Download /> Download PDF</a>
          </div>
          <div className="help-steps">
            {list.map((r, i) => (
              <details key={r.title} className="card help-topic" open={i === 0 || !!q}>
                <summary>
                  <span className="rule-no">{String(rules.indexOf(r) + 1).padStart(2, '0')}</span>
                  <span><strong>{r.title}</strong><span>{r.points.length} {r.points.length === 1 ? 'clause' : 'clauses'}</span></span>
                  <ChevronDown />
                </summary>
                <ol className="rule-points">{r.points.map((p, k) => <li key={p}><span className="mono">{rules.indexOf(r) + 1}.{k + 1}</span>{p}</li>)}</ol>
              </details>
            ))}
          </div>
          <SampleNote>Sample text for the design. The Association’s approved bye-laws will be published here.</SampleNote>
        </div>
      </section>
    </>
  );
}

export function Facilities() {
  return (
    <>
      <PageHero crumbs={crumbs('Facilities')} eyebrow="About Us" title="Facilities for members"
        lede="What the Association provides for its members in the Judicial Courts Complex, Sector 76." photo="/images/courts-entrance.webp" />
      <SubNav />
      <section className="section">
        <div className="wrap">
          <div className="facility-grid">
            {facilities.map((f) => {
              const I = FACILITY_ICONS[f.icon] || Landmark;
              return (
                <div key={f.title} className="card facility">
                  <span className="task__icon"><I /></span>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </div>
              );
            })}
          </div>
          <div className="help-call" style={{ marginTop: 32 }}>
            <div><h3>Need a chamber or a library card?</h3><p>Apply at the Bar office or call during office hours.</p></div>
            <a href={site.phoneHref} className="btn btn--primary btn--lg"><Phone /> {site.phone}</a>
          </div>
        </div>
      </section>
    </>
  );
}
