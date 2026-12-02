import { useEffect, useState } from 'react';
import { Plus, Save, Trash2, Upload } from 'lucide-react';
import { Link } from 'react-router';
import { api, formData, useApi } from '../../lib/api';
import { AppHead, Async, useToast } from '../../components/ui';
import { PersonPhoto } from '../../components/PersonCard';

const TABS = [
  ['bearers', 'Office Bearers'],
  ['president', "President's Message"],
  ['ticker', 'Latest news strip'],
  ['about', 'About the Association'],
  ['executive', 'Executive Committee'],
  ['past', 'Past Office Bearers'],
  ['facilities', 'Facilities'],
  ['rules', 'Rules & Bye-laws'],
  ['credits', 'Photo credits'],
];

// Icons the public Facilities page knows how to draw.
const FACILITY_ICONS = ['Landmark', 'BookOpen', 'Building2', 'Users', 'Coffee', 'Printer', 'MonitorSmartphone', 'Car', 'HeartHandshake'];

// Defaults when a block has never been saved.
const EMPTY = {
  about: { headline: '', summary: '', intro: '', more: [], objectives: [], stats: [], pillars: [], timeline: [] },
  presidentMessage: { name: '', photo: '', role: '', term: '', short: '', body: [] },
  officeBearers: [], executiveCommittee: [], pastOfficeBearers: [], ticker: [], facilities: [], rules: [], photoCredits: [],
};

const paras = (t) => t.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
const lines = (t) => t.split('\n').map((p) => p.trim()).filter(Boolean);

/** Textarea bound to an array of paragraphs (blank line between) or lines. */
function ArrayText({ id, value = [], onChange, rows = 6, by = 'para' }) {
  const join = by === 'para' ? '\n\n' : '\n';
  const [text, setText] = useState(value.join(join));
  return <textarea id={id} className="textarea" rows={rows} value={text} onChange={(e) => { setText(e.target.value); onChange((by === 'para' ? paras : lines)(e.target.value)); }} />;
}

/** Repeating rows with remove buttons and an "add" button. */
function Rows({ items = [], onChange, blank, addLabel, cols, children }) {
  const update = (i) => (patch) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div className="grid" style={{ gap: 10, maxWidth: 960 }}>
      {items.length === 0 && <p className="muted" style={{ margin: 0 }}>Nothing here yet.</p>}
      {items.map((item, i) => (
        <div key={i} style={{ display: 'grid', gridTemplateColumns: `${cols} auto`, gap: 10, alignItems: 'end' }} className="bearer-row">
          {children(item, update(i), i)}
          <button type="button" className="btn btn--icon" style={{ height: 44, width: 44 }} aria-label="Remove" onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 /></button>
        </div>
      ))}
      <div><button type="button" className="btn btn--ghost" onClick={() => onChange([...items, { ...blank }])}><Plus /> {addLabel}</button></div>
    </div>
  );
}

function PhotoButton({ label = 'Photo', onUploaded }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const { url } = await api.post('/content-images', formData({ image: file }));
      onUploaded(url);
      toast('Photo uploaded. Press Save changes to publish it.');
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <label className="btn" style={{ justifyContent: 'flex-start', cursor: busy ? 'wait' : 'pointer' }} aria-disabled={busy}>
      <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={pick} />
      <Upload /> {busy ? 'Uploading…' : label}
    </label>
  );
}

export default function Content() {
  const q = useApi('/content');
  return (
    <>
      <AppHead title="Website Content" sub="Change what visitors see on the homepage and the About Us pages. No technical knowledge needed — edit and press Save." />
      <Async state={q}>{(data) => <Editor data={data} onSaved={(saved) => q.setData((d) => ({ ...d, ...saved }))} />}</Async>
    </>
  );
}

