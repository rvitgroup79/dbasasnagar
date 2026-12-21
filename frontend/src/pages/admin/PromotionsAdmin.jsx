import { useRef, useState } from 'react';
import { ImagePlus, Pencil, Plus, Trash2 } from 'lucide-react';
import { api, formData, useApi } from '../../lib/api';
import { fmtDate } from '../../lib/dates';
import { AppHead, Async, Drawer, useConfirm, useToast } from '../../components/ui';
import DateInput from '../../components/DateInput';

// Admin → Ads & Promotions: shown on the home page (above the Notice board) from the start date to the
// end date, while Active. The same rules (and messages) as the API (backend routes/site.js).
const FIELDS = ['title', 'message', 'startDate', 'endDate', 'image']; // form order: the first problem gets the cursor
const TITLE_MSG = 'Enter the title, e.g. Free health check-up camp.';
const REAL_DATE = 'Enter a real date as dd/mm/yyyy, e.g. 15/12/2026.';
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const PHOTO_TYPES = ['jpg', 'jpeg', 'png', 'webp'];
const PHOTO_MAX_MB = 8;

const STATE = {
  live: ['ok', 'Showing now'],
  scheduled: ['info', 'Scheduled'],
  ended: ['ink', 'Ended'],
  inactive: ['bad', 'Inactive'],
};

function photoProblem(file) {
  const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '';
  if (!PHOTO_TYPES.includes(ext)) return 'Choose a JPG, PNG or WebP image.';
  if (file.size > PHOTO_MAX_MB * 1024 * 1024) return `This image is ${(file.size / 1024 / 1024).toFixed(1)} MB. Use one under ${PHOTO_MAX_MB} MB.`;
  if (!file.size) return 'This file is empty. Choose another image.';
  return null;
}

/** → { field: message } */
function check(f, image) {
  const e = {};
  if (!/[\p{L}\p{N}]/u.test(f.title)) e.title = TITLE_MSG;
  else if (f.title.length > 120) e.title = 'Use at most 120 characters.';
  if (f.message.length > 600) e.message = 'Use at most 600 characters.';
  if (!f.startDate) e.startDate = 'Choose the start date.';
  else if (!ISO_DATE.test(f.startDate)) e.startDate = REAL_DATE;
  if (!f.endDate) e.endDate = 'Choose the end date.';
  else if (!ISO_DATE.test(f.endDate)) e.endDate = REAL_DATE;
  else if (!e.startDate && f.endDate < f.startDate) e.endDate = 'The end date can’t be before the start date.';
  const photo = image && photoProblem(image);
  if (photo) e.image = photo;
  return e;
}

