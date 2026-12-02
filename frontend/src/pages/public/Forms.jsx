import { useState } from 'react';
import { Download, Eye, Search } from 'lucide-react';
import { useApi } from '../../lib/api';
import { fmtDate } from '../../lib/dates';
import { Async, PageHero } from '../../components/ui';

const fileFor = (f) => f.url;

export default function Forms() {
  const res = useApi('/forms');
  const forms = res.data ?? [];
  const cats = ['All', ...new Set(forms.map((f) => f.category))];
  const [cat, setCat] = useState('All');
  const [q, setQ] = useState('');
  const list = forms.filter((f) => (cat === 'All' || f.category === cat) && f.name.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Important Forms' }]}
        eyebrow="Downloads"
        title="Important forms"
        lede="Formats in common use at the district courts and the association's own forms. All files are PDF and print on A4 / legal size."
      />
      <section className="section--tight">
        <div className="wrap">
          <div className="toolbar" style={{ marginBottom: 24 }}>
            <div className="input-icon grow" style={{ maxWidth: 360 }}>
              <Search /><input className="input" placeholder="Search forms" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search forms" />
            </div>
            {cats.map((c) => <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>)}
          </div>

          <Async state={res}>{() => (<>
          <div className="form-list">
            {list.map((f) => (
              <div key={f.id} className="card form-item">
                <span className="pdf-icon">PDF</span>
                <div className="form-item__body">
                  <strong>{f.name}</strong>
                  <span>{[f.category, f.pages && `${f.pages} ${f.pages > 1 ? 'pages' : 'page'}`, f.size, `Updated ${fmtDate(f.updated)}`].filter(Boolean).join(' · ')}</span>
                </div>
                <a className="btn btn--ghost btn--icon" href={fileFor(f)} target="_blank" rel="noreferrer" aria-label={`View ${f.name}`}><Eye /></a>
                <a className="btn btn--icon" href={fileFor(f)} download={`${f.name}.pdf`} aria-label={`Download ${f.name}`}><Download /></a>
              </div>
            ))}
          </div>
          {list.length === 0 && <div className="card empty"><Search /><p>{forms.length ? 'No forms match your search.' : 'No forms have been uploaded yet.'}</p></div>}
          </>)}</Async>
        </div>
      </section>
    </>
  );
}
