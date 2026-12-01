import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { ArrowLeft, Download, FileText, MessageCircle, Printer, Search } from 'lucide-react';
import { notices } from '../../data/misc';
import { daysFrom, fmtDate, parse } from '../../lib/dates';
import { PageHero } from '../../components/ui';
import { site } from '../../config/site';
import NotFound from './NotFound';
import NewsTabs from '../../components/NewsTabs';

export default function Notices() {
  const tags = ['All', ...new Set(notices.map((n) => n.tag))];
  const [params, setParams] = useSearchParams();
  const tag = tags.includes(params.get('tag')) ? params.get('tag') : 'All';
  const setTag = (t) => setParams(t === 'All' ? {} : { tag: t }, { replace: true });
  const [q, setQ] = useState('');
  const list = notices.filter((n) => (tag === 'All' || n.tag === tag) && (!q || `${n.no} ${n.title} ${n.body}`.toLowerCase().includes(q.toLowerCase())));

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Notices & News' }]}
        eyebrow="DBA notifications"
        title="Notices & Circulars"
        lede="Numbered notifications issued by the Bar office. Registered members also receive these on WhatsApp."
        aside={<span className="badge badge--plain" style={{ background: 'rgba(255,255,255,0.08)', color: '#C9CED4', padding: '8px 14px' }}><MessageCircle size={14} /> WhatsApp updates from {site.whatsapp}</span>}
      />
      <NewsTabs />
      <section className="section--tight">
        <div className="wrap">
          <div className="toolbar" style={{ marginBottom: 24 }}>
            <div className="input-icon grow" style={{ maxWidth: 360 }}><Search /><input className="input" placeholder="Search by number or subject" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search notices" /></div>
            {tags.map((t) => <button key={t} className="chip" aria-pressed={tag === t} onClick={() => setTag(t)}>{t}</button>)}
          </div>
          <div className="card">
            <div className="table-wrap">
              <table className="table table--stack notice-table">
                <thead><tr><th>Notification no.</th><th>Date</th><th>Subject</th><th>Category</th><th className="right">PDF</th></tr></thead>
                <tbody>
                  {list.map((n) => (
                    <tr key={n.id}>
                      <td data-label="No." className="mono strong">{n.no}</td>
                      <td data-label="Date" className="mono">{fmtDate(n.date)}</td>
                      <td data-label=""><Link to={`/notices/${n.id}`} className="row-link">{n.title}</Link>{daysFrom(n.date) > -7 && <em className="new">NEW</em>}<span className="sub">{n.body.slice(0, 90)}…</span></td>
                      <td data-label="Category"><span className="badge badge--sandstone badge--plain">{n.tag}</span></td>
                      <td data-label="PDF" className="right"><a className="btn btn--ghost btn--sm" href="/forms/sample-form.pdf" download={`${n.no.replaceAll('/', '-')}.pdf`}><Download /> PDF</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {list.length === 0 && <div className="empty"><Search /><p>No notice matches your search.</p></div>}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

export function NoticeDetail() {
  const { id } = useParams();
  const n = notices.find((x) => x.id === id);
  if (!n) return <NotFound />;
  const d = parse(n.date);
  return (
    <>
      <PageHero crumbs={[{ label: 'Notices', to: '/notices' }, { label: n.no }]} eyebrow={`Notification no. ${n.no}`} title={n.title} />
      <section className="section">
        <div className="wrap" style={{ maxWidth: 860 }}>
          <Link to="/notices" className="link-arrow" style={{ marginBottom: 20, color: 'var(--muted)' }}><ArrowLeft /> All notices</Link>
          <article className="letter notice-letter">
            <header className="notice-letter__head">
              <img src="/logo.svg" alt="" width="72" height="72" />
              <div>
                <strong>District Bar Association, S.A.S. Nagar (Mohali)</strong>
                <span>Bar Room, Judicial Courts Complex, Sector 76, SAS Nagar</span>
              </div>
            </header>
            <div className="notice-letter__meta"><span>No. <b className="mono">{n.no}</b></span><span>Dated: <b className="mono">{d.toLocaleDateString('en-IN')}</b></span></div>
            <h2>NOTICE</h2>
            <p><strong>Subject: {n.title}</strong></p>
            <p>{n.body}</p>
            <p>All members are requested to take note.</p>
            <div className="letter__sign" style={{ textAlign: 'right' }}>
              <strong>Secretary</strong>
              <span>District Bar Association, SAS Nagar</span>
            </div>
          </article>
          <div className="form-actions" style={{ marginTop: 20 }}>
            <a className="btn btn--primary" href="/forms/sample-form.pdf" download={`${n.no.replaceAll('/', '-')}.pdf`}><FileText /> Download PDF</a>
            <button className="btn" onClick={() => window.print()}><Printer /> Print</button>
          </div>
        </div>
      </section>
    </>
  );
}
