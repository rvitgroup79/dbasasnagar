import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, Check, Eye, FolderPlus, ImagePlus, Pencil, Trash2 } from 'lucide-react';
import { api, formData, useApi } from '../../lib/api';
import { AppHead, Async, Drawer, useConfirm, useToast } from '../../components/ui';

const MAX_PER_UPLOAD = 20;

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
        {form && <AlbumForm album={form} onClose={() => setForm(null)} onSaved={(a) => { setForm(null); replaceAlbum(a); }} />}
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
      {form && <AlbumForm album={form} onClose={() => setForm(null)} onSaved={(a) => { setForm(null); q.reload(); if (!form.id) setOpen(a.id); }} />}
    </>
  );
}

function AlbumView({ album, onBack, onEdit, onChange, reload, onDeleted }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(null);

  const add = async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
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

  const delPhoto = async (p) => {
    if (!(await confirm({ message: 'Delete this photo from the gallery?', confirmLabel: 'Delete', danger: true }))) return;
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
        <div className="admin-photos">
          {album.photos.map((p) => <PhotoCard key={p.id} albumId={album.id} photo={p} busy={busy === p.id} onDelete={() => delPhoto(p)} />)}
        </div>
      )}
    </>
  );
}

function PhotoCard({ albumId, photo, busy, onDelete }) {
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
    <div className="card">
      <img src={photo.src} alt={photo.title || ''} loading="lazy" />
      <div className="admin-photos__bar">
        <input className="input input--sm" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && changed && save()} placeholder="Caption" aria-label="Caption" maxLength={200} />
        {changed && <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Save caption" disabled={saving} onClick={save}><Check /></button>}
        <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Delete photo" disabled={busy} onClick={onDelete}><Trash2 /></button>
      </div>
    </div>
  );
}

function AlbumForm({ album, onClose, onSaved }) {
  const toast = useToast();
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const body = { title: f.get('title').trim(), date: f.get('date').trim(), credit: f.get('credit').trim() };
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
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer title={album.id ? 'Edit album' : 'New album'} onClose={onClose}
      footer={<><button className="btn" type="button" onClick={onClose}>Cancel</button><button className="btn btn--primary" type="submit" form="album-form" disabled={busy}>{busy ? 'Saving…' : album.id ? 'Save' : 'Create album'}</button></>}>
      <form id="album-form" className="form-grid" onSubmit={submit}>
        <div className="field span-2"><label htmlFor="al-t">Album name</label><input id="al-t" name="title" className="input" required maxLength={160} defaultValue={album.title} placeholder="e.g. Republic Day 2027" /></div>
        <div className="field"><label htmlFor="al-d">Date</label><input id="al-d" name="date" className="input" maxLength={20} defaultValue={album.date} placeholder="e.g. January 2027" /></div>
        <div className="field"><label htmlFor="al-c">Photo credit (optional)</label><input id="al-c" name="credit" className="input" maxLength={300} defaultValue={album.credit} placeholder="e.g. Photos: Bar office" /></div>
        {!album.id && (
          <label className="dropzone span-2">
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => setFiles([...(e.target.files || [])])} />
            <ImagePlus /><strong>{files.length ? `${files.length} photo(s) chosen` : 'Add photos'}</strong><span>You can choose many photos at once · JPG, PNG or WebP up to 8 MB each</span>
          </label>
        )}
      </form>
    </Drawer>
  );
}
