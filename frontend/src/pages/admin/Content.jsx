import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Save, Trash2, Upload, X } from 'lucide-react';
import { Link } from 'react-router';
import { api, formData, useApi } from '../../lib/api';
import { AppHead, Async, useToast } from '../../components/ui';
import { PersonPhoto } from '../../components/PersonCard';
import CaseCourts from './CaseCourts';

const TABS = [
  ['bearers', 'Office Bearers'],
  ['president', "President's Message"],
  ['ticker', 'Latest news strip'],
  ['about', 'About the Association'],
  ['executive', 'Executive Committee'],
  ['past', 'Past Office Bearers'],
  ['facilities', 'Facilities'],
  ['rules', 'Rules & Bye-laws'],
  ['policies', 'Website policies'],
  ['credits', 'Photo credits'],
  ['courts', 'Courts'],
];

// Icons the public Facilities page knows how to draw.
const FACILITY_ICONS = ['Landmark', 'BookOpen', 'Building2', 'Users', 'Coffee', 'Printer', 'MonitorSmartphone', 'Car', 'HeartHandshake'];

// Defaults when a block has never been saved.
const EMPTY = {
  about: { headline: '', summary: '', intro: '', more: [], objectives: [], stats: [], pillars: [], timeline: [] },
  presidentMessage: { name: '', photo: '', role: '', term: '', short: '', body: [] },
  officeBearers: [], executiveCommittee: [], pastOfficeBearers: [], ticker: [], facilities: [], rules: [], photoCredits: [],
  policies: { sections: [], creditsIntro: '' }, // the server sends the built-in text until it is saved
};

/** Website policies: every section needs a title and text (the server checks the same). */
function policyProblem(p) {
  for (const [i, sct] of (p?.sections ?? []).entries()) {
    if (!/[\p{L}\p{N}]/u.test(sct.title ?? '')) return `Website policies, section ${i + 1}: enter a title.`;
    if (!(sct.body ?? []).length) return `Website policies, section ${i + 1} (“${sct.title.trim()}”): write the text.`;
  }
  return null;
}

const paras = (t) => t.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
const lines = (t) => t.split('\n').map((p) => p.trim()).filter(Boolean);

/** Textarea bound to an array of paragraphs (blank line between) or lines. */
function ArrayText({ id, value = [], onChange, rows = 6, by = 'para' }) {
  const join = by === 'para' ? '\n\n' : '\n';
  const split = by === 'para' ? paras : lines;
  const [text, setText] = useState(value.join(join));
  // Rows are matched by position: when the list changes under this box (e.g. a row above is
  // removed), show the new row's text instead of keeping what was typed for the old one.
  const [prev, setPrev] = useState(value);
  if (value !== prev) {
    setPrev(value);
    if (JSON.stringify(value) !== JSON.stringify(split(text))) setText(value.join(join));
  }
  return <textarea id={id} className="textarea" rows={rows} value={text} onChange={(e) => { setText(e.target.value); onChange(split(e.target.value)); }} />;
}

