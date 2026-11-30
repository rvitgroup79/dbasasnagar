import { useState } from 'react';
import { Pencil, Trash2, Upload } from 'lucide-react';
import { forms as seed } from '../../data/misc';
import { fmtDate } from '../../lib/dates';
import { AppHead, Drawer, useToast } from '../../components/ui';

export default function FormsAdmin() {
  const toast = useToast();
  const [list, setList] = useState(seed);
  const [adding, setAdding] = useState(false);
  const [file, setFile] = useState(null);
  const cats = [...new Set(seed.map((f) => f.category))];

  return (
    <>
      <AppHead title="Forms (PDF)" sub="Files listed on the public Important Forms page." actions={<button className="btn btn--primary" onClick={() => setAdding(true)}><Upload /> Upload form</button>} />
      <div className="card">
        <div className="table-wrap">
          <table className="table table--stack">
            <thead><tr><th>Form</th><th>Category</th><th>Size</th><th>Updated</th><th /></tr></thead>
            <tbody>
              {list.map((f) => (
                <tr key={f.id}>
                  <td data-label=""><div className="member-cell"><span className="pdf-icon" style={{ width: 32, height: 40, fontSize: 8, paddingBottom: 4 }}>PDF</span><span className="strong">{f.name}</span></div></td>
                  <td data-label="Category">{f.category}</td>
                  <td data-label="Size" className="mono">{f.size}</td>
                  <td data-label="Updated" className="mono">{fmtDate(f.updated)}</td>
                  <td data-label="" className="right" style={{ whiteSpace: 'nowrap' }}>
                    <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Replace file"><Pencil /></button>
                    <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Delete" onClick={() => setList((x) => x.filter((y) => y.id !== f.id))}><Trash2 /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {adding && (
        <Drawer title="Upload form" onClose={() => setAdding(false)}
          footer={<><button className="btn" onClick={() => setAdding(false)}>Cancel</button><button className="btn btn--primary" disabled={!file} onClick={() => { setAdding(false); toast('Form published.'); }}>Publish</button></>}>
          <div className="form-grid">
            <div className="field span-2"><label htmlFor="fa-n">Form name</label><input id="fa-n" className="input" placeholder="e.g. Application for adjournment" /></div>
            <div className="field span-2"><label htmlFor="fa-c">Category</label><select id="fa-c" className="select">{cats.map((c) => <option key={c}>{c}</option>)}</select></div>
            <label className="dropzone span-2">
              <input type="file" accept="application/pdf" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] || null)} />
              <Upload /><strong>{file ? file.name : 'Choose a PDF'}</strong><span>PDF only · up to 10 MB</span>
            </label>
          </div>
        </Drawer>
      )}
    </>
  );
}
