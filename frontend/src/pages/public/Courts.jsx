import { useState } from 'react';
import { ArrowUpRight, CalendarDays, CheckCircle2, Gavel, Info, LayoutGrid, List, MapPin, Phone, Scale, Search } from 'lucide-react';
import { useApi } from '../../lib/api';
import { addDays, daysFrom, fmtDate, fmtDay, iso, parse, relative, today } from '../../lib/dates';
import { Async, PageHero } from '../../components/ui';

const crumbs = (label) => [{ label: 'Legal Resources', to: '/resources' }, { label }];

const HEAD_GROUP = 'District and Sessions Judge';
// Court stations kept off the List of Judicial Officers for now (only SAS Nagar, Mohali, is shown).
// Their officers stay in the database and in Admin → Judicial Officers, and the API still sends them.
// To show a station again, take its name out of this list.
const HIDDEN_STATIONS = ['Dera Bassi', 'Kharar'];
const shownStation = (name) => !HIDDEN_STATIONS.includes(name);
// The sub-divisional courts named in the page's opening line: the ones shown.
const SUB_DIVISIONS = ['Dera Bassi', 'Kharar'].filter(shownStation);
const DEFAULT_SOURCE = 'https://sasnagar.dcourts.gov.in/list-of-judges/';

// Court label on a card — shown only when it adds something to the designation.
const courtLabel = (o) => {
  if (!o.group || !o.designation) return null;
  const g = o.group.replace(/,?\s*SAS Nagar\s*(\(Punjab\))?$/i, '').replace(/^Sub Division,\s*/, '').trim();
  const d = o.designation.toLowerCase();
  if (o.station !== 'SAS Nagar') return null;
  if (d.startsWith(g.toLowerCase().replace(/s$/, '').slice(0, 18))) return null;
  return g;
};
// Leave on an officer's card: back-to-back leave days joined into one period, the next few shown as chips.
const LEAVE_CHIPS = 3;
const leavePeriods = (leaves) => {
  const out = [];
  for (const l of [...leaves].sort((a, b) => a.from.localeCompare(b.from))) {
    const last = out[out.length - 1];
    if (last && l.from <= iso(addDays(parse(last.to), 1))) { if (l.to > last.to) last.to = l.to; }
    else out.push({ from: l.from, to: l.to });
  }
  return out;
};
const dayMonth = (s, t) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', ...(s.slice(0, 4) !== t.slice(0, 4) && { year: 'numeric' }) }).format(parse(s));
const leaveLabel = ({ from, to }, t) => {
  if (from <= t) return to === t ? 'On leave today' : `On leave till ${dayMonth(to, t)}`;
  if (from === to) return `On leave ${dayMonth(from, t)}`;
  if (from.slice(0, 7) === to.slice(0, 7)) return `On leave ${Number(from.slice(8))}–${dayMonth(to, t)}`;
  return `On leave ${dayMonth(from, from.slice(0, 4) === to.slice(0, 4) ? from : t)} – ${dayMonth(to, t)}`; // e.g. 28 Dec – 3 Jan 2027
};

function LeaveChips({ periods, className = '' }) {
  const t = iso(today());
  const list = (periods ?? []).filter((p) => p.to >= t);
  if (!list.length) return null;
  return (
    <div className={`jcard__leaves ${className}`}>
      {list.slice(0, LEAVE_CHIPS).map((p) => <span key={p.from} className={`jcard__leave${p.from <= t ? '' : ' jcard__leave--soon'}`}>{leaveLabel(p, t)}</span>)}
      {list.length > LEAVE_CHIPS && <span className="jcard__leaves-more">+{list.length - LEAVE_CHIPS} more</span>}
    </div>
  );
}

const shortLoc = (o) => (o.location || o.station || '').replace(/,\s*(SAS Nagar|Dera Bassi)$/i, '').replace(/^Kharar$/, 'Kharar courts');

function OfficerPhoto({ o, className = 'officer__photo' }) {
  return o.photo
    ? <img className={className} src={o.photo} alt={o.name} loading="lazy" width="108" height="135" />
    : <span className={`${className} officer__photo--none`} aria-label="No photo" />;
}

