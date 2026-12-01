import { useState } from 'react';
import { ArrowUpRight, CalendarDays, CheckCircle2, Gavel, Info, LayoutGrid, List, MapPin, Phone, Scale, Search } from 'lucide-react';
import { lokAdalat } from '../../data/association';
import { allOfficers, judicialOfficers, officersSource, officersUpdated, stationOf } from '../../data/judicialOfficers';
import { judgeLeaves, leaveToday } from '../../data/admin';
import { links } from '../../config/site';
import { daysFrom, fmtDate, fmtDay, iso, relative, today } from '../../lib/dates';
import { PageHero } from '../../components/ui';

const crumbs = (label) => [{ label: 'Legal Resources', to: '/resources' }, { label }];

const STATIONS = ['All', 'SAS Nagar', 'Dera Bassi', 'Kharar'];
const STATION_INFO = {
  'SAS Nagar': 'Judicial Courts Complex, Sector 76',
  'Dera Bassi': 'Sub-Divisional Courts, Dera Bassi',
  Kharar: 'Sub-Divisional Courts, Kharar',
};
const HEAD_GROUP = 'District and Sessions Judge';

// Court label on a card — shown only when it adds something to the designation.
const courtLabel = (o) => {
  const g = o.group.replace(/,?\s*SAS Nagar\s*(\(Punjab\))?$/i, '').replace(/^Sub Division,\s*/, '').trim();
  const d = o.designation.toLowerCase();
  if (o.station !== 'SAS Nagar') return null;
  if (d.startsWith(g.toLowerCase().replace(/s$/, '').slice(0, 18))) return null;
  return g;
};
const shortLoc = (o) => o.location.replace(/,\s*(SAS Nagar|Dera Bassi)$/i, '').replace(/^Kharar$/, 'Kharar courts');

function OfficerPhoto({ o, className = 'officer__photo' }) {
  return o.photo
    ? <img className={className} src={o.photo} alt={o.name} loading="lazy" width="108" height="135" />
    : <span className={`${className} officer__photo--none`} aria-label="No photo" />;
}

function OfficerCard({ o, onLeave }) {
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
        {onLeave && <span className="jcard__leave">On leave today</span>}
      </div>
    </article>
  );
}

