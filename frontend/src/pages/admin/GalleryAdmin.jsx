import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, Check, Eye, FolderPlus, ImagePlus, Pencil, Trash2 } from 'lucide-react';
import { api, formData, useApi } from '../../lib/api';
import { AppHead, Async, Drawer, useConfirm, useToast } from '../../components/ui';

const MAX_PER_UPLOAD = 20;

// The same rules (and messages) as the API (backend routes/site.js and middleware/upload.js),
// checked here first so each problem shows under its own field.
const ALBUM_FIELDS = ['title', 'date', 'credit']; // form order: the first problem gets the cursor
const ALBUM_NAME_MSG = 'Enter the album name, e.g. Republic Day 2027.';
const PHOTO_TYPES = ['jpg', 'jpeg', 'png', 'webp'];
const PHOTO_MAX_MB = 8;
const MB = 1024 * 1024;
const nameKey = (s) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** Why a file cannot go in the gallery, or null. */
function photoProblem(file) {
  const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '';
  if (!PHOTO_TYPES.includes(ext)) return 'not a JPG, PNG or WebP image';
  if (file.size > PHOTO_MAX_MB * MB) return `${(file.size / MB).toFixed(1)} MB, over the ${PHOTO_MAX_MB} MB limit`;
  if (!file.size) return 'the file is empty';
  return null;
}

/** The chosen files that can be uploaded, and a message naming the ones left out ('' if none). */
function usablePhotos(files) {
  const good = [];
  const bad = [];
  for (const f of files) {
    const p = photoProblem(f);
    if (p) bad.push(`${f.name} (${p})`); else good.push(f);
  }
  return { good, leftOut: bad.length ? `Left out ${bad.length === 1 ? '1 file' : `${bad.length} files`}: ${bad.join('; ')}.` : '' };
}

/** → { field: message } */
function checkAlbum({ title, date, credit }, albums, selfId) {
  const e = {};
  if (!/[\p{L}\p{N}]/u.test(title)) e.title = ALBUM_NAME_MSG;
  else if (title.length > 160) e.title = 'Use at most 160 characters.';
  else {
    const same = albums.find((a) => a.id !== selfId && nameKey(a.title) === nameKey(title));
    if (same) e.title = `There is already an album called “${same.title}”. Choose another name, or open that album to add photos.`;
  }
  if (date.length > 20) e.date = 'Use at most 20 characters.';
  if (credit.length > 300) e.credit = 'Use at most 300 characters.';
  return e;
}

/** Upload in batches of 20 (the server's limit per request). */
async function uploadPhotos(albumId, files) {
  let album;
  for (let i = 0; i < files.length; i += MAX_PER_UPLOAD) {
    album = await api.post(`/gallery/${encodeURIComponent(albumId)}/photos`, formData({ photos: files.slice(i, i + MAX_PER_UPLOAD) }));
  }
  return album;
}

export default function GalleryAdmin() {
  const q = useApi('/gallery');
  const [open, setOpen] = useState(null);
  const [form, setForm] = useState(null);
  const album = q.data?.find((a) => a.id === open);

  const replaceAlbum = (a) => q.setData((list) => list.map((x) => (x.id === a.id ? a : x)));

  if (album) {
    return (
      <>
        <AlbumView album={album} onBack={() => setOpen(null)} onEdit={() => setForm(album)} onChange={replaceAlbum} reload={q.reload}
          onDeleted={() => { setOpen(null); q.reload(); }} />
        {form && <AlbumForm album={form} albums={q.data} onClose={() => setForm(null)} onSaved={(a) => { setForm(null); replaceAlbum(a); }} />}
      </>
    );
  }

  return (
    <>
      <AppHead title="Photo Gallery" sub="Albums shown on the Gallery page. Open an album to add or remove photos."
        actions={<button className="btn btn--primary" onClick={() => setForm({})}><FolderPlus /> New album</button>} />
      <Async state={q}>
        {(albums) => (albums.length === 0 ? (
          <div className="card"><div className="empty"><p>No albums yet. Create one and add photos.</p></div></div>
        ) : (
          <div className="album-grid album-grid--admin">
            {albums.map((a) => (
              <button key={a.id} className="album" onClick={() => setOpen(a.id)}>
                {a.cover ? <img src={a.cover} alt="" loading="lazy" /> : <span style={{ display: 'block', aspectRatio: '4 / 3', background: 'var(--line)' }} />}
                <span className="album__body"><strong>{a.title}</strong><span>{a.count} photos</span></span>
              </button>
            ))}
          </div>
        ))}
      </Async>
      {form && <AlbumForm album={form} albums={q.data ?? []} onClose={() => setForm(null)} onSaved={(a) => { setForm(null); q.reload(); if (!form.id) setOpen(a.id); }} />}
    </>
  );
}

