import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { useApi } from '../../lib/api';
import { Loading, PageHero } from '../../components/ui';
import { useOffice } from '../../lib/office';

const SECTIONS = [
  ['disclaimer', 'Disclaimer'],
  ['privacy', 'Privacy policy'],
  ['terms', 'Terms of use'],
  ['credits', 'Photo credits'],
];

export default function Policies() {
  const { hash } = useLocation();
  const { email } = useOffice();
  const credits = useApi('/content/photoCredits');
  const photoCredits = Array.isArray(credits.data) ? credits.data : credits.data?.data ?? [];
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' });
  }, [hash]);

  return (
    <>
      <PageHero crumbs={[{ label: 'Website policies' }]} eyebrow="Website policies" title="Disclaimer, privacy & credits" />
      <section className="section">
        <div className="wrap policies">
          <nav className="policies__nav" aria-label="Sections">
            {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
          </nav>
          <div className="prose">
            <h2 id="disclaimer">Disclaimer</h2>
            <p>This website is maintained by the District Bar Association, SAS Nagar for the information of its members and the public. Information about courts, holidays and Lok Adalats is given for convenience; the official notifications of the Hon’ble High Court, the District Court and the Legal Services Authorities prevail.</p>
            <p>Nothing on this website is legal advice or an advertisement or solicitation by any advocate. The members’ directory lists names, enrolment numbers and practice areas only so that colleagues and courts can reach members, in line with the Bar Council of India rules.</p>

            <h2 id="privacy">Privacy policy</h2>
            <p>We collect only what is needed to run the Association: members’ name, enrolment number, contact details and subscription payments. The e-Directory shows each member’s enrolment number, email, mobile and chamber address so that colleagues and the courts can reach them. A member can ask the Bar office to hide their mobile number or email.</p>
            <p>Other members cannot see an advocate’s e-Diary. Bar office administrators given permission can see an advocate’s cases (case number, title, court, dates, status and hearing history), but never the private notes, which only the advocate can see. Payment card details are handled by the payment gateway and never stored on this website.</p>
            <p>To correct or remove your details, {email ? <>write to <a href={`mailto:${email}`}>{email}</a></> : <>contact the <Link to="/contact">Bar office</Link></>}.</p>

            <h2 id="terms">Terms of use</h2>
            <p>Members are responsible for keeping their login details safe and for the accuracy of the entries in their own diary. Content on this website may be shared with credit to the District Bar Association, SAS Nagar.</p>

            <h2 id="credits">Photo credits</h2>
            <p>Photographs used under Creative Commons licences from Wikimedia Commons. Sample event photographs will be replaced with the Association’s own pictures.</p>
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
