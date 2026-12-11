// Admin panel → My Account: the signed-in Bar office user's own contact details,
// photo and password. Uses the same API as the advocate's My Profile
// (GET/PATCH /api/me, POST /api/me/photo, POST /api/auth/change-password).
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { BookOpen, KeyRound, Save } from 'lucide-react';
import { api, formData, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { adv, initials } from '../../lib/format';
import { NotificationsCard } from '../../components/Notifications';
import { AppHead, Async, useToast } from '../../components/ui';
import { ChangePassword } from '../advocate/Profile';

export default function MyAccount() {
  const q = useApi('/me');
  return <Async state={q}>{(m) => <AccountForm key={m.id} m={m} onSaved={(x) => q.setData((old) => ({ ...old, ...x }))} />}</Async>;
}

function AccountForm({ m, onSaved }) {
  const toast = useToast();
  const { refresh } = useAuth();
  const [f, setF] = useState({ name: m.name || '', mobile: m.mobile || '', email: m.email || '' });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pw, setPw] = useState(null);
  const fileRef = useRef(null);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const name = m.enrolment ? adv(m.name) : m.name; // as saved (shown on the photo card)
  const roleLabel = `${m.roleLabel}${m.role === 'PRESIDENT' ? ' · Super admin' : ''}`;
  const login = m.username || m.enrolment || m.mobile || '—';

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      // Empty mobile/email are left out: they are also sign-in names, so they can't be cleared here.
      const saved = await api.patch('/me', { name: f.name.trim(), mobile: f.mobile.trim() || undefined, email: f.email.trim() || undefined });
      onSaved(saved);
      setF({ name: saved.name || '', mobile: saved.mobile || '', email: saved.email || '' });
      await refresh(); // sidebar shows the new name
      toast('Your details are saved.');
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const saved = await api.post('/me/photo', formData({ photo: file }));
      onSaved(saved);
      await refresh(); // the sidebar shows the new photo straight away
      toast('Photo updated.');
    } catch (err) {
      toast.error(err);
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <AppHead title="My Account" sub="Your sign-in details, photo and password." />
      <div className="split">
        <form className="card" onSubmit={save}>
          <div className="card__head"><h3>Your details</h3></div>
          <div className="card__pad form-grid">
            <div className="field span-2"><label htmlFor="a-n">Name</label><input id="a-n" className="input" value={f.name} onChange={set('name')} required maxLength={120} autoComplete="name" />{m.enrolment && <span className="field__hint">Use your name as on your enrolment certificate.</span>}</div>
            <div className="field"><label htmlFor="a-l">Login</label><input id="a-l" className="input mono" value={login} disabled /><span className="field__hint">You can also sign in with your mobile or email.</span></div>
            <div className="field"><label htmlFor="a-r">Role</label><input id="a-r" className="input" value={roleLabel} disabled /></div>
            <div className="field"><label htmlFor="a-m">Mobile</label><input id="a-m" className="input" type="tel" value={f.mobile} onChange={set('mobile')} maxLength={20} placeholder="+91" autoComplete="tel" /></div>
            <div className="field"><label htmlFor="a-e">Email</label><input id="a-e" className="input" type="email" value={f.email} onChange={set('email')} maxLength={120} autoComplete="email" /></div>
            <div className="span-2" style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn--primary" type="submit" disabled={busy}><Save /> {busy ? 'Saving…' : 'Save details'}</button>
            </div>
          </div>
        </form>

        <div className="grid">
          <div className="card card__pad" style={{ textAlign: 'center' }}>
            {m.photo
              ? <img src={m.photo} alt="" className="avatar avatar--lg" style={{ margin: '0 auto 12px', objectFit: 'cover' }} />
              : <span className="avatar avatar--lg" style={{ margin: '0 auto 12px' }}>{initials(m.name)}</span>}
            <strong className="serif" style={{ fontSize: '1.2rem' }}>{name}</strong>
            <div className="muted" style={{ fontSize: 12 }}>{roleLabel}</div>
            <input ref={fileRef} type="file" accept=".jpg,.jpeg,.png,.webp" hidden onChange={upload} />
            <button type="button" className="btn btn--sm" style={{ marginTop: 14 }} onClick={() => fileRef.current?.click()} disabled={uploading}>{uploading ? 'Uploading…' : m.photo ? 'Change photo' : 'Upload photo'}</button>
            <p className="muted" style={{ fontSize: 'var(--fs-xs)', margin: '10px 0 0' }}>JPG, PNG or WebP, up to 8 MB.</p>
          </div>
          <div className="card card__pad">
            <h4>Password</h4>
            <p className="muted" style={{ fontSize: 'var(--fs-sm)' }}>At least 8 characters. Change it after you are given a temporary password, or if someone else may know it.</p>
            <button type="button" className="btn" onClick={() => setPw({ current: '', next: '', confirm: '' })}><KeyRound /> Change password</button>
          </div>
          <NotificationsCard />
          {m.enrolment && (
            <div className="card card__pad">
              <h4>Member profile</h4>
              <p className="muted" style={{ fontSize: 'var(--fs-sm)' }}>Your chamber and e-Directory listing are in your e-Diary.</p>
              <Link to="/diary/profile" className="btn"><BookOpen /> Open My Profile</Link>
            </div>
          )}
        </div>
      </div>
      {pw && <ChangePassword value={pw} setValue={setPw} onClose={() => setPw(null)} />}
    </>
  );
}