function AlbumView({ album, onBack, onEdit, onChange, reload, onDeleted }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(null);

  const add = async (e) => {
    const chosen = [...(e.target.files || [])];
    e.target.value = '';
    if (!chosen.length) return;
    const { good: files, leftOut } = usablePhotos(chosen); // wrong type or too big: left out, named in a message
    if (leftOut) toast.error(files.length ? `${leftOut} The other ${files.length} will be uploaded.` : `${leftOut} Choose JPG, PNG or WebP photos up to ${PHOTO_MAX_MB} MB each.`);
    if (!files.length) return;
    setUploading(true);
    try {
      onChange(await uploadPhotos(album.id, files));
      toast(`${files.length} photo(s) uploaded.`);
    } catch (err) {
      toast.error(err);
      reload();
    } finally {
      setUploading(false);
    }
  };

  // The cover is one of the album's photos (the first one, until another is chosen): the Gallery page
  // shows it for the album, and it is also one of the photos inside.
  const coverShown = album.photos.some((p) => p.src === album.cover);
  const makeCover = async (p) => {
    setBusy(p.id);
    try {
      onChange(await api.patch(`/gallery/${encodeURIComponent(album.id)}`, { cover: p.src }));
      toast('Cover changed. The Gallery page now shows this photo for the album.');
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  const delPhoto = async (p) => {
    const isCover = p.src === album.cover;
    const message = !isCover ? 'Delete this photo from the gallery?'
      : album.photos.length > 1 ? 'This photo is the album’s cover. Delete it? The next photo will become the cover.'
        : 'This is the album’s only photo and its cover. Delete it? The album will have no cover until you add photos.';
    if (!(await confirm({ message, confirmLabel: 'Delete', danger: true }))) return;
    setBusy(p.id);
    try {
      await api.del(`/gallery/${encodeURIComponent(album.id)}/photos/${p.id}`);
      toast('Photo deleted.');
      reload();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  const delAlbum = async () => {
    if (!(await confirm({ message: `Delete the album “${album.title}” and all ${album.count} photos? This cannot be undone.`, confirmLabel: 'Delete', danger: true }))) return;
    setBusy('album');
    try {
      await api.del(`/gallery/${encodeURIComponent(album.id)}`);
      toast('Album deleted.');
      onDeleted();
    } catch (err) {
      toast.error(err);
      setBusy(null);
    }
  };

  return (
    <>
      <button className="link-arrow" style={{ color: 'var(--muted)', marginBottom: 18, background: 'none', border: 0 }} onClick={onBack}><ArrowLeft /> All albums</button>
      <AppHead title={album.title} sub={[`${album.count} photos`, album.date, album.credit].filter(Boolean).join(' · ')}
        actions={<>
          <Link className="btn" to={`/gallery/${album.id}`}><Eye /> View on website</Link>
          <button className="btn" onClick={onEdit}><Pencil /> Edit album</button>
          <button className="btn" disabled={busy === 'album'} onClick={delAlbum}><Trash2 /> Delete album</button>
          <label className="btn btn--primary" aria-disabled={uploading} style={{ cursor: uploading ? 'wait' : 'pointer' }}>
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" disabled={uploading} onChange={add} /><ImagePlus /> {uploading ? 'Uploading…' : 'Add photos'}
          </label>
        </>} />
      {album.photos.length === 0 ? (
        <div className="card"><div className="empty"><p>This album has no photos yet. Use “Add photos” — you can choose many at once.</p></div></div>
      ) : (
        <>
          <p className="muted" style={{ margin: '0 0 14px', fontSize: 'var(--fs-sm)' }}>
            {coverShown
              ? <>The photo marked <strong>Cover</strong> is shown for this album on the Gallery page. It is also one of the album’s photos. To use another photo, click <strong>Make cover</strong> on it.</>
              : <>None of these photos is the album’s cover yet. Click <strong>Make cover</strong> on the one the Gallery page should show for this album.</>}
          </p>
          <div className="admin-photos">
            {album.photos.map((p) => (
              <PhotoCard key={p.id} albumId={album.id} photo={p} isCover={p.src === album.cover} busy={busy === p.id}
                onMakeCover={() => makeCover(p)} onDelete={() => delPhoto(p)} />
            ))}
          </div>
        </>
      )}
    </>
  );
}

function PhotoCard({ albumId, photo, isCover, busy, onMakeCover, onDelete }) {
  const toast = useToast();
  const [title, setTitle] = useState(photo.title || '');
  const [saved, setSaved] = useState(photo.title || '');
  const [saving, setSaving] = useState(false);
  const changed = title.trim() !== saved;

  const save = async () => {
    setSaving(true);
    try {
      const r = await api.patch(`/gallery/${encodeURIComponent(albumId)}/photos/${photo.id}`, { title: title.trim() });
      setSaved(r.title || '');
      toast('Caption saved.');
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`card${isCover ? ' is-cover' : ''}`}>
      <img src={photo.src} alt={photo.title || ''} loading="lazy" />
      {isCover
        ? <span className="badge badge--sandstone admin-photos__tag">Cover</span>
        : <button type="button" className="btn btn--sm admin-photos__tag" disabled={busy} onClick={onMakeCover}>Make cover</button>}
      <div className="admin-photos__bar">
        <input className="input input--sm" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && changed && save()} placeholder="Caption" aria-label="Caption" maxLength={200} />
        {changed && <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Save caption" disabled={saving} onClick={save}><Check /></button>}
        <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Delete photo" disabled={busy} onClick={onDelete}><Trash2 /></button>
      </div>
    </div>
  );
}

function AlbumForm({ album, albums, onClose, onSaved }) {
  const toast = useToast();
  const [files, setFiles] = useState([]);
  const [leftOut, setLeftOut] = useState(''); // chosen files that cannot be used, by name
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const formRef = useRef(null);

  const clearError = (k) => fieldErrors[k] && setFieldErrors((errs) => { const n = { ...errs }; delete n[k]; return n; });
  // Mark the fields and put the cursor in the first one.
  const showFieldErrors = (errs) => {
    setFieldErrors(errs);
    const first = ALBUM_FIELDS.find((k) => errs[k]);
    requestAnimationFrame(() => formRef.current?.elements.namedItem(first)?.focus?.());
  };
  const invalid = (k) => (fieldErrors[k] ? { 'aria-invalid': true, 'aria-describedby': `al-err-${k}` } : {});
  const errorFor = (k) => fieldErrors[k] && <span id={`al-err-${k}`} className="field__error">{fieldErrors[k]}</span>;

  const choosePhotos = (e) => {
    const { good, leftOut: msg } = usablePhotos([...(e.target.files || [])]);
    e.target.value = ''; // so the same photos can be chosen again
    setFiles(good);
    setLeftOut(msg);
  };
  const removePhotos = () => { setFiles([]); setLeftOut(''); };

  const submit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const body = { title: f.get('title').trim(), date: f.get('date').trim(), credit: f.get('credit').trim() };
    const errs = checkAlbum(body, albums, album.id);
    if (Object.keys(errs).length) { showFieldErrors(errs); return; }
    setBusy(true);
    try {
      let a = album.id ? await api.patch(`/gallery/${encodeURIComponent(album.id)}`, body) : await api.post('/gallery', body);
      if (files.length) {
        try {
          a = await uploadPhotos(a.id, files);
        } catch (err) {
          toast.error(`Album saved, but the photos could not be uploaded: ${err.message}`);
          onSaved(a);
          return;
        }
      }
      toast(album.id ? 'Album updated.' : `Album created${files.length ? ` with ${files.length} photo(s)` : ''}.`);
      onSaved(a);
    } catch (err) {
      // Field problems (and "already an album with this name") go under their fields; anything else in a toast.
      const details = Array.isArray(err.details) ? err.details : [];
      if (details.length && details.every((d) => ALBUM_FIELDS.includes(d.field))) {
        const errs2 = {};
        details.forEach((d) => { errs2[d.field] ??= d.message; });
        showFieldErrors(errs2);
      } else {
        toast.error(err);
      }
    } finally {
      setBusy(false);
    }
  };

  const req = <span className="req" aria-hidden="true">*</span>;
  return (
    <Drawer title={album.id ? 'Edit album' : 'New album'} subtitle="Fields marked * are required" onClose={onClose}
      footer={<><button className="btn" type="button" onClick={onClose} disabled={busy}>Cancel</button><button className="btn btn--primary" type="submit" form="album-form" disabled={busy}>{busy ? 'Saving…' : album.id ? 'Save' : 'Create album'}</button></>}>
      <form id="album-form" ref={formRef} className="form-grid" onSubmit={submit} noValidate>
        <div className="field span-2"><label htmlFor="al-t">Album name{req}</label>
          <input id="al-t" name="title" className="input" required maxLength={160} defaultValue={album.title} placeholder="e.g. Republic Day 2027" onChange={() => clearError('title')} {...invalid('title')} />
          {errorFor('title')}
        </div>
        <div className="field"><label htmlFor="al-d">Date (optional)</label>
          <input id="al-d" name="date" className="input" maxLength={20} defaultValue={album.date} placeholder="e.g. January 2027" onChange={() => clearError('date')} {...invalid('date')} />
          {errorFor('date')}
        </div>
        <div className="field"><label htmlFor="al-c">Photo credit (optional)</label>
          <input id="al-c" name="credit" className="input" maxLength={300} defaultValue={album.credit} placeholder="e.g. Photos: Bar office" onChange={() => clearError('credit')} {...invalid('credit')} />
          {errorFor('credit')}
        </div>
        {!album.id && (
          <div className="field span-2">
            <label className="dropzone">
              <input type="file" name="photos" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={choosePhotos}
                {...(leftOut && { 'aria-describedby': 'al-photos-msg' })} />
              <ImagePlus />
              <strong>{files.length ? `${files.length} photo${files.length === 1 ? '' : 's'} chosen` : 'Add photos'}</strong>
              <span>{files.length ? 'Click to choose different photos' : 'You can choose many photos at once'} · JPG, PNG or WebP up to {PHOTO_MAX_MB} MB each</span>
            </label>
            {leftOut && <span id="al-photos-msg" className="field__error">{leftOut}</span>}
            {files.length > 0 && <button type="button" className="link-btn" style={{ alignSelf: 'flex-start', padding: 0, fontSize: 'var(--fs-sm)' }} onClick={removePhotos}>Remove photos</button>}
          </div>
        )}
      </form>
    </Drawer>
  );
}