function Editor({ data, onSaved }) {
  const toast = useToast();
  const [tab, setTab] = useState('bearers');
  const [work, setWork] = useState(() => Object.fromEntries(Object.entries(EMPTY).map(([k, v]) => [k, data[k] ?? v])));
  const [busy, setBusy] = useState(false);
  const [gen, setGen] = useState(0); // remounts the free-text areas after a save

  const original = (k) => data[k] ?? EMPTY[k];
  const dirty = Object.keys(EMPTY).filter((k) => JSON.stringify(work[k]) !== JSON.stringify(original(k)));
  const setBlock = (k) => (v) => setWork((w) => ({ ...w, [k]: typeof v === 'function' ? v(w[k]) : v }));
  const patch = (k) => (p) => setWork((w) => ({ ...w, [k]: { ...w[k], ...p } }));

  useEffect(() => {
    if (!dirty.length) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty.length]);

  const save = async (e) => {
    e?.preventDefault();
    if (!dirty.length) { toast('No changes to save.'); return; }
    setBusy(true);
    const saved = {};
    try {
      for (const k of dirty) {
        let body = work[k];
        if (k === 'ticker') body = body.map((t) => t.trim()).filter(Boolean);
        saved[k] = await api.put(`/content/${k}`, body);
      }
      toast('Saved. The website is updated.');
    } catch (err) {
      toast.error(err);
    } finally {
      if (Object.keys(saved).length) {
        onSaved(saved);
        setWork((w) => ({ ...w, ...saved }));
        setGen((g) => g + 1);
      }
      setBusy(false);
    }
  };

  const pm = work.presidentMessage;
  const ab = work.about;

  return (
    <div className="card">
      <div className="tabs" role="tablist" style={{ padding: '0 12px' }}>
        {TABS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}
      </div>

      <form className="card__pad" onSubmit={save} key={gen}>
        {tab === 'bearers' && (
          <div className="grid" style={{ gap: 14 }}>
            <div className="field" style={{ maxWidth: 240 }}><label htmlFor="term">Term</label><input id="term" className="input" value={pm.term ?? ''} onChange={(e) => patch('presidentMessage')({ term: e.target.value })} placeholder="e.g. 2026–27" /></div>
            {work.officeBearers.map((b, i) => {
              const upd = (p) => setBlock('officeBearers')((list) => list.map((x, j) => (j === i ? { ...x, ...p } : x)));
              return (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: '64px 1fr 1fr 1fr auto', gap: 12, alignItems: 'end' }} className="bearer-row">
                  <div style={{ borderRadius: 8, overflow: 'hidden', width: 64 }}><PersonPhoto name={b.name} photo={b.photo} /></div>
                  <div className="field"><label>Post</label><input className="input" value={b.role ?? ''} onChange={(e) => upd({ role: e.target.value })} required /></div>
                  <div className="field"><label>Name</label><input className="input" value={b.name ?? ''} onChange={(e) => upd({ name: e.target.value })} placeholder="Adv. full name" required /></div>
                  <div className="field"><label>Mobile (optional)</label><input className="input" type="tel" value={b.phone ?? ''} onChange={(e) => upd({ phone: e.target.value || undefined })} placeholder="+91" /></div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <PhotoButton onUploaded={(url) => upd({ photo: url })} />
                    {b.photo && <button type="button" className="btn btn--icon" style={{ height: 44, width: 44 }} aria-label="Remove photo" title="Remove photo" onClick={() => upd({ photo: undefined })}>×</button>}
                    <button type="button" className="btn btn--icon" style={{ height: 44, width: 44 }} aria-label="Remove post" onClick={() => setBlock('officeBearers')((list) => list.filter((_, j) => j !== i))}><Trash2 /></button>
                  </div>
                </div>
              );
            })}
            <div><button type="button" className="btn btn--ghost" onClick={() => setBlock('officeBearers')((l) => [...l, { role: '', name: '', since: Number.parseInt(pm.term, 10) || new Date().getFullYear() }])}><Plus /> Add another post</button></div>
            <p className="muted" style={{ fontSize: 'var(--fs-sm)', margin: 0 }}>The first post is shown as the President; the third as the Secretary on the Past Office Bearers page.</p>
          </div>
        )}

        {tab === 'president' && (
          <div className="form-grid">
            <div className="field"><label htmlFor="pn">President's name</label><input id="pn" className="input" value={pm.name ?? ''} onChange={(e) => patch('presidentMessage')({ name: e.target.value })} placeholder="Adv. full name" /></div>
            <div className="field"><label>Photo</label>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                {pm.photo && <div style={{ borderRadius: 8, overflow: 'hidden', width: 44 }}><PersonPhoto name={pm.name} photo={pm.photo} /></div>}
                <PhotoButton label="Upload photo" onUploaded={(url) => patch('presidentMessage')({ photo: url })} />
              </div>
            </div>
            <div className="field"><label htmlFor="pr">Designation</label><input id="pr" className="input" value={pm.role ?? ''} onChange={(e) => patch('presidentMessage')({ role: e.target.value })} /></div>
            <div className="field"><label htmlFor="pt">Term</label><input id="pt" className="input" value={pm.term ?? ''} onChange={(e) => patch('presidentMessage')({ term: e.target.value })} /></div>
            <div className="field span-2"><label htmlFor="ps">Short message (shown on homepage)</label><textarea id="ps" className="textarea" rows={3} value={pm.short ?? ''} onChange={(e) => patch('presidentMessage')({ short: e.target.value })} /></div>
            <div className="field span-2"><label htmlFor="pb">Full message</label><ArrayText id="pb" rows={10} value={pm.body} onChange={(body) => patch('presidentMessage')({ body })} /><span className="field__hint">Leave a blank line between paragraphs.</span></div>
          </div>
        )}

        {tab === 'ticker' && (
          <div className="grid" style={{ gap: 10, maxWidth: 760 }}>
            <p className="muted" style={{ margin: 0 }}>These lines scroll across the top of the homepage. Keep each line short.</p>
            {work.ticker.map((t, i) => (
              <div key={i} style={{ display: 'flex', gap: 8 }}>
                <input className="input" value={t} onChange={(e) => setBlock('ticker')((x) => x.map((y, j) => (j === i ? e.target.value : y)))} aria-label={`News line ${i + 1}`} />
                <button type="button" className="btn btn--icon" style={{ height: 44, width: 44 }} aria-label="Remove line" onClick={() => setBlock('ticker')((x) => x.filter((_, j) => j !== i))}><Trash2 /></button>
              </div>
            ))}
            <div><button type="button" className="btn btn--ghost" onClick={() => setBlock('ticker')((x) => [...x, ''])}><Plus /> Add a line</button></div>
          </div>
        )}

        {tab === 'about' && (
          <div className="form-grid">
            <div className="field span-2"><label htmlFor="ah">Headline</label><input id="ah" className="input" value={ab.headline ?? ''} onChange={(e) => patch('about')({ headline: e.target.value })} /></div>
            <div className="field span-2"><label htmlFor="as">Summary (homepage)</label><textarea id="as" className="textarea" rows={3} value={ab.summary ?? ''} onChange={(e) => patch('about')({ summary: e.target.value })} /></div>
            <div className="field span-2"><label htmlFor="ai">Introduction</label><textarea id="ai" className="textarea" rows={4} value={ab.intro ?? ''} onChange={(e) => patch('about')({ intro: e.target.value })} /></div>
            <div className="field span-2"><label htmlFor="am">More about the Association</label><ArrayText id="am" rows={8} value={ab.more} onChange={(more) => patch('about')({ more })} /><span className="field__hint">Leave a blank line between paragraphs.</span></div>
            <div className="field span-2"><label htmlFor="ao">Objectives</label><ArrayText id="ao" by="line" rows={6} value={ab.objectives} onChange={(objectives) => patch('about')({ objectives })} /><span className="field__hint">One objective per line.</span></div>
            {(ab.stats ?? []).map((s, i) => (
              <div key={i} className="field"><label>{s.label}</label><input className="input" value={s.value ?? ''} onChange={(e) => patch('about')({ stats: ab.stats.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} /></div>
            ))}
            <div className="field span-2"><span className="field__label">Our focus (three pillars)</span>
              <Rows items={ab.pillars} onChange={(pillars) => patch('about')({ pillars })} blank={{ title: '', text: '' }} addLabel="Add a pillar" cols="1fr 2fr">
                {(p, upd) => (<>
                  <div className="field"><label>Title</label><input className="input" value={p.title ?? ''} onChange={(e) => upd({ title: e.target.value })} /></div>
                  <div className="field"><label>Text</label><input className="input" value={p.text ?? ''} onChange={(e) => upd({ text: e.target.value })} /></div>
                </>)}
              </Rows>
            </div>
            <div className="field span-2"><span className="field__label">History timeline</span>
              <Rows items={ab.timeline} onChange={(timeline) => patch('about')({ timeline })} blank={{ year: '', text: '' }} addLabel="Add a year" cols="110px 1fr">
                {(t, upd) => (<>
                  <div className="field"><label>Year</label><input className="input mono" value={t.year ?? ''} onChange={(e) => upd({ year: e.target.value })} /></div>
                  <div className="field"><label>What happened</label><input className="input" value={t.text ?? ''} onChange={(e) => upd({ text: e.target.value })} /></div>
                </>)}
              </Rows>
            </div>
          </div>
        )}

        {tab === 'executive' && (
          <div className="grid" style={{ gap: 10, maxWidth: 760 }}>
            {work.executiveCommittee.map((m, i) => (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: '48px 1fr auto', gap: 10, alignItems: 'center' }}>
                <div style={{ borderRadius: '50%', overflow: 'hidden', width: 48, height: 48 }}><PersonPhoto name={m.name} /></div>
                <input className="input" value={m.name ?? ''} onChange={(e) => setBlock('executiveCommittee')((x) => x.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)))} aria-label="Executive member name" placeholder="Adv. full name" />
                <button type="button" className="btn btn--icon" style={{ height: 44, width: 44 }} aria-label="Remove" onClick={() => setBlock('executiveCommittee')((x) => x.filter((_, j) => j !== i))}><Trash2 /></button>
              </div>
            ))}
            <div><button type="button" className="btn btn--ghost" onClick={() => setBlock('executiveCommittee')((x) => [...x, { name: '', role: 'Executive Member' }])}><Plus /> Add executive member</button></div>
            <p className="muted" style={{ fontSize: 'var(--fs-sm)' }}>Photo albums are managed in <Link to="/admin/gallery">Photo Gallery</Link>.</p>
          </div>
        )}

        {tab === 'past' && (
          <Rows items={work.pastOfficeBearers} onChange={setBlock('pastOfficeBearers')} blank={{ term: '', president: '', secretary: '' }} addLabel="Add a term" cols="120px 1fr 1fr">
            {(p, upd) => (<>
              <div className="field"><label>Term</label><input className="input mono" value={p.term ?? ''} onChange={(e) => upd({ term: e.target.value })} placeholder="2025–26" /></div>
              <div className="field"><label>President</label><input className="input" value={p.president ?? ''} onChange={(e) => upd({ president: e.target.value })} placeholder="Adv. full name" /></div>
              <div className="field"><label>Secretary</label><input className="input" value={p.secretary ?? ''} onChange={(e) => upd({ secretary: e.target.value })} placeholder="Adv. full name" /></div>
            </>)}
          </Rows>
        )}

        {tab === 'facilities' && (
          <Rows items={work.facilities} onChange={setBlock('facilities')} blank={{ title: '', text: '', icon: 'Landmark' }} addLabel="Add a facility" cols="1fr 2fr 170px">
            {(f, upd) => (<>
              <div className="field"><label>Facility</label><input className="input" value={f.title ?? ''} onChange={(e) => upd({ title: e.target.value })} /></div>
              <div className="field"><label>Description</label><input className="input" value={f.text ?? ''} onChange={(e) => upd({ text: e.target.value })} /></div>
              <div className="field"><label>Icon</label><select className="select" value={f.icon ?? 'Landmark'} onChange={(e) => upd({ icon: e.target.value })}>{FACILITY_ICONS.map((x) => <option key={x}>{x}</option>)}</select></div>
            </>)}
          </Rows>
        )}

        {tab === 'rules' && (
          <Rows items={work.rules} onChange={setBlock('rules')} blank={{ title: '', points: [] }} addLabel="Add a section" cols="1fr 2fr">
            {(r, upd) => (<>
              <div className="field"><label>Section</label><input className="input" value={r.title ?? ''} onChange={(e) => upd({ title: e.target.value })} /></div>
              <div className="field"><label>Rules (one per line)</label><ArrayText by="line" rows={4} value={r.points} onChange={(points) => upd({ points })} /></div>
            </>)}
          </Rows>
        )}

        {tab === 'credits' && (
          <Rows items={work.photoCredits} onChange={setBlock('photoCredits')} blank={{ who: '', what: '', licence: '' }} addLabel="Add a credit" cols="1fr 2fr 140px">
            {(c, upd) => (<>
              <div className="field"><label>Photographer</label><input className="input" value={c.who ?? ''} onChange={(e) => upd({ who: e.target.value })} /></div>
              <div className="field"><label>Photo(s)</label><input className="input" value={c.what ?? ''} onChange={(e) => upd({ what: e.target.value })} /></div>
              <div className="field"><label>Licence</label><input className="input" value={c.licence ?? ''} onChange={(e) => upd({ licence: e.target.value })} /></div>
            </>)}
          </Rows>
        )}

        <hr className="divider" />
        <div className="form-actions" style={{ justifyContent: 'flex-end', alignItems: 'center' }}>
          {dirty.length > 0 && <span className="muted" style={{ fontSize: 'var(--fs-sm)', marginRight: 'auto' }}>Unsaved changes</span>}
          <button className="btn btn--primary btn--lg" type="submit" disabled={busy || !dirty.length}><Save /> {busy ? 'Saving…' : 'Save changes'}</button>
        </div>
      </form>
    </div>
  );
}
