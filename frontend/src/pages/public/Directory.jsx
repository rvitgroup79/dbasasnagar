import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { LayoutGrid, List, Loader2, Lock, Mail, MapPin, Phone, Search, X } from 'lucide-react';
import { qs, useApi } from '../../lib/api';
import { adv } from '../../lib/format';
import { usePracticeAreas } from '../../lib/practiceAreas';
import { useAuth } from '../../lib/auth';
import { ErrorState, Loading, PageHero } from '../../components/ui';
import { PersonPhoto } from '../../components/PersonCard';

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const PER_PAGE = 24;
const tel = (p = '') => `tel:${p.replace(/\s/g, '')}`;

/** Full phone/email for signed-in members; visitors only get the masked mobile. */
function PhoneLink({ m }) {
  if (m.phone) return <a href={tel(m.phone)}>{m.phone}</a>;
  return m.phoneMasked ? <span title="Sign in to see the full number">{m.phoneMasked}</span> : <span className="muted">—</span>;
}

export default function Directory() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [area, setArea] = useState('All');
  const [letter, setLetter] = useState(null);
  const [view, setView] = useState('grid');
  const [sort, setSort] = useState('name');
  const [page, setPage] = useState(1);

  const { user } = useAuth();
  const [dq, setDq] = useState(q.trim());
  useEffect(() => {
    const t = setTimeout(() => setDq(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => { setPage(1); }, [dq, area, letter, sort]);

  const filters = useApi('/directory/filters');
  const { areas: offered } = usePracticeAreas();
  const listQ = useApi(`/directory${qs({ q: dq, area: area === 'All' ? '' : area, letter, sort, page, pageSize: PER_PAGE })}`);
  const data = listQ.data;
  const shown = data?.items ?? [];
  const totalFound = data?.total ?? 0;
  const pages = Math.max(1, data?.pages ?? 1);
  const allTotal = filters.data?.total;
  const letters = useMemo(() => new Set(filters.data?.letters ?? ALPHA), [filters.data]);
  const counts = useMemo(() => Object.fromEntries((filters.data?.areas ?? []).map((a) => [a.name, a.count])), [filters.data]);
  const areaList = filters.data?.areas?.length ? filters.data.areas.map((a) => a.name) : offered; // areas members have; else the offered list
  const filtered = area !== 'All' || letter || q;
  const reset = () => { setArea('All'); setLetter(null); setQ(''); setDq(''); setParams({}, { replace: true }); };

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
        lede={`${allTotal ?? 'All'} registered members with enrolment number, email, mobile and address. Search by name, enrolment number, email, mobile or address.`}
        photo="/images/jaali-facade.webp"
      />

      <section className="section--tight">
        <div className="wrap dir-one">
          <div>
            <div className="toolbar">
              <div className="input-icon grow">
                <Search />
                <input
                  className="input" value={q} placeholder="Name, enrolment no. or mobile…"
                  onChange={(e) => { setQ(e.target.value); setParams(e.target.value ? { q: e.target.value } : {}, { replace: true }); }}
                  aria-label="Search members"
                />
              </div>
              <select className="select" style={{ width: 'auto' }} value={area} onChange={(e) => setArea(e.target.value)} aria-label="Practice area">
                <option value="All">All practice areas{allTotal != null ? ` (${allTotal})` : ''}</option>
                {areaList.map((x) => <option key={x} value={x}>{x}{counts[x] != null ? ` (${counts[x]})` : ''}</option>)}
              </select>
              <select className="select" style={{ width: 'auto' }} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
                <option value="name">Sort: Name A–Z</option>
                <option value="senior">Sort: Seniority</option>
                <option value="junior">Sort: Most recent enrolment</option>
              </select>
              <div className="segmented" role="group" aria-label="View">
                <button aria-pressed={view === 'grid'} onClick={() => setView('grid')} title="Cards"><LayoutGrid /><span className="segmented__text">Cards</span></button>
                <button aria-pressed={view === 'list'} onClick={() => setView('list')} title="List"><List /><span className="segmented__text">List</span></button>
              </div>
            </div>

            <div className="alpha dir-alpha" role="group" aria-label="Name starts with">
              <button aria-pressed={!letter} onClick={() => setLetter(null)} className="dir-alpha__all">All</button>
              {ALPHA.map((l) => (
                <button key={l} disabled={!letters.has(l)} aria-pressed={letter === l} onClick={() => setLetter(letter === l ? null : l)}>{l}</button>
              ))}
            </div>

            <div className="dir-results-head">
              <span>
                {data ? (
                  <>Showing <b style={{ color: 'var(--ink)' }}>{totalFound ? (data.page - 1) * data.pageSize + 1 : 0}–{Math.min(data.page * data.pageSize, totalFound)}</b> of {totalFound} members</>
                ) : 'Loading members…'}
                {listQ.loading && data && <Loader2 className="spin" size={14} style={{ marginLeft: 8, verticalAlign: -2 }} aria-label="Updating" />}
                {filtered && <button className="btn btn--ghost btn--sm" style={{ marginLeft: 8 }} onClick={reset}><X /> Clear filters</button>}
              </span>
              {!user && <span className="muted" style={{ fontSize: 'var(--fs-sm)' }}><Lock size={12} style={{ display: 'inline', verticalAlign: -1 }} /> <Link to="/login">Sign in</Link> to see full mobile numbers and email.</span>}
            </div>

            {listQ.error && !data ? (
              <ErrorState error={listQ.error} onRetry={listQ.reload} />
            ) : !data ? (
              <Loading label="Loading members…" />
            ) : shown.length === 0 ? (
              <div className="card empty"><Search /><p>No member matches. Try a surname or enrolment number.</p></div>
            ) : view === 'grid' ? (
              <div className="member-grid">
                {shown.map((m) => (
                  <article key={m.id} className="member-card dir-card">
                    <PersonPhoto name={m.name} photo={m.photo} className="dir-card__photo" />
                    <div className="dir-card__body">
                      <h3><Link to={`/directory/${m.id}`} className="plain-link">{adv(m.name)}</Link></h3>
                      <p className="dir-card__enrol">{m.enrolment}</p>
                      <ul className="dir-card__info">
                        {m.email && <li><Mail /><a href={`mailto:${m.email}`}>{m.email}</a></li>}
                        <li><Phone /><PhoneLink m={m} /></li>
                        {m.address && <li><MapPin /><span>{m.address}</span></li>}
                      </ul>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="card member-list">
                <div className="table-wrap">
                  <table className="table table--stack">
                    <thead><tr><th>Advocate</th><th>Enrolment no.</th>{user && <th>Email</th>}<th>Mobile</th><th>Address</th></tr></thead>
                    <tbody>
                      {shown.map((m) => (
                        <tr key={m.id}>
                          <td data-label="">
                            <div className="member-cell">
                              <PersonPhoto name={m.name} photo={m.photo} className="mini-portrait" />
                              <Link className="row-link" to={`/directory/${m.id}`}>{adv(m.name)}</Link>
                            </div>
                          </td>
                          <td data-label="Enrolment" className="mono">{m.enrolment}</td>
                          {user && <td data-label="Email">{m.email ? <a href={`mailto:${m.email}`}>{m.email}</a> : '—'}</td>}
                          <td data-label="Mobile" className="mono"><PhoneLink m={m} /></td>
                          <td data-label="Address">{m.address || '—'}</td>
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