export function Judges() {
  const [station, setStation] = useState('All');
  const [q, setQ] = useState('');
  const [view, setView] = useState('grid');
  const leaveNow = new Set(judgeLeaves.filter(leaveToday).map((l) => l.officer));
  const match = (o) => !q || `${o.name} ${o.designation} ${o.group} ${o.room} ${o.location}`.toLowerCase().includes(q.toLowerCase());
  const list = allOfficers.filter((o) => (station === 'All' || o.station === station) && match(o));
  const head = !q && list.find((o) => o.group === HEAD_GROUP);
  const sections = STATIONS.slice(1)
    .map((s) => ({ station: s, officers: list.filter((o) => o.station === s && o !== head) }))
    .filter((s) => s.officers.length);
  const count = (s) => allOfficers.filter((o) => s === 'All' || o.station === s).length;

  return (
    <>
      <PageHero crumbs={[{ label: 'List of Judicial Officers' }]} eyebrow="District Courts, SAS Nagar" title="List of Judicial Officers"
        lede="Judicial officers posted at the Judicial Courts Complex, Sector 76, and at the sub-divisional courts of Dera Bassi and Kharar."
        photo="/images/courts-complex-side.webp"
        aside={<a className="btn btn--light" href={officersSource} target="_blank" rel="noreferrer">District Court website <ArrowUpRight /></a>} />

      <div className="officers-band">
        <div className="wrap officers-band__inner">
          <div><b>{allOfficers.length}</b><span>Judicial officers</span></div>
          <div><b>{judicialOfficers.length}</b><span>Courts &amp; categories</span></div>
          <div><b>3</b><span>Court stations</span></div>
        </div>
      </div>

      <section className="section--tight">
        <div className="wrap">
          <div className="officers-bar">
            <div className="input-icon officers-bar__search"><Search /><input className="input" type="search" placeholder="Search by name, court, room or location…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search judicial officers" /></div>
            <div className="station-tabs" role="group" aria-label="Court station">
              {STATIONS.map((t) => (
                <button key={t} aria-pressed={station === t} onClick={() => setStation(t)}>
                  <span>{t}</span><span className="station-tabs__n">{count(t)}</span>
                </button>
              ))}
            </div>
            <div className="segmented" role="group" aria-label="View">
              <button aria-pressed={view === 'grid'} onClick={() => setView('grid')}><LayoutGrid /> Cards</button>
              <button aria-pressed={view === 'list'} onClick={() => setView('list')}><List /> List</button>
            </div>
          </div>

          {q && <p className="officers-found">{list.length} {list.length === 1 ? 'officer' : 'officers'} found for “{q}” <button className="link-btn" onClick={() => setQ('')}>Clear</button></p>}

          {head && view === 'grid' && (
            <article className="head-judge">
              <div className="head-judge__frame"><OfficerPhoto o={head} className="head-judge__photo" /></div>
              <div className="head-judge__body">
                <span className="head-judge__eyebrow">Head of the District Judiciary</span>
                <h2>Hon'ble {head.name}</h2>
                <p>{head.designation}, SAS Nagar</p>
                <div className="head-judge__meta">
                  <span><Gavel /> Court Room {head.room}</span>
                  <span><MapPin /> {head.location}</span>
                </div>
              </div>
            </article>
          )}

          {sections.map((s) => (
            <section key={s.station} className="station-sec">
              <header className="station-sec__head">
                <div>
                  <h2>{s.station}</h2>
                  <span>{STATION_INFO[s.station]}</span>
                </div>
                <span className="station-sec__n">{s.officers.length + (head && head.station === s.station ? 1 : 0)} officers</span>
              </header>
              {view === 'grid' ? (
                <div className="jcard-grid">
                  {s.officers.map((o) => <OfficerCard key={o.id} o={o} onLeave={leaveNow.has(o.id)} />)}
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
                          <td data-label="Location">{o.location}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}
          {!list.length && <div className="officers-empty"><Search /><p>No judicial officer matches “{q}”.</p><button className="btn" onClick={() => { setQ(''); setStation('All'); }}>Show all officers</button></div>}

          <p className="officers-source"><Info /> As published on the <a href={officersSource} target="_blank" rel="noreferrer">District Court website</a> — list as on {fmtDate(officersUpdated)}. Updated by the Bar office after every transfer order.</p>
        </div>
      </section>
    </>
  );
}

export function LokAdalat() {
  const next = lokAdalat.find((l) => daysFrom(l.date) >= 0);
  return (
    <>
      <PageHero crumbs={crumbs('National Lok Adalat')} eyebrow="Legal services" title="National Lok Adalat 2026"
        lede="Held on the second Saturday of March, May, September and December under the Legal Services Authorities Act, 1987." photo="/images/gallery/lok-adalat.webp" />
      <section className="section--tight">
        <div className="wrap lok-layout">
          <div className="grid">
            {next && (
              <div className="card sub-card jaali-bg">
                <div className="card__pad">
                  <div className="muted" style={{ fontSize: 'var(--fs-xs)', textTransform: 'uppercase', letterSpacing: '0.12em', fontWeight: 600 }}>Next National Lok Adalat</div>
                  <h3 style={{ margin: '8px 0 4px', fontSize: 'var(--fs-2xl)' }}>{fmtDate(next.date)}</h3>
                  <p className="muted" style={{ margin: 0 }}>{fmtDay(next.date)} · {next.no} Lok Adalat of 2026 · {relative(next.date)}</p>
                </div>
              </div>
            )}
            <div className="card">
              <div className="card__head"><h3>Schedule 2026</h3><span className="muted">NALSA</span></div>
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Sr. no.</th><th>Lok Adalat</th><th>Date</th><th>Status</th></tr></thead>
                  <tbody>
                    {lokAdalat.map((l, i) => (
                      <tr key={l.date}>
                        <td className="mono">{i + 1}.</td>
                        <td className="strong">{l.no} National Lok Adalat</td>
                        <td className="mono">{fmtDate(l.date)} ({fmtDay(l.date)})</td>
                        <td>{daysFrom(l.date) < 0 ? <span className="badge badge--ink">Held</span> : l === next ? <span className="badge badge--ok">Next</span> : <span className="badge badge--info">Scheduled</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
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
              <ol className="rule-points" style={{ padding: 0 }}>
                <li><span className="mono">1</span>Move an application before the court where the case is pending, or approach the DLSA for a pre-litigation matter.</li>
                <li><span className="mono">2</span>The court refers the case to the Lok Adalat bench; both parties receive a notice.</li>
                <li><span className="mono">3</span>An award passed on settlement is final — no appeal lies, and court fee paid is refunded.</li>
              </ol>
              <p className="muted" style={{ fontSize: 'var(--fs-sm)', margin: '12px 0 0' }}><Phone size={14} style={{ display: 'inline', verticalAlign: -2 }} /> District Legal Services Authority, SAS Nagar — DLSA Block, Judicial Courts Complex.</p>
            </div>
          </div>
        </div>
        <div className="wrap"><p className="sample-note"><CalendarDays size={13} style={{ display: 'inline', verticalAlign: -2 }} /> Dates as notified by NALSA for 2026. Confirm with the DLSA, SAS Nagar for any local change.</p></div>
      </section>
    </>
  );
}
