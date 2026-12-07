import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, ArrowRight, CalendarDays, MapPin, Share2 } from 'lucide-react';
import { useApi } from '../../lib/api';
import { fmtDate, parse } from '../../lib/dates';
import { Async, ErrorState, Loading, PageHero, useToast } from '../../components/ui';
import NotFound from './NotFound';
import NewsTabs from '../../components/NewsTabs';

const FALLBACK_COVER = '/images/courts-complex-front-900.webp';

function DateBlock({ date }) {
  const d = parse(date);
  return (
    <span className="event-date">
      <b>{d.getDate()}</b>
      <span>{d.toLocaleString('en-IN', { month: 'short' })} {d.getFullYear()}</span>
    </span>
  );
}

export function EventsList() {
  const [tab, setTab] = useState('all');
  const res = useApi('/events');
  const events = res.data ?? [];
  // API returns newest first; "upcoming" is worked out by the server (IST).
  const upcoming = events.filter((e) => e.upcoming).reverse();
  const past = events.filter((e) => !e.upcoming);
  const kinds = ['all', ...new Set(past.map((e) => e.kind).filter(Boolean))];
  const pastList = past.filter((e) => tab === 'all' || e.kind === tab);

  return (
    <>
      <PageHero crumbs={[{ label: 'Notices & News', to: '/notices' }, { label: 'News & Events' }]} eyebrow="Notices & News" title="News & Events"
        lede="Meetings, lectures, celebrations and welfare activities of the Association." />
      <NewsTabs />
      <section className="section--tight">
        <div className="wrap">
          <Async state={res}>{() => (<>
          {upcoming.length > 0 && (
            <>
              <h2 className="h-sub">Coming up</h2>
              <div className="event-upcoming">
                {upcoming.map((e) => (
                  <Link key={e.id} to={`/events/${e.id}`} className="card event-up">
                    <DateBlock date={e.date} />
                    <span className="event-up__body">
                      {e.kind && <span className="badge badge--sandstone badge--plain">{e.kind}</span>}
                      <strong>{e.title}</strong>
                      {e.place && <span className="muted"><MapPin size={13} style={{ display: 'inline', verticalAlign: -2 }} /> {e.place}</span>}
                    </span>
                    <ArrowRight className="task__go" />
                  </Link>
                ))}
              </div>
            </>
          )}

          <div className="section-head events-head" style={{ marginTop: 48, marginBottom: 20 }}>
            <h2 className="h-sub" style={{ margin: 0 }}>Past events</h2>
            <div className="toolbar">{kinds.map((k) => <button key={k} className="chip" aria-pressed={tab === k} onClick={() => setTab(k)}>{k === 'all' ? 'All' : k}</button>)}</div>
          </div>
          <div className="event-grid">
            {pastList.map((e) => (
              <Link key={e.id} to={`/events/${e.id}`} className="card event-card">
                <img src={e.cover || FALLBACK_COVER} alt="" loading="lazy" />
                <div className="event-card__body">
                  <span className="event-card__meta"><CalendarDays size={13} /> {fmtDate(e.date)}{e.kind ? ` · ${e.kind}` : ''}</span>
                  <h3>{e.title}</h3>
                  <p>{e.summary}</p>
                  <span className="link-arrow">Read more <ArrowRight /></span>
                </div>
              </Link>
            ))}
          </div>
          {pastList.length === 0 && <div className="card empty"><CalendarDays /><p>No past events to show yet.</p></div>}
          </>)}</Async>
        </div>
      </section>
    </>
  );
}

export function EventDetail() {
  const { id } = useParams();
  const toast = useToast();
  const res = useApi(`/events/${encodeURIComponent(id)}`, { keepPrevious: false });
  const all = useApi('/events?when=past');
  const e = res.data;
  if (res.error?.status === 404) return <NotFound />;
  if (res.error && !e) return <section className="section"><div className="wrap"><ErrorState error={res.error} onRetry={res.reload} /></div></section>;
  if (!e) return <section className="section"><div className="wrap"><Loading label="Loading…" /></div></section>;
  const others = (all.data ?? []).filter((x) => x.id !== id).slice(0, 3);
  const share = () => {
    const url = window.location.href;
    if (navigator.share) navigator.share({ title: e.title, url }).catch(() => {});
    else if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast('Link copied — paste it in WhatsApp to share.'), () => toast.error('Could not copy the link.'));
    else toast.error('Sharing is not supported in this browser.');
  };

  return (
    <>
      <section className="event-hero">
        <img src={e.cover || FALLBACK_COVER} alt="" />
        <div className="event-hero__shade" />
        <div className="wrap event-hero__inner">
          <Link to="/events" className="crumbs" style={{ color: '#fff' }}><ArrowLeft size={14} /> All news & events</Link>
          {e.kind && <span className="badge badge--sandstone badge--plain">{e.kind}</span>}
          <h1>{e.title}</h1>
          {/* Date and place each stay whole: on a narrow phone the place moves to its own line */}
          <p><span><CalendarDays size={16} /> {fmtDate(e.date)}</span>{e.place && <span><MapPin size={16} /> {e.place}</span>}</p>
        </div>
      </section>
      <section className="section event-body">
        <div className="wrap about-grid">
          <article className="prose">
            {e.summary && <p className="prose__lead">{e.summary}</p>}
            {(e.body ?? []).map((p, i) => <p key={i}>{p}</p>)}
            <div className="form-actions event-actions" style={{ marginTop: 28 }}>
              <button className="btn" onClick={share}><Share2 /> Share</button>
              <Link to="/gallery" className="btn btn--ghost">Photo gallery</Link>
            </div>
          </article>
          {others.length > 0 && <aside className="card">
            <div className="card__head"><h3>More news & events</h3></div>
            <div className="card__pad" style={{ display: 'grid', gap: 16 }}>
              {others.map((o) => (
                <Link key={o.id} to={`/events/${o.id}`} className="event-mini">
                  <img src={o.cover || FALLBACK_COVER} alt="" loading="lazy" />
                  <span><strong>{o.title}</strong><span className="muted">{fmtDate(o.date)}</span></span>
                </Link>
              ))}
            </div>
          </aside>}
        </div>
      </section>
    </>
  );
}