export default function PromotionsAdmin() {
  const toast = useToast();
  const confirm = useConfirm();
  const q = useApi('/promotions?all=1');
  const [form, setForm] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const remove = async (p) => {
    if (!(await confirm({ message: `Delete “${p.title}”? It will be removed from the website.`, confirmLabel: 'Delete', danger: true }))) return;
    setBusyId(p.id);
    try {
      await api.del(`/promotions/${p.id}`);
      toast('Deleted.');
      q.setData((list) => list.filter((x) => x.id !== p.id));
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <AppHead title="Ads & Promotions" sub="Shown on the home page, above the Notice board, from the start date to the end date while Active."
        actions={<button className="btn btn--primary" onClick={() => setForm({})}><Plus /> Add ad</button>} />
      <div className="card">
        <Async state={q}>
          {(list) => (list.length === 0 ? (
            <div className="empty"><p>No ads yet. Add the first one.</p></div>
          ) : (
            <div className="table-wrap">
              <table className="table table--stack">
                <thead><tr><th>Ad</th><th>Start date</th><th>End date</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {list.map((p) => (
                    <tr key={p.id}>
                      <td data-label=""><div className="member-cell">{p.image ? <img src={p.image} alt="" className="thumb" /> : <span className="thumb" style={{ background: 'var(--line)' }} />}<span><span className="strong">{p.title}</span>{p.message && <span className="sub promo-admin__msg">{p.message}</span>}</span></div></td>
                      <td data-label="Start date" className="mono">{fmtDate(p.startDate)}</td>
                      <td data-label="End date" className="mono">{fmtDate(p.endDate)}</td>
                      <td data-label="Status"><span className={`badge badge--${STATE[p.state][0]}`}>{STATE[p.state][1]}</span></td>
                      <td data-label="" className="right" style={{ whiteSpace: 'nowrap' }}>
                        <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Edit" onClick={() => setForm(p)}><Pencil /></button>
                        <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Delete" disabled={busyId === p.id} onClick={() => remove(p)}><Trash2 /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </Async>
      </div>

      {form && <PromotionForm promo={form} onClose={() => setForm(null)} onSaved={() => { setForm(null); q.reload(); }} />}
    </>
  );
}

function PromotionForm({ promo, onClose, onSaved }) {
  const toast = useToast();
  const [startDate, setStartDate] = useState(promo.startDate ?? '');
  const [endDate, setEndDate] = useState(promo.endDate ?? '');
  const [image, setImage] = useState(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const formRef = useRef(null);

  const clearError = (k) => fieldErrors[k] && setFieldErrors((errs) => { const n = { ...errs }; delete n[k]; return n; });
  const showFieldErrors = (errs) => {
    setFieldErrors(errs);
    const first = FIELDS.find((k) => errs[k]);
    requestAnimationFrame(() => {
      let el = formRef.current?.elements.namedItem(first);
      if (el?.type === 'hidden') el = el.parentElement.querySelector('input:not([type=hidden])');
      el?.focus?.();
    });
  };
  const invalid = (k) => (fieldErrors[k] ? { 'aria-invalid': true, 'aria-describedby': `pr-err-${k}` } : {});
  const errorFor = (k) => fieldErrors[k] && <span id={`pr-err-${k}`} className="field__error">{fieldErrors[k]}</span>;

  const chooseImage = (e) => {
    const chosen = e.target.files?.[0] || null;
    e.target.value = '';
    setImage(chosen);
    setRemoveImage(false);
    const problem = chosen && photoProblem(chosen);
    if (problem) setFieldErrors((errs) => ({ ...errs, image: problem })); else clearError('image');
  };
  const current = !image && !removeImage && promo.image;

  const submit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const fields = {
      title: f.get('title').trim(),
      message: f.get('message').trim(),
      startDate,
      endDate,
      active: f.get('active') === 'true',
    };
    const errs = check(fields, image);
    if (Object.keys(errs).length) { showFieldErrors(errs); return; }
    setBusy(true);
    try {
      const body = formData({ ...fields, image, removeImage: removeImage ? 'true' : undefined });
      if (promo.id) await api.patch(`/promotions/${promo.id}`, body);
      else await api.post('/promotions', body);
      toast(fields.active ? 'Saved. It shows on the home page between the start and end dates.' : 'Saved as Inactive: not shown on the website.');
      onSaved();
    } catch (err) {
      const details = Array.isArray(err.details) ? err.details : [];
      if (details.length && details.every((d) => FIELDS.includes(d.field))) {
        const errs2 = {};
        details.forEach((d) => { errs2[d.field] ??= d.message; });
        showFieldErrors(errs2);
      } else if (!details.length && image && /file/i.test(err.message)) {
        showFieldErrors({ image: err.message });
      } else {
        toast.error(err);
      }
    } finally {
      setBusy(false);
    }
  };

  const req = <span className="req" aria-hidden="true">*</span>;
  return (
    <Drawer title={promo.id ? 'Edit ad' : 'Add ad'} subtitle="Fields marked * are required" onClose={onClose}
      footer={<><button className="btn" type="button" onClick={onClose} disabled={busy}>Cancel</button><button className="btn btn--primary" type="submit" form="pr-form" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></>}>
      <form id="pr-form" ref={formRef} className="form-grid" onSubmit={submit} noValidate>
        <div className="field span-2">
          <label className={`dropzone${fieldErrors.image ? ' dropzone--invalid' : ''}`}>
            <input type="file" name="image" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" className="sr-only" onChange={chooseImage} {...invalid('image')} />
            {current ? <img src={promo.image} alt="" className="thumb" /> : <ImagePlus />}
            <strong>{image ? image.name : current ? 'Replace banner' : 'Banner image'}</strong><span>Wide banner, best 1200 × 400 px (3 : 1) · JPG, PNG or WebP · up to {PHOTO_MAX_MB} MB · a taller image shows its top part; Read more shows it whole</span>
          </label>
          {errorFor('image')}
          {(image || current) && <button type="button" className="link-btn" style={{ alignSelf: 'flex-start', padding: 0, fontSize: 'var(--fs-sm)' }} onClick={() => { if (image) setImage(null); else setRemoveImage(true); clearError('image'); }}>{image && promo.image && !removeImage ? 'Keep the current banner' : 'Remove banner'}</button>}
        </div>
        <div className="field span-2"><label htmlFor="pr-t">Title{req}</label>
          <input id="pr-t" name="title" className="input" required maxLength={120} defaultValue={promo.title} placeholder="e.g. Free health check-up camp" onChange={() => clearError('title')} {...invalid('title')} />
          {errorFor('title')}
        </div>
        <div className="field span-2"><label htmlFor="pr-m">Message</label>
          <textarea id="pr-m" name="message" className="textarea" rows={4} maxLength={600} defaultValue={promo.message ?? ''} placeholder="A few lines about the offer or event" onChange={() => clearError('message')} {...invalid('message')} />
          {errorFor('message')}
        </div>
        <div className="field"><label htmlFor="pr-s">Start date{req}</label>
          <DateInput id="pr-s" name="startDate" required value={startDate} onChange={(v) => { setStartDate(v); clearError('startDate'); clearError('endDate'); }} {...invalid('startDate')} />
          {errorFor('startDate')}
        </div>
        <div className="field"><label htmlFor="pr-e">End date{req}</label>
          <DateInput id="pr-e" name="endDate" required value={endDate} onChange={(v) => { setEndDate(v); clearError('endDate'); }} {...invalid('endDate')} />
          {errorFor('endDate')}
        </div>
        <div className="field span-2"><label htmlFor="pr-a">Status</label>
          <select id="pr-a" name="active" className="select" defaultValue={promo.active === false ? 'false' : 'true'}>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
          <span className="field__hint">Active ads show on the home page only from the start date to the end date.</span>
        </div>
      </form>
    </Drawer>
  );
}
