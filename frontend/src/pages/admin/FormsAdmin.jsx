import { useState } from 'react';
import { Pencil, Trash2, Upload } from 'lucide-react';
import { api, formData, useApi } from '../../lib/api';
import { fmtDate } from '../../lib/dates';
import { AppHead, Async, Drawer, useConfirm, useToast } from '../../components/ui';

export default function FormsAdmin() {
  const toast = useToast();
  const confirm = useConfirm();
  const q = useApi('/forms');
  const catsQ = useApi('/form-categories'); // FormCategory table
  const [form, setForm] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const remove = async (f) => {
    if (!(await confirm({ message: `Delete “${f.name}”? The PDF will be removed from the website.`, confirmLabel: 'Delete', danger: true }))) return;
    setBusyId(f.id);
    try {
      await api.del(`/forms/${f.id}`);
      toast('Form deleted.');
      q.setData((list) => list.filter((x) => x.id !== f.id));
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <AppHead title="Forms (PDF)" sub="Files listed on the public Important Forms page." actions={<button className="btn btn--primary" onClick={() => setForm({})}><Upload /> Upload form</button>} />
      <div className="card">
        <Async state={q}>
          {(list) => (list.length === 0 ? (
            <div className="empty"><p>No forms uploaded yet.</p></div>
          ) : (
            <div className="table-wrap">
              <table className="table table--stack">
                <thead><tr><th>Form</th><th>Category</th><th>Size</th><th>Updated</th><th /></tr></thead>
                <tbody>
                  {list.map((f) => (
                    <tr key={f.id}>
                      <td data-label=""><a href={f.url} target="_blank" rel="noreferrer" className="member-cell" style={{ color: 'inherit' }}><span className="pdf-icon" style={{ width: 32, height: 40, fontSize: 8, paddingBottom: 4 }}>PDF</span><span className="strong">{f.name}</span></a></td>
                      <td data-label="Category">{f.category}</td>
                      <td data-label="Size" className="mono">{f.size || '—'}{f.pages ? ` · ${f.pages} p.` : ''}</td>
                      <td data-label="Updated" className="mono">{fmtDate(f.updated)}</td>
                      <td data-label="" className="right" style={{ whiteSpace: 'nowrap' }}>
                        <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Edit or replace file" onClick={() => setForm(f)}><Pencil /></button>
                        <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Delete" disabled={busyId === f.id} onClick={() => remove(f)}><Trash2 /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </Async>
      </div>

      {form && <FormDrawer form={form} categories={catsQ.data?.categories} catsFailed={Boolean(catsQ.error)} onClose={() => setForm(null)} onSaved={() => { setForm(null); q.reload(); }} />}
    </>
  );
}

function FormDrawer({ form, categories, catsFailed, onClose, onSaved }) {
  const toast = useToast();
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [category, setCategory] = useState(form.category ?? '');
  const [catError, setCatError] = useState('');
  const editing = Boolean(form.id);
  // The categories from the database; a form whose category is no longer offered keeps it.
  const options = [...(categories ?? []), ...(form.category && !categories?.includes(form.category) ? [form.category] : [])];

  const submit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const fields = { name: f.get('name').trim(), category: f.get('category').trim(), file };
    setBusy(true);
    try {
      if (editing) await api.patch(`/forms/${form.id}`, formData(fields));
      else await api.post('/forms', formData(fields));
      toast(editing ? (file ? 'PDF replaced.' : 'Form updated.') : 'Form published.');
      onSaved();
    } catch (err) {
      const d = Array.isArray(err.details) ? err.details.find((x) => x.field === 'category') : null;
      if (d) setCatError(d.message); else toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer title={editing ? 'Edit form' : 'Upload form'} onClose={onClose}
      footer={<><button className="btn" type="button" onClick={onClose}>Cancel</button><button className="btn btn--primary" type="submit" form="form-form" disabled={busy || (!editing && !file)}>{busy ? 'Saving…' : editing ? 'Save' : 'Publish'}</button></>}>
      <form id="form-form" className="form-grid" onSubmit={submit}>
        <div className="field span-2"><label htmlFor="fa-n">Form name</label><input id="fa-n" name="name" className="input" required maxLength={160} defaultValue={form.name} placeholder="e.g. Application for adjournment" /></div>
        <div className="field span-2"><label htmlFor="fa-c">Category</label>
          <select id="fa-c" name="category" className="select" required value={category} aria-invalid={catError ? true : undefined} aria-describedby={catError || catsFailed ? 'fa-c-msg' : undefined}
            onChange={(e) => { setCategory(e.target.value); setCatError(''); }}>
            <option value="" disabled>{categories ? 'Choose a category…' : catsFailed ? 'Categories could not be loaded' : 'Loading categories…'}</option>
            {options.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          {catError
            ? <span id="fa-c-msg" className="field__error">{catError}</span>
            : catsFailed && <span id="fa-c-msg" className="field__error">Could not load the categories. Close this and try again.</span>}
        </div>
        <label className="dropzone span-2">
          <input type="file" accept="application/pdf" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          <Upload /><strong>{file ? file.name : editing ? 'Replace the PDF (optional)' : 'Choose a PDF'}</strong><span>{editing && !file ? `Current file: ${form.size || ''}${form.pages ? `, ${form.pages} pages` : ''}` : 'PDF only · up to 10 MB'}</span>
        </label>
      </form>
    </Drawer>
  );
}
