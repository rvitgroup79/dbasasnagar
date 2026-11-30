import { Link } from 'react-router';

export default function NotFound() {
  return (
    <section className="wrap notfound">
      <b>404</b>
      <h1 style={{ fontSize: 'var(--fs-2xl)' }}>This page is not on the cause list.</h1>
      <p className="muted">The link may be old or mistyped.</p>
      <div className="form-actions" style={{ justifyContent: 'center' }}>
        <Link className="btn btn--primary" to="/">Go to homepage</Link>
        <Link className="btn" to="/sitemap">Open site map</Link>
      </div>
    </section>
  );
}
