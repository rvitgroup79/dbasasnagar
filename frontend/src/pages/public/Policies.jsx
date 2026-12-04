import { Fragment, useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { useApi } from '../../lib/api';
import { ErrorState, Loading, PageHero } from '../../components/ui';
import { useOffice } from '../../lib/office';

// Website policies (/policies): the sections are edited in Admin → Website Content → Website
// policies (GET /api/content/policies sends the built-in text until they are saved); the photo
// credits table in the Photo credits tab.

const OFFICE_EMAIL = /\[office email\]/gi;

/** A paragraph, with [office email] shown as the Bar office's email (or a link to the Contact page). */
function withOfficeEmail(text, email) {
  const parts = text.split(OFFICE_EMAIL);
  if (parts.length === 1) return text;
  const link = (k) => (email ? <a key={k} href={`mailto:${email}`}>{email}</a> : <Link key={k} to="/contact">the Bar office</Link>);
  return parts.flatMap((part, i) => (i ? [link(i), part] : [part]));
}

export default function Policies() {
  const { hash } = useLocation();
  const { email } = useOffice();
  const res = useApi('/content/policies');
  const credits = useApi('/content/photoCredits');
  const photoCredits = Array.isArray(credits.data) ? credits.data : credits.data?.data ?? [];
  const sections = res.data?.sections ?? [];
  const ready = !!res.data;
  // A link to a section (/policies#privacy) scrolls to it once the text has loaded.
  useEffect(() => {
    if (hash && ready) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' });
  }, [hash, ready]);

  return (
    <>
      <PageHero crumbs={[{ label: 'Website policies' }]} eyebrow="Website policies" title="Disclaimer, privacy & credits" />
      <section className="section">
        <div className="wrap policies">
          <nav className="policies__nav" aria-label="Sections">
            {sections.map((s) => <a key={s.id} href={`#${s.id}`}>{s.title}</a>)}
            <a href="#credits">Photo credits</a>
          </nav>
          <div className="prose">
            {!ready && res.loading && <Loading label="Loading…" />}
            {!ready && res.error && <ErrorState error={res.error} onRetry={res.reload} />}
            {sections.map((s) => (
              <Fragment key={s.id}>
                <h2 id={s.id}>{s.title}</h2>
                {s.body.map((p, i) => <p key={i}>{withOfficeEmail(p, email)}</p>)}
              </Fragment>
            ))}

            <h2 id="credits">Photo credits</h2>
            {res.data?.creditsIntro && <p>{withOfficeEmail(res.data.creditsIntro, email)}</p>}
            <div className="card" style={{ marginTop: 12 }}>
              <div className="table-wrap">
                <table className="table table--stack">
                  <thead><tr><th>Photograph</th><th>Photographer</th><th>Licence</th></tr></thead>
                  <tbody>
                    {credits.loading && !credits.data && <tr><td colSpan={3}><Loading inline label="Loading credits…" /></td></tr>}
                    {credits.error && !credits.data && <tr><td colSpan={3} className="muted">Could not load the photo credits. <button className="link-btn" onClick={credits.reload}>Try again</button></td></tr>}
                    {photoCredits.map((c) => (
                      <tr key={c.what + c.who}><td data-label="Photo">{c.what}</td><td data-label="By">{c.who}</td><td data-label="Licence" className="mono">{c.licence}</td></tr>
                    ))}
                    <tr><td data-label="Photo">President’s photograph</td><td data-label="By">Supplied by the Association</td><td data-label="Licence" className="mono">—</td></tr>
                    <tr><td data-label="Photo">Member portraits</td><td data-label="By">Illustrations generated for this website</td><td data-label="Licence" className="mono">—</td></tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
