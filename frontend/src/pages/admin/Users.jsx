import { useEffect, useState } from 'react';
import { Ban, Check, Minus, Plus, RotateCcw, Search, ShieldCheck, UserPlus } from 'lucide-react';
import { api, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { adv } from '../../lib/format';
import { AppHead, Async, Drawer, StatusBadge, useToast } from '../../components/ui';
import { PersonPhoto } from '../../components/PersonCard';
import { TempPasswordModal } from './Members';

const PERMS = [
  ['Recommend members', 'members.recommend'],
  ['Final approval', 'members.approve'],
  ['Judges’ leave', 'judges.edit'],
  ['Notices & resolutions', 'notices.post'],
  ['View accounts', 'accounts.view'],
  ['Manage accounts / Excel', 'accounts.manage'],
  ['e-Tickets', 'etickets.record'],
  ['Website content', 'content.edit'],
  ['Activity log', 'activity.view'],
  ['Admin users', 'users.manage'],
];
const ROLE_NOTE = {
  PRESIDENT: 'Super admin — everything',
  SECRETARY: 'Member approval, judges’ leave, resolutions',
  TREASURER: 'Accounts, subscriptions, e-tickets',
  OFFICE_STAFF: 'Day-to-day data entry',
};

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

function AddUser({ roles, onClose, onCreated, onPromoted }) {
  const toast = useToast();
  const [mode, setMode] = useState('member');
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const [role, setRole] = useState('SECRETARY');
  const dq = useDebounced(q.trim());
  const found = useApi(mode === 'member' && dq.length >= 2 ? `/admin/users/search?q=${encodeURIComponent(dq)}` : null);

  const create = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    setBusy(true);
    try {
      const r = await api.post('/admin/users', { ...f, mobile: f.mobile || undefined });
      toast(`${r.user.name} added as ${r.user.roleLabel}.`);
      onCreated(r);
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  const promote = async (u) => {
    if (!window.confirm(`Make ${u.name} the ${roles.find((r) => r.id === role)?.label}?`)) return;
    setBusy(true);
    try {
      const r = await api.patch(`/admin/users/${u.id}/role`, { role });
      toast(`${r.name} is now ${r.roleLabel}.`);
      onPromoted();
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };

  return (
    <Drawer title="Add admin user" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button>{mode === 'staff' && <button className="btn btn--primary" form="add-user" type="submit" disabled={busy}><Plus /> Add user</button>}</>}>
      <div className="tabs" role="tablist" style={{ marginBottom: 16 }}>
        <button role="tab" aria-selected={mode === 'member'} onClick={() => setMode('member')}>Existing member</button>
        <button role="tab" aria-selected={mode === 'staff'} onClick={() => setMode('staff')}>New office login</button>
      </div>
      {mode === 'member' ? (
        <div className="form-grid">
          <p className="muted span-2" style={{ margin: 0 }}>Give an elected office-bearer an admin role. They keep signing in with their own enrolment no.</p>
          <div className="field span-2"><label htmlFor="au-r">Role</label><select id="au-r" className="select" value={role} onChange={(e) => setRole(e.target.value)}>{roles.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></div>
          <div className="field span-2"><label htmlFor="au-q">Find member</label><div className="input-icon"><Search /><input id="au-q" className="input" placeholder="Name or enrolment no." value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
          <div className="span-2" style={{ display: 'grid', gap: 8 }}>
            {dq.length < 2 ? <p className="muted" style={{ margin: 0 }}>Type at least 2 letters.</p> : (
              <Async state={found}>
                {(rows) => (rows.length ? rows.map((u) => (
                  <div key={u.id} className="member-cell" style={{ justifyContent: 'space-between' }}>
                    <span className="member-cell"><PersonPhoto name={u.name} photo={u.photo} className="mini-portrait" /><span><span className="strong">{u.role === 'ADVOCATE' ? adv(u.name) : u.name}</span><span className="sub">{u.login} · {u.roleLabel}</span></span></span>
                    <button className="btn btn--sm" disabled={busy || u.role === role} onClick={() => promote(u)}><ShieldCheck /> Make {roles.find((r) => r.id === role)?.label}</button>
                  </div>
                )) : <p className="muted" style={{ margin: 0 }}>No approved member matches.</p>)}
              </Async>
            )}
          </div>
        </div>
      ) : (
        <form id="add-user" className="form-grid" onSubmit={create}>
          <div className="field span-2"><label htmlFor="nu-n">Name</label><input id="nu-n" name="name" className="input" required /></div>
          <div className="field"><label htmlFor="nu-u">Login name</label><input id="nu-u" name="username" className="input mono" required pattern="[a-zA-Z0-9._\-]{3,30}" title="3–30 letters, numbers, dot, dash or underscore" /></div>
          <div className="field"><label htmlFor="nu-m">Mobile</label><input id="nu-m" name="mobile" className="input" type="tel" placeholder="+91" /></div>
          <div className="field span-2"><label htmlFor="nu-r">Role</label><select id="nu-r" name="role" className="select" defaultValue="OFFICE_STAFF">{roles.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></div>
          <p className="field__hint span-2">A temporary password is shown once after saving. Give it to the person; they change it after signing in.</p>
        </form>
      )}
    </Drawer>
  );
}

export default function Users() {
  const toast = useToast();
  const { user: me } = useAuth();
  const q = useApi('/admin/users');
  const [adding, setAdding] = useState(false);
  const [temp, setTemp] = useState(null);
  const [busy, setBusy] = useState(null);

  const changeRole = async (u, role) => {
    const label = role === 'ADVOCATE' ? 'remove the admin role from' : `make ${q.data.roles.find((r) => r.id === role)?.label}`;
    if (!window.confirm(`Really ${label} ${u.name}?`)) return;
    setBusy(u.id);
    try { const r = await api.patch(`/admin/users/${u.id}/role`, { role }); toast(`${r.name}: ${r.roleLabel}.`); q.reload(); } catch (err) { toast.error(err); } finally { setBusy(null); }
  };
  const toggle = async (u) => {
    if (!window.confirm(`${u.status === 'SUSPENDED' ? 'Enable' : 'Disable'} sign-in for ${u.name}?`)) return;
    setBusy(u.id);
    try { const r = await api.post(`/admin/users/${u.id}/disable`); toast(r.status === 'SUSPENDED' ? `${r.name} can no longer sign in.` : `${r.name} can sign in again.`); q.reload(); } catch (err) { toast.error(err); } finally { setBusy(null); }
  };

  return (
    <>
      <AppHead title="Admin Users" sub="Who can sign in to the admin panel, and what each role can do."
        actions={<button className="btn btn--primary" onClick={() => setAdding(true)} disabled={!q.data}><UserPlus /> Add admin user</button>} />
      <Async state={q}>
        {({ users, roles }) => (
          <>
            <div className="card" style={{ marginBottom: 20 }}>
              <div className="table-wrap">
                <table className="table table--stack">
                  <thead><tr><th>User</th><th>Login</th><th>Role</th><th>Last sign-in</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {users.map((u) => {
                      const self = u.id === me?.id;
                      return (
                        <tr key={u.id}>
                          <td data-label=""><div className="member-cell"><PersonPhoto name={u.name} photo={u.photo} className="mini-portrait" /><span className="strong">{u.name}{self && <span className="muted"> (you)</span>}</span></div></td>
                          <td data-label="Login" className="mono">{u.login}</td>
                          <td data-label="Role">
                            {self ? <span className="badge badge--info badge--plain"><ShieldCheck size={12} /> {u.role === 'PRESIDENT' ? 'President · Super admin' : u.roleLabel}</span> : (
                              <select className="select select--sm" style={{ width: 'auto' }} value={u.role} disabled={busy === u.id} onChange={(e) => changeRole(u, e.target.value)} aria-label={`Role of ${u.name}`}>
                                {roles.map((r) => <option key={r.id} value={r.id}>{r.id === 'PRESIDENT' ? 'President · Super admin' : r.label}</option>)}
                                {/^P\//.test(u.login || '') && <option value="ADVOCATE">Advocate (remove admin role)</option>}
                              </select>
                            )}
                          </td>
                          <td data-label="Last sign-in">{u.last}</td>
                          <td data-label="Status">{u.status === 'SUSPENDED' ? <span className="badge badge--bad">Disabled</span> : <StatusBadge status="Active" />}</td>
                          <td data-label="" className="right">
                            {!self && <button className="btn btn--ghost btn--sm" disabled={busy === u.id} onClick={() => toggle(u)}>{u.status === 'SUSPENDED' ? <><RotateCcw /> Enable</> : <><Ban /> Disable</>}</button>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="card">
              <div className="card__head"><h3>What each role can do</h3></div>
              <div className="table-wrap">
                <table className="table perm-table">
                  <thead><tr><th>Role</th>{PERMS.map(([p]) => <th key={p} style={{ textAlign: 'center' }}>{p}</th>)}</tr></thead>
                  <tbody>
                    {roles.map((r) => (
                      <tr key={r.id}><td className="strong">{r.label}<span className="sub" style={{ fontWeight: 400 }}>{ROLE_NOTE[r.id]}</span></td>{PERMS.map(([label, perm]) => <td key={label} style={{ textAlign: 'center' }}>{r.permissions.includes(perm) ? <Check size={16} color="var(--ok)" /> : <Minus size={16} color="var(--faint)" />}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            {adding && (
              <AddUser roles={roles} onClose={() => setAdding(false)}
                onCreated={(r) => { setAdding(false); setTemp({ who: `${r.user.name} · login ${r.user.login}`, password: r.temporaryPassword }); q.reload(); }}
                onPromoted={() => { setAdding(false); q.reload(); }} />
            )}
          </>
        )}
      </Async>
      {temp && <TempPasswordModal title="Admin user added — temporary password" who={temp.who} password={temp.password} onClose={() => setTemp(null)} />}
    </>
  );
}
