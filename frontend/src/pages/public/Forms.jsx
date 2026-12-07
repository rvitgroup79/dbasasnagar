import { Fragment, useState } from 'react';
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
          <div className="toolbar filter-toolbar" style={{ marginBottom: 24 }}>
            <div className="input-icon grow">
              <Search /><input className="input" placeholder="Search forms" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search forms" />
            </div>
            <div className="chip-row" role="group" aria-label="Category">
              {cats.map((c) => <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>)}
            </div>
          </div>

          <Async state={res}>{() => (<>
          <div className="form-list">
            {list.map((f) => {
              const parts = [f.category, f.pages && `${f.pages} ${f.pages > 1 ? 'pages' : 'page'}`, f.size].filter(Boolean);
              return (
                <div key={f.id} className="card form-item">
                  <span className="pdf-icon">PDF</span>
                  <div className="form-item__body">
                    <strong>{f.name}</strong>
                    <span>
                      {parts.map((part, i) => <Fragment key={i}>{i > 0 && ' · '}<span className="form-item__part">{part}</span></Fragment>)}
                      <span className="form-item__updated">Updated {fmtDate(f.updated)}</span>
                    </span>
                  </div>
                  <a className="btn btn--ghost btn--icon" href={fileFor(f)} target="_blank" rel="noreferrer" aria-label={`View ${f.name}`}><Eye /><span className="form-item__btn-text">View</span></a>
                  <a className="btn btn--icon" href={fileFor(f)} download={`${f.name}.pdf`} aria-label={`Download ${f.name}`}><Download /><span className="form-item__btn-text">Download</span></a>
                </div>
              );
            })}
          </div>
          {list.length === 0 && <div className="card empty"><Search /><p>{forms.length ? 'No forms match your search.' : 'No forms have been uploaded yet.'}</p></div>}
          </>)}</Async>
        </div>
      </section>
    </>
  );
}
