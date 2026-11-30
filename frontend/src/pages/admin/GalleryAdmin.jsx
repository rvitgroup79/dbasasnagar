import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, Eye, FolderPlus, ImagePlus, Trash2 } from 'lucide-react';
import { albums } from '../../data/association';
import { AppHead, Drawer, useToast } from '../../components/ui';

export default function GalleryAdmin() {
  const toast = useToast();
  const [open, setOpen] = useState(null);
  const [creating, setCreating] = useState(false);
  const album = albums.find((a) => a.id === open);

  if (album) {
    return (
      <>
        <button className="link-arrow" style={{ color: 'var(--muted)', marginBottom: 18, background: 'none', border: 0 }} onClick={() => setOpen(null)}><ArrowLeft /> All albums</button>
        <AppHead title={album.title} sub={`${album.photos.length} photos · ${album.credit}`}
          actions={<><Link className="btn" to={`/gallery/${album.id}`}><Eye /> View on website</Link><label className="btn btn--primary"><input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => e.target.files?.length && toast(`${e.target.files.length} photo(s) uploaded (sample).`)} /><ImagePlus /> Add photos</label></>} />
        <div className="admin-photos">
          {album.photos.map((p) => (
            <div key={p.src} className="card">
              <img src={p.src} alt="" />
              <div className="admin-photos__bar">
                <input className="input input--sm" defaultValue={p.title} aria-label="Caption" />
                <button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Delete photo"><Trash2 /></button>
              </div>
            </div>
          ))}
        </div>
      </>
    );
  }

  return (
    <>
      <AppHead title="Photo Gallery" sub="Albums shown on the Gallery page. Open an album to add or remove photos."
        actions={<button className="btn btn--primary" onClick={() => setCreating(true)}><FolderPlus /> New album</button>} />
      <div className="album-grid album-grid--admin">
        {albums.map((a) => (
          <button key={a.id} className="album" onClick={() => setOpen(a.id)}>
            <img src={a.cover} alt="" loading="lazy" />
            <span className="album__body"><strong>{a.title}</strong><span>{a.photos.length} photos</span></span>
          </button>
        ))}
      </div>
      {creating && (
        <Drawer title="New album" onClose={() => setCreating(false)}
          footer={<><button className="btn" onClick={() => setCreating(false)}>Cancel</button><button className="btn btn--primary" onClick={() => { setCreating(false); toast('Album created.'); }}>Create album</button></>}>
          <div className="form-grid">
            <div className="field span-2"><label>Album name</label><input className="input" placeholder="e.g. Republic Day 2027" /></div>
            <div className="field"><label>Date</label><input className="input" type="date" /></div>
            <div className="field"><label>Link to event (optional)</label><select className="select"><option>None</option><option>Annual General Meeting</option><option>Lohri celebrations</option></select></div>
            <label className="dropzone span-2"><input type="file" accept="image/*" multiple className="sr-only" /><ImagePlus /><strong>Add photos</strong><span>You can choose many photos at once</span></label>
          </div>
        </Drawer>
      )}
    </>
  );
}
