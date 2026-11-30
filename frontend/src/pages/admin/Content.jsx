import { useState } from 'react';
import { Plus, Save, Trash2, Upload } from 'lucide-react';
import { about, executiveCommittee, officeBearers, presidentMessage, ticker as seedTicker } from '../../data/association';
import { Link } from 'react-router';
import { AppHead, useToast } from '../../components/ui';
import { PersonPhoto } from '../../components/PersonCard';

const TABS = [
  ['bearers', 'Office Bearers'],
  ['president', "President's Message"],
  ['ticker', 'Latest news strip'],
  ['about', 'About the Association'],
  ['executive', 'Executive Committee'],
];

export default function Content() {
  const toast = useToast();
  const [tab, setTab] = useState('bearers');
  const [ticker, setTicker] = useState(seedTicker);
  const save = (e) => { e?.preventDefault(); toast('Saved. The website is updated.'); };

  return (
    <>
      <AppHead title="Website Content" sub="Change what visitors see on the homepage and the About Us pages. No technical knowledge needed — edit and press Save." />
      <div className="card">
        <div className="tabs" role="tablist" style={{ padding: '0 12px' }}>
          {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}
        </div>

        <form className="card__pad" onSubmit={save}>
          {tab === 'bearers' && (
            <div className="grid" style={{ gap: 14 }}>
              <div className="field" style={{ maxWidth: 240 }}><label htmlFor="term">Term</label><input id="term" className="input" defaultValue={presidentMessage.term} /></div>
              {officeBearers.map((b) => (
                <div key={b.role} style={{ display: 'grid', gridTemplateColumns: '64px 1fr 1fr 1fr auto', gap: 12, alignItems: 'end' }} className="bearer-row">
                  <div style={{ borderRadius: 8, overflow: 'hidden', width: 64 }}><PersonPhoto name={b.name} photo={b.photo} /></div>
                  <div className="field"><label>Post</label><input className="input" defaultValue={b.role} /></div>
                  <div className="field"><label>Name</label><input className="input" defaultValue={b.name} placeholder="Adv. full name" /></div>
                  <div className="field"><label>Mobile (optional)</label><input className="input" type="tel" placeholder="+91" /></div>
                  <button type="button" className="btn"><Upload /> Photo</button>
                </div>
              ))}
              <div><button type="button" className="btn btn--ghost"><Plus /> Add another post</button></div>
            </div>
          )}

          {tab === 'president' && (
            <div className="form-grid">
              <div className="field"><label htmlFor="pn">President's name</label><input id="pn" className="input" placeholder="Adv. full name" /></div>
              <div className="field"><label>Photo</label><button type="button" className="btn" style={{ justifyContent: 'flex-start' }}><Upload /> Upload photo</button></div>
              <div className="field span-2"><label htmlFor="ps">Short message (shown on homepage)</label><textarea id="ps" className="textarea" rows={3} defaultValue={presidentMessage.short} /></div>
              <div className="field span-2"><label htmlFor="pb">Full message</label><textarea id="pb" className="textarea" rows={10} defaultValue={presidentMessage.body.join('\n\n')} /></div>
            </div>
          )}

          {tab === 'ticker' && (
            <div className="grid" style={{ gap: 10, maxWidth: 760 }}>
              <p className="muted" style={{ margin: 0 }}>These lines scroll across the top of the homepage. Keep each line short.</p>
              {ticker.map((t, i) => (
                <div key={i} style={{ display: 'flex', gap: 8 }}>
                  <input className="input" value={t} onChange={(e) => setTicker((x) => x.map((y, j) => (j === i ? e.target.value : y)))} aria-label={`News line ${i + 1}`} />
                  <button type="button" className="btn btn--icon" style={{ height: 44, width: 44 }} aria-label="Remove line" onClick={() => setTicker((x) => x.filter((_, j) => j !== i))}><Trash2 /></button>
                </div>
              ))}
              <div><button type="button" className="btn btn--ghost" onClick={() => setTicker((x) => [...x, ''])}><Plus /> Add a line</button></div>
            </div>
          )}

          {tab === 'about' && (
            <div className="form-grid">
              <div className="field span-2"><label htmlFor="ai">Introduction</label><textarea id="ai" className="textarea" rows={4} defaultValue={about.intro} /></div>
              <div className="field span-2"><label htmlFor="am">More about the Association</label><textarea id="am" className="textarea" rows={8} defaultValue={about.more.join('\n\n')} /></div>
              {about.stats.map((s) => (
                <div key={s.label} className="field"><label>{s.label}</label><input className="input" defaultValue={s.value} /></div>
              ))}
            </div>
          )}

          {tab === 'executive' && (
            <div className="grid" style={{ gap: 10, maxWidth: 760 }}>
              {executiveCommittee.map((m) => (
                <div key={m.name} style={{ display: 'grid', gridTemplateColumns: '48px 1fr auto', gap: 10, alignItems: 'center' }}>
                  <div style={{ borderRadius: '50%', overflow: 'hidden', width: 48, height: 48 }}><PersonPhoto name={m.name} /></div>
                  <input className="input" defaultValue={m.name} aria-label="Executive member name" />
                  <button type="button" className="btn btn--icon" style={{ height: 44, width: 44 }} aria-label="Remove"><Trash2 /></button>
                </div>
              ))}
              <div><button type="button" className="btn btn--ghost"><Plus /> Add executive member</button></div>
              <p className="muted" style={{ fontSize: 'var(--fs-sm)' }}>Photo albums are managed in <Link to="/admin/gallery">Photo Gallery</Link>.</p>
            </div>
          )}

          <hr className="divider" />
          <div className="form-actions" style={{ justifyContent: 'flex-end' }}>
            <button className="btn btn--primary btn--lg" type="submit"><Save /> Save changes</button>
          </div>
        </form>
      </div>
    </>
  );
}
