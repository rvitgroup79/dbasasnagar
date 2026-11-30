import { useState } from 'react';
import { ArrowUpRight, BookMarked, Gavel, IndianRupee, Landmark, Scale, Search } from 'lucide-react';
import { linkGroups, links } from '../../config/site';
import { PageHero } from '../../components/ui';

const host = (h) => new URL(h).host.replace('www.', '');

export default function Resources() {
  const [q, setQ] = useState('');
  const searchKanoon = (e) => {
    e.preventDefault();
    if (q.trim()) window.open(`https://indiankanoon.org/search/?formInput=${encodeURIComponent(q.trim())}`, '_blank', 'noopener');
  };

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Legal Resources' }]}
        eyebrow="Legal search & court links"
        title="Legal resources"
        lede="Judgment search, court portals and the e-court fee link — the sites members open every day, collected in one place."
        photo="/images/high-court-chandigarh.webp"
      />

      <section className="section--tight">
        <div className="wrap">
          <div className="section-head"><div><div className="eyebrow">Legal search</div><h2>Judgments &amp; statutes</h2></div></div>
          <div className="res-feature">
            <div className="card res-card res-card--dark">
              <span className="res-card__icon"><Search /></span>
              <h3>Indian Kanoon</h3>
              <p>Free search across Supreme Court, High Court and tribunal judgments, and central Acts.</p>
              <form className="kanoon-search" onSubmit={searchKanoon}>
                <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. section 138 NI Act presumption" aria-label="Search Indian Kanoon" />
                <button className="btn btn--primary" type="submit">Search</button>
              </form>
              <a className="mono" href={links.indianKanoon.href} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>indiankanoon.org ↗</a>
            </div>
            <a className="card res-card" href={links.supremeCourt.href} target="_blank" rel="noreferrer">
              <ArrowUpRight className="ext" />
              <span className="res-card__icon"><Scale /></span>
              <h3>Supreme Court of India</h3>
              <p>Judgments, daily orders, cause lists and case status from the Supreme Court.</p>
              <span className="mono">{host(links.supremeCourt.href)}</span>
            </a>
            <a className="card res-card" href={links.indiaCode.href} target="_blank" rel="noreferrer">
              <ArrowUpRight className="ext" />
              <span className="res-card__icon"><BookMarked /></span>
              <h3>India Code</h3>
              <p>Official, up-to-date text of central and state Acts, rules and notifications.</p>
              <span className="mono">{host(links.indiaCode.href)}</span>
            </a>
          </div>
        </div>
      </section>

      <section className="section--tight section--paper2">
        <div className="wrap">
          <div className="section-head"><div><div className="eyebrow">Courts</div><h2>Court portals &amp; case status</h2></div></div>
          <div className="res-feature">
            {[
              [links.highCourt, Landmark],
              [links.districtCourt, Gavel],
              [links.ecourts, Search],
              [links.njdg, BookMarked],
              [links.dbaChd, Scale],
            ].map(([l, Icon]) => (
              <a key={l.href} className="card res-card" href={l.href} target="_blank" rel="noreferrer" style={{ minHeight: 190 }}>
                <ArrowUpRight className="ext" />
                <span className="res-card__icon"><Icon /></span>
                <h3>{l.label}</h3>
                <p>{l.note}</p>
                <span className="mono">{host(l.href)}</span>
              </a>
            ))}
          </div>
        </div>
      </section>

      <section className="section--tight">
        <div className="wrap">
          <div className="section-head"><div><div className="eyebrow">Court fee</div><h2>Pay court fee online</h2><p>Punjab accepts e-court fee through Stock Holding Corporation of India (SHCIL). eCourts ePay covers fines and deposits.</p></div></div>
          <div className="res-feature">
            {[links.courtFee, links.ePay].map((l) => (
              <a key={l.href} className="card res-card" href={l.href} target="_blank" rel="noreferrer" style={{ minHeight: 180 }}>
                <ArrowUpRight className="ext" />
                <span className="res-card__icon"><IndianRupee /></span>
                <h3>{l.label}</h3>
                <p>{l.note}</p>
                <span className="mono">{host(l.href)}</span>
              </a>
            ))}
          </div>
        </div>
      </section>
      <section className="section--tight section--paper2">
        <div className="wrap">
          <div className="section-head"><div><div className="eyebrow">Quick links</div><h2>All important links</h2></div></div>
          <div className="link-groups" style={{ marginTop: 0 }}>
            {linkGroups.map((g) => (
              <div key={g.title}>
                <h4>{g.title}</h4>
                <ul>{g.items.map(([l, h]) => <li key={h}><a href={h} target="_blank" rel="noreferrer">{l} <ArrowUpRight /></a></li>)}</ul>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