function OfficerCard({ o, onLeave, leave }) {
  const label = courtLabel(o);
  return (
    <article className={`jcard${onLeave ? ' jcard--leave' : ''}`}>
      <OfficerPhoto o={o} className="jcard__photo" />
      <div className="jcard__body">
        {label && <span className="jcard__court">{label}</span>}
        <h3>{o.name}</h3>
        <p className="jcard__desig">{o.designation}</p>
        <div className="jcard__meta">
          {o.room && <span className="jcard__room"><Gavel /> Room <b>{o.room}</b></span>}
          <span className="jcard__loc"><MapPin /> {shortLoc(o)}</span>
        </div>
        <LeaveChips periods={leave} />
      </div>
    </article>
  );
}

export function Judges() {
  const res = useApi('/judges');
  const stationsQ = useApi('/judges/stations'); // CourtStation table: names, order and address line
  const leaves = useApi('/judges/leaves?when=upcoming'); // today's and later leave
  const [station, setStation] = useState('All');
  const [q, setQ] = useState('');
  const [view, setView] = useState('grid');
  // Only the officers of the stations shown (HIDDEN_STATIONS), and the groups that still have one.
  const groups = (res.data?.groups ?? [])
    .map((g) => ({ ...g, officers: g.officers.filter((o) => shownStation(o.station)) }))
    .filter((g) => g.officers.length);
  const allOfficers = groups.flatMap((g) => g.officers);
  const officersSource = res.data?.source?.url || DEFAULT_SOURCE;
  const officersUpdated = res.data?.source?.updated;
  const leaveNow = new Set((leaves.data ?? []).filter((l) => l.today).map((l) => l.officer));
  const leaveOf = new Map();
  for (const l of leaves.data ?? []) leaveOf.set(l.officer, [...(leaveOf.get(l.officer) ?? []), l]);
  for (const [k, v] of leaveOf) leaveOf.set(k, leavePeriods(v));
  const match = (o) => !q || `${o.name} ${o.designation} ${o.group} ${o.room ?? ''} ${o.location ?? ''}`.toLowerCase().includes(q.toLowerCase());
  const list = allOfficers.filter((o) => (station === 'All' || o.station === station) && match(o));
  const head = !q && list.find((o) => o.group === HEAD_GROUP);
  // Stations in the database's order, then any other station an officer still has (e.g. one hidden later).
  const listed = (stationsQ.data?.stations ?? []).filter((s) => shownStation(s.name));
  const stationInfo = Object.fromEntries(listed.map((s) => [s.name, s.address]));
  const stationNames = [...new Set([...listed.map((s) => s.name), ...allOfficers.map((o) => o.station).filter(Boolean)])];
  const tabs = stationNames.length > 1 ? ['All', ...stationNames] : []; // no tabs when there is one station to show
  const sections = stationNames
    .map((s) => ({ station: s, officers: list.filter((o) => o.station === s && o !== head) }))
    .filter((s) => s.officers.length);
  const count = (s) => allOfficers.filter((o) => s === 'All' || o.station === s).length;

  return (
    <>
      <PageHero crumbs={[{ label: 'List of Judicial Officers' }]} eyebrow="District Courts, SAS Nagar" title="List of Judicial Officers"
        lede={SUB_DIVISIONS.length
          ? `Judicial officers posted at the Judicial Courts Complex, Sector 76, and at the sub-divisional courts of ${SUB_DIVISIONS.join(' and ')}.`
          : 'Judicial officers posted at the Judicial Courts Complex, Sector 76, SAS Nagar (Mohali).'}
        photo="/images/courts-complex-side.webp"
        aside={<a className="btn btn--light" href={officersSource} target="_blank" rel="noreferrer">District Court website <ArrowUpRight /></a>} />

      <div className="officers-band">
        <div className="wrap officers-band__inner">
          <div><b>{res.data ? allOfficers.length : '–'}</b><span>Judicial officers</span></div>
          <div><b>{res.data ? groups.length : '–'}</b><span>Courts &amp; categories</span></div>
          <div><b>{res.data && stationsQ.data ? stationNames.length : '–'}</b><span>{stationNames.length === 1 ? 'Court station' : 'Court stations'}</span></div>
        </div>
      </div>

      <section className="section--tight">
        <div className="wrap">
          <div className="officers-bar">
            <div className="input-icon officers-bar__search"><Search /><input className="input" type="search" placeholder="Search by name, court or room…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search judicial officers" /></div>
            {tabs.length > 0 && (
              <div className="station-tabs" role="group" aria-label="Court station">
                {tabs.map((t) => (
                  <button key={t} aria-pressed={station === t} onClick={() => setStation(t)}>
                    <span>{t}</span><span className="station-tabs__n">{count(t)}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="segmented" role="group" aria-label="View">
              <button aria-pressed={view === 'grid'} onClick={() => setView('grid')}><LayoutGrid /> Cards</button>
              <button aria-pressed={view === 'list'} onClick={() => setView('list')}><List /> List</button>
            </div>
          </div>

          <Async state={res}>{() => (<>
          {q && <p className="officers-found">{list.length} {list.length === 1 ? 'officer' : 'officers'} found for “{q}” <button className="link-btn" onClick={() => setQ('')}>Clear</button></p>}

          {head && view === 'grid' && (
            <article className="head-judge">
              <div className="head-judge__frame"><OfficerPhoto o={head} className="head-judge__photo" /></div>
              <div className="head-judge__body">
                <div className="head-judge__title">
                  <span className="head-judge__eyebrow">Head of the District Judiciary</span>
                  <h2>Hon'ble {head.name}</h2>
                  <p>{head.designation}, SAS Nagar</p>
                </div>
                <div className="head-judge__meta">
                  {head.room && <span><Gavel /> Court Room {head.room}</span>}
                  {head.location && <span><MapPin /> {head.location}</span>}
                </div>
                <LeaveChips periods={leaveOf.get(head.id)} className="head-judge__leaves" />
              </div>
            </article>
          )}

          {sections.map((s) => (
            <section key={s.station} className="station-sec">
              <header className="station-sec__head">
                <div>
                  <h2>{s.station}</h2>
                  {stationInfo[s.station] && <span>{stationInfo[s.station]}</span>}
                </div>
                <span className="station-sec__n">{s.officers.length + (head && head.station === s.station ? 1 : 0)} officers</span>
              </header>
              {view === 'grid' ? (
                <div className="jcard-grid">
                  {s.officers.map((o) => <OfficerCard key={o.id} o={o} onLeave={leaveNow.has(o.id)} leave={leaveOf.get(o.id)} />)}
                </div>
              ) : (
                <div className="card table-wrap">
                  <table className="table table--stack officer-table">
                    <thead><tr><th>Profile Picture</th><th>Name</th><th>Designation</th><th>Room Number</th><th>Location</th></tr></thead>
                    <tbody>
                      {(head && head.station === s.station ? [head, ...s.officers] : s.officers).map((o) => (
                        <tr key={o.id}>
                          <td data-label=""><OfficerPhoto o={o} /></td>
                          <td data-label="Name" className="strong">{o.name}<span className="sub">{o.group}</span></td>
                          <td data-label="Designation">{o.designation}</td>
                          <td data-label="Room" className="mono">{o.room || '—'}</td>
                          <td data-label="Location">{o.location || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}
          {!list.length && (allOfficers.length
            ? <div className="officers-empty"><Search /><p>No judicial officer matches{q ? ` “${q}”` : ' this station'}.</p><button className="btn" onClick={() => { setQ(''); setStation('All'); }}>Show all officers</button></div>
            : <div className="officers-empty"><Gavel /><p>The list of judicial officers has not been published yet.</p></div>)}
          </>)}</Async>

          <p className="officers-source"><Info /><span>As published on the <a href={officersSource} target="_blank" rel="noreferrer">District Court website</a>{officersUpdated ? <> — list as on {fmtDate(officersUpdated)}</> : null}. Updated by the Bar office after every transfer order.</span></p>
        </div>
      </section>
    </>
  );
}

export function LokAdalat() {
  const res = useApi('/lok-adalat');
  const lokAdalat = [...(res.data ?? [])].sort((a, b) => a.date.localeCompare(b.date));
  const next = lokAdalat.find((l) => daysFrom(l.date) >= 0);
  const year = (next?.date ?? lokAdalat[lokAdalat.length - 1]?.date ?? String(new Date().getFullYear())).slice(0, 4);
  return (
    <>
      <PageHero crumbs={crumbs('National Lok Adalat')} eyebrow="Legal services" title={`National Lok Adalat ${year}`}
        lede="Held on the second Saturday of March, May, September and December under the Legal Services Authorities Act, 1987." photo="/images/gallery/lok-adalat.webp" />
      <section className="section--tight">
        <div className="wrap lok-layout">
          <div className="grid">
            {next && (
              <div className="card sub-card jaali-bg">
                <div className="card__pad">
                  <div className="muted" style={{ fontSize: 'var(--fs-xs)', textTransform: 'uppercase', letterSpacing: '0.12em', fontWeight: 600 }}>Next National Lok Adalat</div>
                  <h3 style={{ margin: '8px 0 4px', fontSize: 'var(--fs-2xl)' }}>{fmtDate(next.date)}</h3>
                  <p className="muted" style={{ margin: 0 }}>{fmtDay(next.date)} · {next.no} Lok Adalat of {next.date.slice(0, 4)} · {relative(next.date)}</p>
                </div>
              </div>
            )}
            <div className="card">
              <div className="card__head"><h3>Schedule {year}</h3><span className="muted">NALSA</span></div>
              <Async state={res}>{() => (lokAdalat.length === 0 ? <div className="empty"><CalendarDays /><p>The Lok Adalat schedule has not been published yet.</p></div> : (
              <div className="table-wrap">
                <table className="table table--stack lok-table">
                  <thead><tr><th>Sr. no.</th><th>Lok Adalat</th><th>Date</th><th>Status</th></tr></thead>
                  <tbody>
                    {lokAdalat.map((l, i) => (
                      <tr key={l.id}>
                        <td data-label="Sr. no." className="mono">{i + 1}.</td>
                        <td data-label="Lok Adalat" className="strong">{l.no} National Lok Adalat</td>
                        <td data-label="Date" className="mono">{fmtDate(l.date)} ({fmtDay(l.date)})</td>
                        <td data-label="Status">{daysFrom(l.date) < 0 ? <span className="badge badge--ink">Held</span> : l === next ? <span className="badge badge--ok">Next</span> : <span className="badge badge--info">Scheduled</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              ))}</Async>
            </div>
          </div>
          <div className="grid">
            <div className="card card__pad">
              <h3><Scale size={20} style={{ display: 'inline', verticalAlign: -3, marginRight: 8, color: 'var(--sandstone)' }} />Cases that can be referred</h3>
              <ul className="check-list">
                {['Cheque bounce (NI Act s.138)', 'Motor accident claims', 'Bank recovery & loan disputes', 'Matrimonial disputes (except divorce)', 'Labour & wage disputes', 'Electricity & water bills', 'Compoundable criminal cases', 'Civil, rent & land disputes'].map((x) => <li key={x}><CheckCircle2 />{x}</li>)}
              </ul>
            </div>
            <div className="card card__pad">
              <h3>How to refer a case</h3>
              <ol className="rule-points lok-steps">
                <li><span className="mono">1</span>Move an application before the court where the case is pending, or approach the DLSA for a pre-litigation matter.</li>
                <li><span className="mono">2</span>The court refers the case to the Lok Adalat bench; both parties receive a notice.</li>
                <li><span className="mono">3</span>An award passed on settlement is final — no appeal lies, and court fee paid is refunded.</li>
              </ol>
              <p className="muted" style={{ fontSize: 'var(--fs-sm)', margin: '12px 0 0' }}><Phone size={14} style={{ display: 'inline', verticalAlign: -2 }} /> District Legal Services Authority, SAS Nagar — DLSA Block, Judicial Courts Complex.</p>
            </div>
          </div>
        </div>
        <div className="wrap"><p className="sample-note"><CalendarDays size={13} style={{ display: 'inline', verticalAlign: -2 }} /> Dates as notified by NALSA for {year}. Confirm with the DLSA, SAS Nagar for any local change.</p></div>
      </section>
    </>
  );
}
