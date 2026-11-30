import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { LayoutGrid, List, Mail, MapPin, Phone, Search, SlidersHorizontal, X } from 'lucide-react';
import { members, PRACTICE_AREAS } from '../../data/members';
import { PageHero } from '../../components/ui';
import { NoPhoto } from '../../components/PersonCard';

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const PER_PAGE = 24;

export default function Directory() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [area, setArea] = useState('All');
  const [letter, setLetter] = useState(null);
  const [view, setView] = useState('grid');
  const [sort, setSort] = useState('name');
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);

  const letters = useMemo(() => new Set(members.map((m) => m.name[0])), []);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return members
      .filter((m) => area === 'All' || m.area === area)
      .filter((m) => !letter || m.name.startsWith(letter))
      .filter((m) => !s || [m.name, m.enrolment, m.email, m.phone, m.phone.replace(/\s/g, ''), m.address, m.area, m.residence].join(' ').toLowerCase().includes(s))
      .sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : a.enrolledYear - b.enrolledYear));
  }, [q, area, letter, sort]);

  useEffect(() => { setPage(1); }, [q, area, letter, sort]);
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  const shown = list.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const counts = useMemo(() => Object.fromEntries(PRACTICE_AREAS.map((a) => [a, members.filter((m) => m.area === a).length])), []);
  const filtered = area !== 'All' || letter || q;
  const reset = () => { setArea('All'); setLetter(null); setQ(''); setParams({}, { replace: true }); };

  const pageButtons = () => {
    const out = [];
    for (let i = 1; i <= pages; i++) if (i === 1 || i === pages || Math.abs(i - page) <= 1) out.push(i); else if (out[out.length - 1] !== '…') out.push('…');
    return out;
  };

  return (
    <>
      <PageHero
        crumbs={[{ label: 'e-Directory' }]}
        eyebrow="Members of DBA, SAS Nagar"
        title="Members' e-Directory"
        lede={`${members.length} registered members with enrolment number, email, mobile and address. Search by name, enrolment number, email, mobile or address.`}
        photo="/images/jaali-facade.webp"
      />

      <section className="section--tight">
        <div className="wrap dir-layout">
          <button className="btn btn--block dir-filter-toggle" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}><SlidersHorizontal /> {showFilters ? 'Hide filters' : 'Show filters'}{filtered ? ' (on)' : ''}</button>
          <aside className={`dir-filters${showFilters ? ' is-open' : ''}`} aria-label="Filters">
            <div>
              <h4>Practice area</h4>
              <div className="filter-list">
                <button aria-pressed={area === 'All'} onClick={() => setArea('All')}>All members <span className="mono">{members.length}</span></button>
                {PRACTICE_AREAS.map((a) => (
                  <button key={a} aria-pressed={area === a} onClick={() => setArea(a)}>{a} <span className="mono">{counts[a]}</span></button>
                ))}
              </div>
            </div>
            <div>
              <h4>Name starts with</h4>
              <div className="alpha">
                {ALPHA.map((l) => (
                  <button key={l} disabled={!letters.has(l)} aria-pressed={letter === l} onClick={() => setLetter(letter === l ? null : l)}>{l}</button>
                ))}
              </div>
            </div>
          </aside>

          <div>
            <div className="toolbar">
              <div className="input-icon grow">
                <Search />
                <input
                  className="input" value={q} placeholder="Search by name, enrolment no., email, mobile or address…"
                  onChange={(e) => { setQ(e.target.value); setParams(e.target.value ? { q: e.target.value } : {}, { replace: true }); }}
                  aria-label="Search members"
                />
              </div>
              <select className="select" style={{ width: 'auto' }} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
                <option value="name">Sort: Name A–Z</option>
                <option value="senior">Sort: Seniority</option>
              </select>
              <div className="segmented" role="group" aria-label="View">
                <button aria-pressed={view === 'grid'} onClick={() => setView('grid')}><LayoutGrid /> Cards</button>
                <button aria-pressed={view === 'list'} onClick={() => setView('list')}><List /> List</button>
              </div>
            </div>

            <div className="dir-results-head">
              <span>
                Showing <b style={{ color: 'var(--ink)' }}>{list.length ? (page - 1) * PER_PAGE + 1 : 0}–{Math.min(page * PER_PAGE, list.length)}</b> of {list.length} members
                {filtered && <button className="btn btn--ghost btn--sm" style={{ marginLeft: 8 }} onClick={reset}><X /> Clear filters</button>}
              </span>
            </div>

            {list.length === 0 ? (
              <div className="card empty"><Search /><p>No member matches. Try a surname or enrolment number.</p></div>
            ) : view === 'grid' ? (
              <div className="member-grid">
                {shown.map((m) => (
                  <article key={m.id} className="member-card dir-card">
                    <NoPhoto name={m.name} className="dir-card__photo" />
                    <div className="dir-card__body">
                      <h3><Link to={`/directory/${m.id}`} className="plain-link">Adv. {m.name}</Link></h3>
                      <p className="dir-card__enrol">{m.enrolment}</p>
                      <ul className="dir-card__info">
                        <li><Mail /><a href={`mailto:${m.email}`}>{m.email}</a></li>
                        <li><Phone /><a href={`tel:${m.phone.replace(/\s/g, '')}`}>{m.phone}</a></li>
                        <li><MapPin /><span>{m.address}</span></li>
                      </ul>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="card member-list">
                <div className="table-wrap">
                  <table className="table table--stack">
                    <thead><tr><th>Advocate</th><th>Enrolment no.</th><th>Email</th><th>Mobile</th><th>Address</th></tr></thead>
                    <tbody>
                      {shown.map((m) => (
                        <tr key={m.id}>
                          <td data-label="">
                            <div className="member-cell">
                              <NoPhoto name={m.name} className="mini-portrait" />
                              <Link className="row-link" to={`/directory/${m.id}`}>Adv. {m.name}</Link>
                            </div>
                          </td>
                          <td data-label="Enrolment" className="mono">{m.enrolment}</td>
                          <td data-label="Email"><a href={`mailto:${m.email}`}>{m.email}</a></td>
                          <td data-label="Mobile" className="mono"><a href={`tel:${m.phone.replace(/\s/g, '')}`}>{m.phone}</a></td>
                          <td data-label="Address">{m.address}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {pages > 1 && (
              <nav className="pager" aria-label="Pages">
                <button className="btn btn--sm" disabled={page === 1} onClick={() => { setPage(page - 1); window.scrollTo({ top: 300 }); }}>« Previous</button>
                <div className="pages">
                  {pageButtons().map((p, i) => (p === '…'
                    ? <span key={`e${i}`} className="muted">…</span>
                    : <button key={p} aria-current={p === page ? 'page' : undefined} onClick={() => { setPage(p); window.scrollTo({ top: 300 }); }}>{p}</button>))}
                </div>
                <button className="btn btn--sm" disabled={page === pages} onClick={() => { setPage(page + 1); window.scrollTo({ top: 300 }); }}>Next »</button>
              </nav>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
