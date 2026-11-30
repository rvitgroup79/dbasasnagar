import { useState } from 'react';
import { ArrowUpRight, CalendarDays, CheckCircle2, Gavel, Info, MapPin, Phone, Scale } from 'lucide-react';
import { judges, lokAdalat } from '../../data/association';
import { links } from '../../config/site';
import { daysFrom, fmtDate, fmtDay, relative } from '../../lib/dates';
import { PageHero } from '../../components/ui';

const crumbs = (label) => [{ label: 'Legal Resources', to: '/resources' }, { label }];

export function Judges() {
  const types = ['All', ...new Set(judges.map((j) => j.type))];
  const [type, setType] = useState('All');
  const list = judges.filter((j) => type === 'All' || j.type === type);
  return (
    <>
      <PageHero crumbs={crumbs("Hon'ble Judges")} eyebrow="Courts at SAS Nagar" title="Hon'ble Judges"
        lede="Courts functioning at the Judicial Courts Complex, Sector 76, with their court rooms." photo="/images/courts-complex-side.webp"
        aside={<a className="btn btn--light" href={links.districtCourt.href} target="_blank" rel="noreferrer">District Court website <ArrowUpRight /></a>} />
      <section className="section--tight">
        <div className="wrap">
          <div className="toolbar" style={{ marginBottom: 20 }}>
            {types.map((t) => <button key={t} className="chip" aria-pressed={type === t} onClick={() => setType(t)}>{t}</button>)}
          </div>
          <div className="judge-grid">
            {list.map((j) => (
              <div key={j.id} className="card judge">
                <span className="judge__icon"><Gavel /></span>
                <div>
                  <span className="bearer__role">{j.type}</span>
                  <strong>{j.court}</strong>
                  <span className="judge__name">Hon'ble {j.name}</span>
                  <span className="judge__room"><MapPin /> Court Room {j.room}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="note note--info" style={{ marginTop: 24 }}>
            <Info /><span>Names of the Presiding Officers are updated by the Bar office after every transfer order of the Hon'ble High Court. For the official list see the District Court website.</span>
          </div>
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
