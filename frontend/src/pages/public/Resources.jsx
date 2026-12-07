import { useState } from 'react';
import { ArrowUpRight, Globe } from 'lucide-react';
import { useApi } from '../../lib/api';
import { LINK_SECTIONS, byGroup, host, isKanoon, linkIcon } from '../../config/legalLinks';
import { Async, PageHero } from '../../components/ui';

// Links from the database (Admin → Legal Links). A section with no links shown is left out.
const CARD_MIN_HEIGHT = { courts: 190, fees: 180 };

export default function Resources() {
  const res = useApi('/legal-links');
  const sections = LINK_SECTIONS
    .map((s) => ({ ...s, links: (res.data ?? []).filter((l) => l.section === s.key) }))
    .filter((s) => s.links.length);

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Legal Resources' }]}
        eyebrow="Legal search & court links"
        title="Legal resources"
        lede="Judgment search, court portals and the e-court fee link — the sites members open every day, collected in one place."
        photo="/images/high-court-chandigarh.webp"
      />

      {sections.length === 0 ? (
        <section className="section--tight">
          <div className="wrap">
            <Async state={res}>{() => <div className="empty"><Globe /><p>No links have been published yet.</p></div>}</Async>
          </div>
        </section>
      ) : sections.map((s, i) => (
        <section key={s.key} className={`section--tight${i % 2 ? ' section--paper2' : ''}`}>
          <div className="wrap">
            <div className="section-head"><div><div className="eyebrow">{s.eyebrow}</div><h2>{s.name}</h2>{s.intro && <p>{s.intro}</p>}</div></div>
            {s.cards ? (
              <div className="res-feature">
                {s.links.map((l) => (s.key === 'search' && isKanoon(l.url)
                  ? <KanoonCard key={l.id} link={l} />
                  : <LinkCard key={l.id} link={l} minHeight={CARD_MIN_HEIGHT[s.key]} />))}
              </div>
            ) : (
              <div className="link-groups" style={{ marginTop: 0 }}>
                {byGroup(s.links).map((g) => (
                  <div key={g.title}>
                    <h4>{g.title}</h4>
                    <ul>{g.items.map((l) => <li key={l.id}><a href={l.url} target="_blank" rel="noreferrer">{l.label} <ArrowUpRight /></a></li>)}</ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      ))}
    </>
  );
}

function LinkCard({ link: l, minHeight }) {
  const Icon = linkIcon(l.icon);
  return (
    <a className="card res-card" href={l.url} target="_blank" rel="noreferrer" style={minHeight ? { minHeight } : undefined}>
      <ArrowUpRight className="ext" />
      <span className="res-card__icon"><Icon /></span>
      <h3>{l.label}</h3>
      {l.note && <p>{l.note}</p>}
      <span className="mono">{host(l.url)}</span>
    </a>
  );
}

/** The Indian Kanoon card: a search box that opens the results on indiankanoon.org. */
function KanoonCard({ link: l }) {
  const [q, setQ] = useState('');
  const Icon = linkIcon(l.icon);
  const search = (e) => {
    e.preventDefault();
    if (q.trim()) window.open(`https://indiankanoon.org/search/?formInput=${encodeURIComponent(q.trim())}`, '_blank', 'noopener');
  };
  return (
    <div className="card res-card res-card--dark">
      <span className="res-card__icon"><Icon /></span>
      <h3>{l.label}</h3>
      {l.note && <p>{l.note}</p>}
      <form className="kanoon-search" onSubmit={search}>
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. section 138 NI Act presumption" aria-label="Search Indian Kanoon" />
        <button className="btn btn--primary" type="submit">Search</button>
      </form>
      <a className="mono" href={l.url} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>{host(l.url)} ↗</a>
    </div>
  );
}
