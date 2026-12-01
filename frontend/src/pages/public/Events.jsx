import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, ArrowRight, CalendarDays, MapPin, Share2 } from 'lucide-react';
import { events } from '../../data/association';
import { daysFrom, fmtDate, parse } from '../../lib/dates';
import { PageHero, useToast } from '../../components/ui';
import NotFound from './NotFound';
import NewsTabs from '../../components/NewsTabs';

const sorted = [...events].sort((a, b) => b.date.localeCompare(a.date));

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
  const upcoming = sorted.filter((e) => daysFrom(e.date) >= 0).reverse();
  const past = sorted.filter((e) => daysFrom(e.date) < 0);
  const kinds = ['all', ...new Set(events.map((e) => e.kind))];
  const pastList = past.filter((e) => tab === 'all' || e.kind === tab);

  return (
    <>
      <PageHero crumbs={[{ label: 'Notices & News', to: '/notices' }, { label: 'News & Events' }]} eyebrow="Notices & News" title="News & Events"
        lede="Meetings, lectures, celebrations and welfare activities of the Association." />
      <NewsTabs />
      <section className="section--tight">
        <div className="wrap">
          {upcoming.length > 0 && (
            <>
              <h2 className="h-sub">Coming up</h2>
              <div className="event-upcoming">
                {upcoming.map((e) => (
                  <Link key={e.id} to={`/events/${e.id}`} className="card event-up">
                    <DateBlock date={e.date} />
                    <span>
                      <span className="badge badge--sandstone badge--plain">{e.kind}</span>
                      <strong>{e.title}</strong>
                      <span className="muted"><MapPin size={13} style={{ display: 'inline', verticalAlign: -2 }} /> {e.place}</span>
                    </span>
                    <ArrowRight className="task__go" />
                  </Link>
                ))}
              </div>
            </>
          )}

          <div className="section-head" style={{ marginTop: 48, marginBottom: 20 }}>
            <h2 className="h-sub" style={{ margin: 0 }}>Past events</h2>
            <div className="toolbar">{kinds.map((k) => <button key={k} className="chip" aria-pressed={tab === k} onClick={() => setTab(k)}>{k === 'all' ? 'All' : k}</button>)}</div>
          </div>
          <div className="event-grid">
            {pastList.map((e) => (
              <Link key={e.id} to={`/events/${e.id}`} className="card event-card">
                <img src={e.cover} alt="" loading="lazy" />
                <div className="event-card__body">
                  <span className="event-card__meta"><CalendarDays size={13} /> {fmtDate(e.date)} · {e.kind}</span>
                  <h3>{e.title}</h3>
                  <p>{e.summary}</p>
                  <span className="link-arrow">Read more <ArrowRight /></span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export function EventDetail() {
  const { id } = useParams();
  const toast = useToast();
  const e = events.find((x) => x.id === id);
  if (!e) return <NotFound />;
  const others = sorted.filter((x) => x.id !== id).slice(0, 3);
  const share = () => {
    const url = window.location.href;
    if (navigator.share) navigator.share({ title: e.title, url }).catch(() => {});
    else navigator.clipboard?.writeText(url).then(() => toast('Link copied — paste it in WhatsApp to share.'));
  };

  return (
    <>
      <section className="event-hero">
        <img src={e.cover} alt="" />
        <div className="event-hero__shade" />
        <div className="wrap event-hero__inner">
          <Link to="/events" className="crumbs" style={{ color: '#fff' }}><ArrowLeft size={14} /> All news & events</Link>
          <span className="badge badge--sandstone badge--plain">{e.kind}</span>
          <h1>{e.title}</h1>
          <p><CalendarDays size={16} /> {fmtDate(e.date)} &nbsp;·&nbsp; <MapPin size={16} /> {e.place}</p>
        </div>
      </section>
      <section className="section">
        <div className="wrap about-grid">
          <article className="prose">
            <p className="prose__lead">{e.summary}</p>
            {e.body.map((p) => <p key={p.slice(0, 20)}>{p}</p>)}
            <div className="form-actions" style={{ marginTop: 28 }}>
              <button className="btn" onClick={share}><Share2 /> Share</button>
              <Link to="/gallery" className="btn btn--ghost">Photo gallery</Link>
            </div>
          </article>
          <aside className="card">
            <div className="card__head"><h3>More news & events</h3></div>
            <div className="card__pad" style={{ display: 'grid', gap: 16 }}>
              {others.map((o) => (
                <Link key={o.id} to={`/events/${o.id}`} className="event-mini">
                  <img src={o.cover} alt="" loading="lazy" />
                  <span><strong>{o.title}</strong><span className="muted">{fmtDate(o.date)}</span></span>
                </Link>
              ))}
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
