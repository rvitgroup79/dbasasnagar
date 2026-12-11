import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { Eye, FileText, KeyRound, Save } from 'lucide-react';
import { BLOOD_GROUPS } from '../../config/constants';
import { api, formData, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { fmtDate } from '../../lib/dates';
import { adv, initials } from '../../lib/format';
import { MembershipFormModal } from '../../components/MembershipForm';
import { NotificationsCard } from '../../components/Notifications';
import { AppHead, Async, Modal, useToast } from '../../components/ui';

const toForm = (m) => ({
  chamber: m.chamberNo || '',
  mobile: m.mobile || '',
  email: m.email || '',
  languages: (m.languages || []).join(', '),
  focus: m.focus || '',
  address: m.address || '',
  residence: m.residence || '',
  bloodGroup: m.bloodGroup || '',
  showInDirectory: Boolean(m.showInDirectory),
});

export default function Profile() {
  const q = useApi('/me');
  return <Async state={q}>{(m) => <ProfileForm key={m.id} m={m} onSaved={(x) => q.setData((old) => ({ ...old, ...x }))} />}</Async>;
}

function ProfileForm({ m, onSaved }) {
  const toast = useToast();
  const { refresh } = useAuth();
  const [f, setF] = useState(() => toForm(m));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pw, setPw] = useState(null);
  const [form, setForm] = useState(null); // the BAR membership form: my record, as saved
  const fileRef = useRef(null);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const membership = m.membership || {};

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const saved = await api.patch('/me', {
        ...f,
        email: f.email.trim() || undefined,
        languages: f.languages.split(',').map((s) => s.trim()).filter(Boolean),
      });
      onSaved(saved);
      setF(toForm(saved));
      await refresh();
      toast('Profile saved. Changes to name or enrolment need Bar office approval.');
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
      await refresh();
      toast('Photo updated.');
    } catch (err) {
      toast.error(err);
    } finally {
      setUploading(false);
    }
  };

  const openForm = async () => { try { setForm(await api.get('/me/membership-form')); } catch (err) { toast.error(err); } };

  return (
    <>
      <AppHead
        title="My Profile"
        sub="This is how other members and the public see you in the e-Directory."
        actions={<>
          {m.enrolment && <button type="button" className="btn" onClick={openForm}><FileText /> Membership form</button>}
          <button type="button" className="btn" onClick={() => setPw({ current: '', next: '', confirm: '' })}><KeyRound /> Change password</button>
          <Link to={`/directory/${m.id}`} className="btn"><Eye /> View public profile</Link>
        </>}
      />
      <form className="split" onSubmit={save}>
        <div className="card">
          <div className="card__head"><h3>Your details</h3></div>
          <div className="card__pad form-grid">
            <div className="field span-2"><label htmlFor="p-n">Full name</label><input id="p-n" className="input" value={m.name} disabled /><span className="field__hint">Contact the Bar office to change your name.</span></div>
            <div className="field"><label htmlFor="p-e">Enrolment no.</label><input id="p-e" className="input mono" value={m.enrolment || ''} disabled /><span className="field__hint">Contact the Bar office to change this.</span></div>
            <div className="field"><label htmlFor="p-c">Chamber</label><input id="p-c" className="input" value={f.chamber} onChange={set('chamber')} maxLength={20} placeholder="41" /></div>
            <div className="field"><label htmlFor="p-m">Mobile</label><input id="p-m" className="input" type="tel" value={f.mobile} onChange={set('mobile')} required /></div>
            <div className="field"><label htmlFor="p-em">Email</label><input id="p-em" className="input" type="email" value={f.email} onChange={set('email')} /></div>
            <div className="field span-2"><label htmlFor="p-l">Languages</label><input id="p-l" className="input" value={f.languages} onChange={set('languages')} placeholder="Punjabi, Hindi, English" /></div>
            <div className="field span-2"><label htmlFor="p-f">Practice focus (shown on your card)</label><textarea id="p-f" className="textarea" rows={3} value={f.focus} onChange={set('focus')} maxLength={160} /></div>
            <div className="field span-2"><label htmlFor="p-ad">Office address</label><input id="p-ad" className="input" value={f.address} onChange={set('address')} maxLength={200} /></div>
            <div className="field"><label htmlFor="p-r">Residence (area)</label><input id="p-r" className="input" value={f.residence} onChange={set('residence')} maxLength={120} /></div>
            <div className="field"><label htmlFor="p-b">Blood group</label><select id="p-b" className="select" value={f.bloodGroup} onChange={set('bloodGroup')}><option value="">—</option>{BLOOD_GROUPS.map((b) => <option key={b}>{b}</option>)}{f.bloodGroup && !BLOOD_GROUPS.includes(f.bloodGroup) && <option>{f.bloodGroup}</option>}</select></div>
          </div>
        </div>
        <div className="grid">
          <div className="card card__pad" style={{ textAlign: 'center' }}>
            {m.photo
              ? <img src={m.photo} alt="" className="avatar avatar--lg" style={{ margin: '0 auto 12px', objectFit: 'cover' }} />
              : <span className="avatar avatar--lg" style={{ margin: '0 auto 12px' }}>{initials(m.name)}</span>}
            <strong className="serif" style={{ fontSize: '1.2rem' }}>{adv(m.name)}</strong>
            <div className="muted mono" style={{ fontSize: 12 }}>{[m.barMemberId, m.enrolment].filter(Boolean).join(' · ')}</div>
            {membership.type && <div style={{ marginTop: 10 }}><span className={`badge badge--plain badge--${membership.type === 'Regular' ? 'green' : 'gold'}`}>{membership.type} member</span></div>}
            {m.memberSinceDate && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>DBA member since {fmtDate(m.memberSinceDate)}</div>}
            {membership.type === 'Provisional' && membership.regularFrom && <div className="muted" style={{ fontSize: 12 }}>Regular from {fmtDate(membership.regularFrom)}</div>}
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={upload} />
            <button type="button" className="btn btn--sm" style={{ marginTop: 14 }} onClick={() => fileRef.current?.click()} disabled={uploading}>{uploading ? 'Uploading…' : m.photo ? 'Change photo' : 'Upload photo'}</button>
          </div>
          <div className="card card__pad">
            <h4>Privacy</h4>
            <label className="check" style={{ marginBottom: 10 }}><input type="checkbox" checked={f.showInDirectory} onChange={set('showInDirectory')} /> Show my profile in the e-Directory</label>
            <p className="muted" style={{ fontSize: 'var(--fs-xs)', margin: 0 }}>Visitors see a masked mobile number. Your full mobile and email are shown only to signed-in members.</p>
          </div>
          <NotificationsCard />
          <button className="btn btn--primary btn--lg" type="submit" disabled={busy}><Save /> {busy ? 'Saving…' : 'Save profile'}</button>
        </div>
      </form>
      {form && <MembershipFormModal m={form} onClose={() => setForm(null)} />}
      {pw && <ChangePassword value={pw} setValue={setPw} onClose={() => setPw(null)} />}
    </>
  );
}

