import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { ArrowLeft, Download, Eye, FileText, Loader2, MessageCircle, Printer, Search } from 'lucide-react';
import { NOTICE_TAGS } from '../../config/constants';
import { qs, useApi } from '../../lib/api';
import { daysFrom, fmtDate, parse } from '../../lib/dates';
import { ErrorState, Loading, PageHero } from '../../components/ui';
import { useOffice } from '../../lib/office';
import NotFound from './NotFound';
import NewsTabs from '../../components/NewsTabs';

export default function Notices() {
  const { whatsapp } = useOffice();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => setDq(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);
  const res = useApi(`/notices${qs({ tag: NOTICE_TAGS.includes(params.get('tag')) ? params.get('tag') : '', q: dq, page })}`);
  const tags = ['All', ...(res.data?.tags ?? NOTICE_TAGS)];
  const tag = tags.includes(params.get('tag')) ? params.get('tag') : 'All';
  const setTag = (t) => setParams(t === 'All' ? {} : { tag: t }, { replace: true });
  useEffect(() => { setPage(1); }, [tag, dq]);
  const data = res.data;
  const list = data?.items ?? [];
  const pages = data?.pages ?? 1;
  const go = (p) => { setPage(p); window.scrollTo({ top: 300 }); };

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Notices & News' }]}
        eyebrow="DBA notifications"
        title="Notices & Circulars"
        lede="Numbered notifications issued by the Bar office. Registered members also receive these on WhatsApp."
        aside={whatsapp ? <span className="badge badge--plain" style={{ background: 'rgba(255,255,255,0.08)', color: '#C9CED4', padding: '8px 14px' }}><MessageCircle size={14} /> WhatsApp updates from {whatsapp}</span> : undefined}
      />
      <NewsTabs />
      <section className="section--tight">
        <div className="wrap">
          <div className="toolbar" style={{ marginBottom: 24 }}>
            <div className="input-icon grow" style={{ maxWidth: 360 }}><Search /><input className="input" placeholder="Search by number or subject" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search notices" /></div>
            {tags.map((t) => <button key={t} className="chip" aria-pressed={tag === t} onClick={() => setTag(t)}>{t}</button>)}
            {res.loading && data && <Loader2 className="spin" size={16} aria-label="Updating" />}
          </div>
          {res.error && !data ? <ErrorState error={res.error} onRetry={res.reload} /> : !data ? <Loading label="Loading notices…" /> : (
          <div className="card">
            <div className="table-wrap">
              <table className="table table--stack notice-table">
                <thead><tr><th>Notification no.</th><th>Date</th><th>Subject</th><th>Category</th><th className="right">PDF</th></tr></thead>
                <tbody>
                  {list.map((n) => (
                    <tr key={n.id}>
                      <td data-label="No." className="mono strong">{n.no}</td>
                      <td data-label="Date" className="mono">{fmtDate(n.date)}</td>
                      <td data-label=""><Link to={`/notices/${n.id}`} className="row-link">{n.title}</Link>{daysFrom(n.date) > -7 && <em className="new">NEW</em>}<span className="sub">{n.body.length > 90 ? `${n.body.slice(0, 90)}…` : n.body}</span></td>
                      <td data-label="Category"><span className="badge badge--sandstone badge--plain">{n.tag}</span></td>
                      <td data-label="PDF" className="right">{n.attachment
                        ? <a className="btn btn--ghost btn--sm" href={n.attachment} download={`${n.no.replaceAll('/', '-')}.pdf`}><Download /> PDF</a>
                        : <Link className="btn btn--ghost btn--sm" to={`/notices/${n.id}`}><Eye /> View</Link>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {list.length === 0 && <div className="empty"><Search /><p>{dq || tag !== 'All' ? 'No notice matches your search.' : 'No notices have been published yet.'}</p></div>}
            </div>
          </div>
          )}
          {pages > 1 && (
            <nav className="pager" aria-label="Pages">
              <button className="btn btn--sm" disabled={page <= 1} onClick={() => go(page - 1)}>« Previous</button>
              <span className="muted">Page {page} of {pages}</span>
              <button className="btn btn--sm" disabled={page >= pages} onClick={() => go(page + 1)}>Next »</button>
            </nav>
          )}
        </div>
      </section>
    </>
  );
}

export function NoticeDetail() {
  const { id } = useParams();
  const res = useApi(`/notices/${encodeURIComponent(id)}`, { keepPrevious: false });
  const n = res.data;
  if (res.error?.status === 404) return <NotFound />;
  if (res.error && !n) return <section className="section"><div className="wrap"><ErrorState error={res.error} onRetry={res.reload} /></div></section>;
  if (!n) return <section className="section"><div className="wrap"><Loading label="Loading notice…" /></div></section>;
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
            {n.attachment && <a className="btn btn--primary" href={n.attachment} download={`${n.no.replaceAll('/', '-')}.pdf`}><FileText /> Download PDF</a>}
            <button className="btn" onClick={() => window.print()}><Printer /> Print</button>
          </div>
        </div>
      </section>
    </>
  );
}