/** Website policies sections: each a card with its title and text, in page order. */
function PolicySections({ sections, onChange }) {
  const upd = (i, p) => onChange(sections.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const move = (i, by) => { const next = [...sections]; [next[i], next[i + by]] = [next[i + by], next[i]]; onChange(next); };
  // Text box height follows the text (5 to 14 rows).
  const rowsFor = (body = []) => Math.min(14, Math.max(5, body.reduce((n, p) => n + Math.ceil(p.length / 95) + 1, 0)));
  return (
    <div className="grid" style={{ gap: 14, maxWidth: 960 }}>
      {sections.length === 0 && <p className="muted" style={{ margin: 0 }}>No sections. Only the photo credits are shown.</p>}
      {sections.map((sct, i) => (
        <section key={i} className="policy-edit">
          <div className="policy-edit__head">
            <span className="policy-edit__no" aria-hidden="true">{i + 1}</span>
            <div className="field" style={{ flex: 1 }}><label htmlFor={`pol-t-${i}`}>Section {i + 1} title</label>
              <input id={`pol-t-${i}`} className="input" value={sct.title ?? ''} maxLength={120} placeholder="e.g. Refund policy" onChange={(e) => upd(i, { title: e.target.value })} />
            </div>
            <div className="policy-edit__tools">
              <button type="button" className="btn btn--icon" aria-label="Move up" title="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></button>
              <button type="button" className="btn btn--icon" aria-label="Move down" title="Move down" disabled={i === sections.length - 1} onClick={() => move(i, 1)}><ArrowDown /></button>
              <button type="button" className="btn btn--icon" aria-label="Remove section" title="Remove section" onClick={() => onChange(sections.filter((_, j) => j !== i))}><Trash2 /></button>
            </div>
          </div>
          <div className="field"><label htmlFor={`pol-b-${i}`}>Text</label><ArrayText id={`pol-b-${i}`} rows={rowsFor(sct.body)} value={sct.body} onChange={(body) => upd(i, { body })} /></div>
        </section>
      ))}
      <div><button type="button" className="btn btn--ghost" onClick={() => onChange([...sections, { title: '', body: [] }])}><Plus /> Add a section</button></div>
    </div>
  );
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

// compact: an icon-only button (label becomes its name and tooltip), for tight rows.
function PhotoButton({ label = 'Photo', compact = false, onUploaded }) {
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
  if (compact) {
    return (
      <label className="btn btn--icon" style={{ height: 44, width: 44, flex: 'none', cursor: busy ? 'wait' : 'pointer' }} title={busy ? 'Uploading…' : label} aria-disabled={busy}>
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={pick} aria-label={label} />
        <Upload />
      </label>
    );
  }
  return (
    <label className="btn" style={{ justifyContent: 'flex-start', cursor: busy ? 'wait' : 'pointer' }} aria-disabled={busy}>
      <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={pick} />
      <Upload /> {busy ? 'Uploading…' : label}
    </label>
  );
}

/** A past President or Secretary: small round photo, name, and buttons to upload or remove the photo. */
function PastPerson({ label, name, photo, onName, onPhoto }) {
  return (
    <div className="field"><label>{label}</label>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <PersonPhoto name={name} photo={photo} className="mini-portrait" />
        <input className="input" style={{ minWidth: 0, flex: 1 }} value={name ?? ''} onChange={(e) => onName(e.target.value)} placeholder="Full name Adv" aria-label={`${label}'s name`} />
        <PhotoButton compact label={photo ? `Change the ${label}'s photo` : `Upload the ${label}'s photo`} onUploaded={onPhoto} />
        {photo && <button type="button" className="btn btn--icon" style={{ height: 44, width: 44, flex: 'none' }} aria-label={`Remove the ${label}'s photo`} title="Remove photo" onClick={() => onPhoto(undefined)}>×</button>}
      </div>
    </div>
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
    const problem = dirty.includes('policies') && policyProblem(work.policies);
    if (problem) { setTab('policies'); toast.error(problem); return; }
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
      <div className="tabs tabs--wrap" role="tablist" style={{ padding: '0 12px' }}>
        {TABS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}
      </div>

      {tab === 'courts' && <CaseCourts />}

      <form className="card__pad" onSubmit={save} key={gen} hidden={tab === 'courts'}>
        {tab === 'bearers' && (
          <div className="grid" style={{ gap: 14 }}>
            <div className="field" style={{ maxWidth: 240 }}><label htmlFor="term">Term</label><input id="term" className="input" value={pm.term ?? ''} onChange={(e) => patch('presidentMessage')({ term: e.target.value })} placeholder="e.g. 2026–27" /></div>
            {work.officeBearers.map((b, i) => {
              const upd = (p) => setBlock('officeBearers')((list) => list.map((x, j) => (j === i ? { ...x, ...p } : x)));
              return (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: '64px 1fr 1fr 1fr auto', gap: 12, alignItems: 'end' }} className="bearer-row">
                  <div style={{ borderRadius: 8, overflow: 'hidden', width: 64 }}><PersonPhoto name={b.name} photo={b.photo} /></div>
                  <div className="field"><label>Post</label><input className="input" value={b.role ?? ''} onChange={(e) => upd({ role: e.target.value })} required /></div>
                  <div className="field"><label>Name</label><input className="input" value={b.name ?? ''} onChange={(e) => upd({ name: e.target.value })} placeholder="Full name Adv" required /></div>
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
            <div className="field"><label htmlFor="pn">President's name</label><input id="pn" className="input" value={pm.name ?? ''} onChange={(e) => patch('presidentMessage')({ name: e.target.value })} placeholder="Full name Adv" /></div>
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
            {work.executiveCommittee.map((m, i) => {
              const upd = (p) => setBlock('executiveCommittee')((x) => x.map((y, j) => (j === i ? { ...y, ...p } : y)));
              return (
                <div key={i} className="exec-row">
                  <div className="exec-row__face">
                    <div className="exec-row__photo"><PersonPhoto name={m.name} photo={m.photo} /></div>
                    {m.photo && <button type="button" className="exec-row__unphoto" aria-label="Remove photo" title="Remove photo" onClick={() => upd({ photo: undefined })}><X /></button>}
                  </div>
                  <input className="input" value={m.name ?? ''} onChange={(e) => upd({ name: e.target.value })} aria-label="Executive member name" placeholder="Full name Adv" />
                  <div className="exec-row__actions">
                    <PhotoButton label={m.photo ? 'Change photo' : 'Upload photo'} onUploaded={(url) => upd({ photo: url })} />
                    <button type="button" className="btn btn--icon" style={{ height: 44, width: 44 }} aria-label="Remove member" title="Remove member" onClick={() => setBlock('executiveCommittee')((x) => x.filter((_, j) => j !== i))}><Trash2 /></button>
                  </div>
                </div>
              );
            })}
            <div><button type="button" className="btn btn--ghost" onClick={() => setBlock('executiveCommittee')((x) => [...x, { name: '', role: 'Executive Member' }])}><Plus /> Add executive member</button></div>
            <p className="muted" style={{ fontSize: 'var(--fs-sm)', margin: 0 }}>Photos: JPG, PNG or WebP, up to 8 MB. A head-and-shoulders photo looks best. After uploading, press <b>Save changes</b> to publish.</p>
            <p className="muted" style={{ fontSize: 'var(--fs-sm)' }}>Photo albums are managed in <Link to="/admin/gallery">Photo Gallery</Link>.</p>
          </div>
        )}

        {tab === 'past' && (<>
          <Rows items={work.pastOfficeBearers} onChange={setBlock('pastOfficeBearers')} blank={{ term: '', president: '', secretary: '' }} addLabel="Add a term" cols="120px 1fr 1fr">
            {(p, upd) => (<>
              <div className="field"><label>Term</label><input className="input mono" value={p.term ?? ''} onChange={(e) => upd({ term: e.target.value })} placeholder="2025–26" /></div>
              <PastPerson label="President" name={p.president} photo={p.presidentPhoto} onName={(v) => upd({ president: v })} onPhoto={(url) => upd({ presidentPhoto: url })} />
              <PastPerson label="Secretary" name={p.secretary} photo={p.secretaryPhoto} onName={(v) => upd({ secretary: v })} onPhoto={(url) => upd({ secretaryPhoto: url })} />
            </>)}
          </Rows>
          <p className="muted" style={{ fontSize: 'var(--fs-sm)', margin: '14px 0 0' }}>Photos: JPG, PNG or WebP, up to 8 MB. They are shown small and round, so a close photo of the face looks best. After uploading, press <b>Save changes</b> to publish.</p>
        </>)}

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

        {tab === 'policies' && (
          <div className="grid" style={{ gap: 18 }}>
            <p className="muted" style={{ margin: 0, fontSize: 'var(--fs-sm)', maxWidth: 960 }}>
              Shown on the <a href="/policies" target="_blank" rel="noreferrer">Website policies</a> page (linked as “Disclaimer &amp; privacy” at the bottom of every page), in this order.
              Leave a blank line between paragraphs. Write <b>[office email]</b> where the Bar office’s email address should appear: it comes from <Link to="/admin/settings">Site Settings</Link>.
            </p>
            <PolicySections sections={work.policies.sections} onChange={(sections) => patch('policies')({ sections })} />
            <div className="field" style={{ maxWidth: 960 }}><label htmlFor="pol-credits">Photo credits: text above the table</label>
              <textarea id="pol-credits" className="textarea" rows={3} maxLength={1000} value={work.policies.creditsIntro ?? ''} onChange={(e) => patch('policies')({ creditsIntro: e.target.value })} />
              <span className="field__hint">The list of photographs is edited in the <button type="button" className="link-btn" style={{ padding: 0 }} onClick={() => setTab('credits')}>Photo credits</button> tab.</span>
            </div>
          </div>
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