/** Also used by the Bar office's My Account page (pages/admin/MyAccount.jsx). */
export function ChangePassword({ value: v, setValue, onClose }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setValue((x) => ({ ...x, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    if (v.next !== v.confirm) return toast.error('The new passwords do not match.');
    setBusy(true);
    try {
      await api.post('/auth/change-password', { current: v.current, next: v.next });
      toast('Password changed.');
      onClose();
    } catch (err) {
      toast.error(err);
      setBusy(false);
    }
    return undefined;
  };
  return (
    <Modal title="Change password" onClose={() => !busy && onClose()}
      footer={<><button className="btn" onClick={onClose} disabled={busy}>Cancel</button><button className="btn btn--primary" form="pw-form" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button></>}>
      <form id="pw-form" onSubmit={submit} className="form-grid">
        <div className="field span-2"><label htmlFor="pw-c">Current password</label><input id="pw-c" className="input" type="password" autoComplete="current-password" required value={v.current} onChange={set('current')} /></div>
        <div className="field"><label htmlFor="pw-n">New password</label><input id="pw-n" className="input" type="password" autoComplete="new-password" minLength={8} required value={v.next} onChange={set('next')} /></div>
        <div className="field"><label htmlFor="pw-r">Repeat new password</label><input id="pw-r" className="input" type="password" autoComplete="new-password" minLength={8} required value={v.confirm} onChange={set('confirm')} /></div>
      </form>
    </Modal>
  );
}
