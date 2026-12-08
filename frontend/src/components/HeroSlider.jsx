import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';

const INTERVAL = 6000; // ms each photo stays before the next one slides in
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * The homepage photos, behind the heading. Each photo slides in from the side (no fade).
 * They move on by themselves every few seconds; pointing at the photos or using
 * the buttons holds them, and the pause button stops them (they start paused for people who ask
 * their device for less motion). Phones: swipe left or right.
 *
 * slides: [{ src, small, width, alt, position, fit }] — `small` a 900px-wide copy for phones, `width`
 * the width of `src` (default 1400), `position` the part of the photo kept when the box crops it
 * (CSS object-position), `fit: 'right'` for a photo of people: on wide screens it is drawn a little
 * wider and cut on the right (pages2.css, which also sets where it is cropped), so the person in the
 * middle stands clear of the heading.
 */
export default function HeroSlider({ slides, label }) {
  const n = slides.length;
  const [view, setView] = useState({ index: 0, from: null, dir: 'next' });
  const [paused, setPaused] = useState(reducedMotion);
  const [hold, setHold] = useState(false); // the mouse is over the photos, or a button has focus
  const swipe = useRef(null);

  const go = useCallback((target, dir) => setView((v) => {
    const to = typeof target === 'function' ? target(v.index) : target;
    return to === v.index ? v : { index: to, from: v.index, dir: dir ?? (to > v.index ? 'next' : 'prev') };
  }), []);
  const next = useCallback(() => go((i) => (i + 1) % n, 'next'), [go, n]);
  const prev = useCallback(() => go((i) => (i - 1 + n) % n, 'prev'), [go, n]);

  // The timer starts again after every change, so a photo chosen by hand gets its full time.
  useEffect(() => {
    if (paused || hold || n < 2) return undefined;
    const t = setTimeout(next, INTERVAL);
    return () => clearTimeout(t);
  }, [view.index, paused, hold, n, next]);

  const mouse = (on) => (e) => { if (e.pointerType === 'mouse') setHold(on); };
  const onPointerDown = (e) => { if (e.pointerType !== 'mouse') swipe.current = { x: e.clientX, y: e.clientY }; };
  const onPointerUp = (e) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - s.y)) (dx < 0 ? next : prev)();
  };
  const onKeyDown = (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
  };

  const slideClass = (i) => {
    const base = `hslider__slide${slides[i].fit ? ` hslider__slide--${slides[i].fit}` : ''}`;
    if (i === view.index) return `${base} is-active${view.from !== null ? ` is-in-${view.dir}` : ''}`;
    if (i === view.from) return `${base} is-out-${view.dir}`;
    return base;
  };

  return (
    <div className="hslider" role="region" aria-roledescription="carousel" aria-label={label}
      onPointerEnter={mouse(true)} onPointerLeave={mouse(false)}
      onFocus={() => setHold(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setHold(false); }}>
      <div className="hslider__track" aria-live={paused ? 'polite' : 'off'}
        onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => { swipe.current = null; }}>
        {slides.map((s, i) => (
          <div key={s.src} className={slideClass(i)} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${n}`} aria-hidden={i !== view.index}>
            <img
              src={s.src} srcSet={s.small ? `${s.small} 900w, ${s.src} ${s.width ?? 1400}w` : undefined} sizes="(max-width: 760px) 731px, 100vw"
              alt={s.alt} style={s.position ? { objectPosition: s.position } : undefined}
              draggable={false} decoding="async" fetchPriority={i === 0 ? 'high' : undefined}
            />
          </div>
        ))}
      </div>

      {n > 1 && (
        <div className="hslider__controls" onKeyDown={onKeyDown}>
          <button type="button" className="hslider__btn hslider__btn--step" onClick={prev} aria-label="Previous photo" title="Previous photo"><ChevronLeft /></button>
          <div className="hslider__dots">
            {slides.map((s, i) => (
              <button key={s.src} type="button" className={`hslider__dot${i === view.index ? ' is-on' : ''}`}
                onClick={() => go(i)} aria-label={`Show photo ${i + 1} of ${n}`} aria-current={i === view.index ? 'true' : undefined} />
            ))}
          </div>
          <button type="button" className="hslider__btn" onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Play the photos' : 'Pause the photos'} title={paused ? 'Play' : 'Pause'}>{paused ? <Play /> : <Pause />}</button>
          <button type="button" className="hslider__btn hslider__btn--step" onClick={next} aria-label="Next photo" title="Next photo"><ChevronRight /></button>
        </div>
      )}
    </div>
  );
}
