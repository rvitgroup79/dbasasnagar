import { Save } from 'lucide-react';
import { links, site } from '../../config/site';
import { AppHead, useToast } from '../../components/ui';

export default function Settings() {
  const toast = useToast();
  return (
    <>
      <AppHead title="Site Settings" sub="Contact details, links and integrations shown across the website." />
      <form className="card card__pad" onSubmit={(e) => { e.preventDefault(); toast('Settings saved.'); }}>
        <div className="settings-section" style={{ paddingTop: 0 }}>
          <div><h3>Association contact</h3><p>Shown in the header, footer, homepage and contact page.</p></div>
          <div className="form-grid">
            <div className="field span-2"><label htmlFor="st-a1">Address line 1</label><input id="st-a1" className="input" defaultValue={site.address.line1} /></div>
            <div className="field span-2"><label htmlFor="st-a2">Address line 2</label><input id="st-a2" className="input" defaultValue={site.address.line2} /></div>
            <div className="field"><label htmlFor="st-c">City / PIN</label><input id="st-c" className="input" defaultValue={site.address.city} /></div>
            <div className="field"><label htmlFor="st-p">Phone</label><input id="st-p" className="input" defaultValue={site.phone} /></div>
            <div className="field"><label htmlFor="st-e">Email</label><input id="st-e" className="input" defaultValue={site.email} /></div>
            <div className="field"><label htmlFor="st-w">WhatsApp number</label><input id="st-w" className="input" defaultValue={site.whatsapp} /></div>
          </div>
        </div>
        <div className="settings-section">
          <div><h3>Map</h3><p>Google Maps location for the contact page. Paste the place name or the “Embed a map” link.</p></div>
          <div className="form-grid"><div className="field span-2"><label htmlFor="st-map">Map query</label><input id="st-map" className="input" defaultValue="Judicial Courts Complex, Sector 76, Sahibzada Ajit Singh Nagar, Punjab" /></div></div>
        </div>
        <div className="settings-section">
          <div><h3>Homepage links</h3><p>High Court, DBA and other external links.</p></div>
          <div className="form-grid">
            {[links.highCourt, links.dbaChd, links.districtCourt, links.courtFee].map((l) => (
              <div className="field span-2" key={l.href}><label>{l.label}</label><input className="input mono" defaultValue={l.href} /></div>
            ))}
          </div>
        </div>
        <div className="settings-section">
          <div><h3>Integrations</h3><p>Keys are stored on the server, never in the browser.</p></div>
          <div className="form-grid">
            <div className="field"><label htmlFor="st-wa">WhatsApp provider</label><select id="st-wa" className="select"><option>Meta Cloud API</option><option>Gupshup</option><option>Interakt</option><option>AiSensy</option></select></div>
            <div className="field"><label htmlFor="st-wak">WhatsApp API token</label><input id="st-wak" className="input mono" type="password" defaultValue="••••••••••••" /></div>
            <div className="field"><label htmlFor="st-rc">reCAPTCHA site key</label><input id="st-rc" className="input mono" defaultValue={site.recaptchaSiteKey} /></div>
            <div className="field"><label htmlFor="st-rcs">reCAPTCHA secret key</label><input id="st-rcs" className="input mono" type="password" defaultValue="••••••••••••" /></div>
          </div>
        </div>
        <div className="form-actions" style={{ paddingTop: 24, justifyContent: 'flex-end' }}><button className="btn btn--primary btn--lg" type="submit"><Save /> Save settings</button></div>
      </form>
    </>
  );
}
