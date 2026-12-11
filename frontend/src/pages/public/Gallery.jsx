import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, ChevronLeft, ChevronRight, Images, X } from 'lucide-react';
import { useApi } from '../../lib/api';
import { fmtDate } from '../../lib/dates';
import { Async, ErrorState, Loading, PageHero } from '../../components/ui';
import NotFound from './NotFound';

export function GalleryAlbums() {
  const res = useApi('/gallery');
  return (
    <>
      <PageHero crumbs={[{ label: 'Gallery' }]} eyebrow="Photo Gallery" title="Glimpses of the Bar"
        lede="Albums of Association events and the Judicial Courts Complex. Open an album to see all its photos." />
      <section className="section--tight">
        <div className="wrap">
          <Async state={res}>{(albums) => (albums.length === 0 ? <div className="card empty"><Images /><p>No albums have been published yet.</p></div> : (
          <div className="album-grid">
            {albums.map((a, i) => (
              <Link key={a.id} to={`/gallery/${a.id}`} className={`album${i === 0 ? ' album--wide' : ''}`}>
                {a.cover ? <img src={a.cover} alt="" loading="lazy" /> : <img src="/images/courts-complex-front-900.webp" alt="" loading="lazy" />}
                <span className="album__body">
                  <strong>{a.title}</strong>
                  <span><Images size={14} /> {a.count} {a.count === 1 ? 'photo' : 'photos'}{a.date && a.date.length > 4 ? ` · ${fmtDate(a.date)}` : a.date ? ` · ${a.date}` : ''}</span>
                </span>
              </Link>
            ))}
          </div>
          ))}</Async>
          <p className="sample-note">Event albums use freely licensed sample photographs until the Association uploads its own. See <Link to="/policies#credits">photo credits</Link>.</p>
        </div>
      </section>
    </>
  );
}

export function GalleryAlbum() {
  const { id } = useParams();
  const res = useApi(`/gallery/${encodeURIComponent(id)}`, { keepPrevious: false });
  const a = res.data;
  const photos = a?.photos ?? [];
  const [open, setOpen] = useState(null);
  const isOpen = open !== null;
  useEffect(() => {
    if (!isOpen) return undefined;
    const k = (e) => {
      if (e.key === 'Escape') setOpen(null);
      if (e.key === 'ArrowRight') setOpen((i) => (i + 1) % photos.length);
      if (e.key === 'ArrowLeft') setOpen((i) => (i - 1 + photos.length) % photos.length);
    };
    document.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden'; // the page behind the photo does not scroll
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [isOpen, photos.length]);
  // Phones: swipe left / right on the open photo for the next / previous one.
  const touchX = useRef(null);
  const onTouchStart = (e) => { touchX.current = e.touches.length === 1 ? e.touches[0].clientX : null; };
  const onTouchEnd = (e) => {
    if (touchX.current === null || photos.length < 2) return;
    const dx = e.changedTouches[0].clientX - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) < 50) return;
    setOpen((i) => (dx < 0 ? (i + 1) % photos.length : (i - 1 + photos.length) % photos.length));
  };
  if (res.error?.status === 404) return <NotFound />;
  if (res.error && !a) return <section className="section--tight"><div className="wrap"><ErrorState error={res.error} onRetry={res.reload} /></div></section>;
  if (!a) return <section className="section--tight"><div className="wrap"><Loading label="Loading album…" /></div></section>;

  return (
    <>
      <PageHero crumbs={[{ label: 'Gallery', to: '/gallery' }, { label: a.title }]} eyebrow="Photo Gallery" title={a.title} plainTitle
        lede={`${a.photos.length} ${a.photos.length === 1 ? 'photo' : 'photos'}. Tap a photo to see it larger.`} />
      <section className="section--tight">
        <div className="wrap">
          <Link to="/gallery" className="link-arrow" style={{ marginBottom: 20, color: 'var(--muted)' }}><ArrowLeft /> All albums</Link>
          <div className="gallery-grid">
            {a.photos.map((p, i) => (
              <figure key={p.id} onClick={() => setOpen(i)}>
                <img src={p.src} alt={p.title} loading="lazy" />
                <figcaption>{p.title}</figcaption>
              </figure>
            ))}
          </div>
          {a.photos.length === 0 && <div className="card empty"><Images /><p>No photos in this album yet.</p></div>}
          {a.credit && <p className="sample-note">{a.credit}</p>}
        </div>
      </section>
      {open !== null && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={a.photos[open].title} onClick={() => setOpen(null)} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <button className="btn btn--light" onClick={() => setOpen(null)}><X /> Close</button>
          <img src={a.photos[open].src} alt={a.photos[open].title} onClick={(e) => e.stopPropagation()} />
          <strong>{a.photos[open].title}</strong>
          {a.photos.length > 1 && (
            <div className="form-actions" onClick={(e) => e.stopPropagation()}>
              <button className="btn btn--light" onClick={() => setOpen((i) => (i - 1 + a.photos.length) % a.photos.length)}><ChevronLeft /> Previous</button>
              <span>{open + 1} / {a.photos.length}</span>
              <button className="btn btn--light" onClick={() => setOpen((i) => (i + 1) % a.photos.length)}>Next <ChevronRight /></button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
