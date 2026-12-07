import { Fragment, useEffect, useState } from 'react';
import { Ban, Check, KeyRound, Lock, Minus, Pencil, Plus, RotateCcw, Save, Search, ShieldCheck, Trash2, UserMinus, UserPlus } from 'lucide-react';
import { api, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { adv } from '../../lib/format';
import { AppHead, Async, Drawer, StatusBadge, useConfirm, useToast } from '../../components/ui';
import { PersonPhoto } from '../../components/PersonCard';
import { TempPasswordModal } from './Members';

/**
 * "What each role can do": roles, notes and permissions all come from the API (the database, with the
 * defaults in backend/src/config/permissions.js). The President can change the Secretary, Treasurer and
 * Office staff columns: Edit permissions → tick → Save. The President always has everything.
 */
function PermissionTable({ roles, permissions = [], canEdit, onSaved }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [draft, setDraft] = useState(null); // while editing: { ROLE: Set of permission ids } for the editable roles
  const [busy, setBusy] = useState(false);
  // An API older than this page sends no permission list: keep the section, say why it is empty.
  if (!permissions.length) {
    return (
      <div className="card">
        <div className="card__head"><h3>What each role can do</h3></div>
        <p className="card__pad muted" style={{ margin: 0 }}>The role permissions could not be loaded. Restart the API server (backend) and reload this page.</p>
      </div>
    );
  }
  // Group the rows by area, keeping the API's order.
  const groups = [];
  permissions.forEach((p) => {
    const g = groups.find((x) => x.name === p.group);
    if (g) g.items.push(p);
    else groups.push({ name: p.group, items: [p] });
  });

  const editing = Boolean(draft);
  const editable = roles.filter((r) => r.editable);
  const canChange = (r, p) => editing && r.editable && !p.locked;
  const allowed = (r, p) => (canChange(r, p) ? draft[r.id].has(p.id) : r.permissions.includes(p.id));
  const isChanged = (r, p) => canChange(r, p) && allowed(r, p) !== r.permissions.includes(p.id);
  const changes = editing ? editable.flatMap((r) => permissions.filter((p) => isChanged(r, p)).map((p) => ({ r, p, on: allowed(r, p) }))) : [];
  const n = (k) => `${k} ${k === 1 ? 'change' : 'changes'}`;

  const begin = () => setDraft(Object.fromEntries(editable.map((r) => [r.id, new Set(r.permissions)])));
  const flip = (r, p) => setDraft((d) => {
    const next = new Set(d[r.id]);
    if (next.has(p.id)) next.delete(p.id); else next.add(p.id);
    return { ...d, [r.id]: next };
  });
  // The defaults (backend/src/config/permissions.js), ticked for review: nothing is saved until "Save".
  const toDefaults = () => setDraft(Object.fromEntries(editable.map((r) => [r.id, new Set(r.defaults)])));
  const cancel = async () => {
    if (changes.length && !(await confirm({ title: 'Discard your changes?', message: `${n(changes.length)} not saved will be lost.`, confirmLabel: 'Discard', danger: true }))) return;
    setDraft(null);
  };
  const save = async () => {
    const byRole = editable.map((r) => ({ r, items: changes.filter((c) => c.r.id === r.id) })).filter((x) => x.items.length);
    const ok = await confirm({
      title: `Save ${n(changes.length)}?`,
      message: (
        <>
          {byRole.map(({ r, items }) => (
            <Fragment key={r.id}><strong>{r.label}:</strong> {items.map((c) => `${c.on ? '+' : '−'} ${c.p.label}`).join(', ')}<br /></Fragment>
          ))}
          <br />This applies at once. Anyone already signed in with these roles sees the change in their menu after reloading the page.
        </>
      ),
      confirmLabel: 'Save',
    });
    if (!ok) return;
    setBusy(true);
    try {
      const r = await api.put('/admin/roles/permissions', { grants: Object.fromEntries(editable.map((x) => [x.id, [...draft[x.id]]])) });
      toast(r.changed ? `Permissions saved (${n(r.changed)}).` : 'Nothing to save — the permissions were already like this.');
      setDraft(null);
      onSaved();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`card perm-card${editing ? ' is-editing' : ''}`}>
      <div className="card__head">
        <div>
          <h3>What each role can do</h3>
          {editing
            ? <span className="muted">Tick what the Secretary, Treasurer and Office staff may do. The President always has everything.</span>
            : !canEdit && <span className="muted">Only the President can change these.</span>}
        </div>
        {canEdit && !editing && <button className="btn btn--sm" onClick={begin}><Pencil /> Edit permissions</button>}
      </div>
      <div className="table-wrap">
        <table className="table perm-table">
          <thead>
            <tr>
              <th>Permission</th>
              {roles.map((r) => <th key={r.id} className="perm-table__role">{r.label}{r.note && <span className="sub">{r.note}</span>}</th>)}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <Fragment key={g.name}>
                <tr className="perm-table__group"><td colSpan={roles.length + 1}><span className="perm-table__group-name">{g.name}</span></td></tr>
                {g.items.map((p) => (
                  <tr key={p.id}>
                    <td>{p.label}{editing && p.locked && <span className="sub"><Lock size={11} /> Stays with the President: it lets a role change anyone’s access</span>}</td>
                    {roles.map((r) => (
                      <td key={r.id} className={`perm-table__cell${isChanged(r, p) ? ' is-changed' : ''}`}>
                        {canChange(r, p) ? (
                          <label className="perm-toggle" title={`${r.label}: ${p.label}`}>
                            <input type="checkbox" checked={allowed(r, p)} disabled={busy} onChange={() => flip(r, p)} aria-label={`${r.label}: ${p.label}`} />
                          </label>
                        ) : allowed(r, p)
                          ? <Check size={16} color="var(--ok)" aria-label={`${r.label}: allowed`} />
                          : <Minus size={16} color="var(--faint)" aria-label={`${r.label}: not allowed`} />}
                      </td>
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {editing && (
        // Stays at the bottom of the screen while the table scrolls.
        <div className="perm-edit-bar">
          <span className="perm-edit-bar__count">{changes.length ? <><i aria-hidden="true" /> {n(changes.length)} not saved</> : 'No changes yet'}</span>
          <div className="perm-edit-bar__actions">
            <button className="btn btn--sm btn--ghost" onClick={toDefaults} disabled={busy}><RotateCcw /> Reset to defaults</button>
            <button className="btn btn--sm" onClick={cancel} disabled={busy}>Cancel</button>
            <button className="btn btn--sm btn--primary" onClick={save} disabled={busy || !changes.length}><Save /> {busy ? 'Saving…' : 'Save'}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

function AddUser({ roles, onClose, onCreated, onPromoted }) {
  const toast = useToast();
  const confirm = useConfirm();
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
    const label = roles.find((r) => r.id === role)?.label;
    if (!(await confirm({ title: `Make ${u.name} the ${label}?`, message: `They will get the ${label}'s admin access and keep signing in with their own login.`, confirmLabel: `Make ${label}` }))) return;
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
  const confirm = useConfirm();
  const { user: me } = useAuth();
  const q = useApi('/admin/users');
  const [adding, setAdding] = useState(false);
  const [temp, setTemp] = useState(null);
  const [busy, setBusy] = useState(null);

  const changeRole = async (u, role) => {
    const label = q.data.roles.find((r) => r.id === role)?.label;
    const ok = await confirm(role === 'ADVOCATE'
      ? { title: `Remove ${u.name} from admin users?`, message: `They lose the ${u.roleLabel}'s admin access and go back to being an advocate. Their member account, e-Diary and payments stay, and they keep signing in with ${u.login}.`, confirmLabel: 'Remove from admin', danger: true }
      : { title: `Make ${u.name} the ${label}?`, message: `Their admin access changes to what the ${label} can do (see the table below).`, confirmLabel: `Make ${label}` });
    if (!ok) return;
    setBusy(u.id);
    try { const r = await api.patch(`/admin/users/${u.id}/role`, { role }); toast(role === 'ADVOCATE' ? `${r.name} was removed from admin users.` : `${r.name}: ${r.roleLabel}.`); q.reload(); } catch (err) { toast.error(err); } finally { setBusy(null); }
  };
  const toggle = async (u) => {
    const ok = await confirm(u.status === 'SUSPENDED'
      ? { title: `Enable sign-in for ${u.name}?`, message: 'They can sign in again with their existing password.', confirmLabel: 'Enable' }
      : { title: `Disable sign-in for ${u.name}?`, message: 'They are signed out at once and cannot sign in until you enable the account again. Nothing is deleted.', confirmLabel: 'Disable', danger: true });
    if (!ok) return;
    setBusy(u.id);
    try { const r = await api.post(`/admin/users/${u.id}/disable`); toast(r.status === 'SUSPENDED' ? `${r.name} can no longer sign in.` : `${r.name} can sign in again.`); q.reload(); } catch (err) { toast.error(err); } finally { setBusy(null); }
  };
  // A new one-time password for someone who has forgotten theirs (not for yourself: My Account).
  const resetPassword = async (u) => {
    const ok = await confirm({
      title: `Reset the password of ${u.name}?`,
      message: `Their current password stops working at once. A new temporary password is shown to you once: give it to them; they sign in with “${u.login}” and change it after signing in.${u.status === 'SUSPENDED' ? ' Their account is disabled: enable it as well before they can sign in.' : ''}`,
      confirmLabel: 'Reset password',
    });
    if (!ok) return;
    setBusy(u.id);
    try {
      const r = await api.post(`/admin/users/${u.id}/reset-password`);
      setTemp({ title: 'Password reset — temporary password', who: `${r.user.name} · login ${r.user.login}`, password: r.temporaryPassword });
    } catch (err) { toast.error(err); } finally { setBusy(null); }
  };
  const remove = async (u) => {
    const ok = await confirm({
      title: `Delete ${u.name}?`,
      message: `The login “${u.login}” is removed permanently. This cannot be undone. The activity log keeps their name, and anything they recorded stays. To stop them signing in for now, use Disable instead.`,
      confirmLabel: 'Delete user',
      danger: true,
    });
    if (!ok) return;
    setBusy(u.id);
    try { const r = await api.del(`/admin/users/${u.id}`); toast(`${r.name} was deleted.`); q.reload(); } catch (err) { toast.error(err); } finally { setBusy(null); }
  };

  return (
    <>
      <AppHead title="Admin Users" sub="Who can sign in to the admin panel, and what each role can do."
        actions={<button className="btn btn--primary" onClick={() => setAdding(true)} disabled={!q.data}><UserPlus /> Add admin user</button>} />
      <Async state={q}>
        {({ users, roles, permissions, canEditPermissions }) => (
          <>
            <div className="card" style={{ marginBottom: 20 }}>
              <div className="table-wrap">
                <table className="table table--stack table--wide">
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
                              </select>
                            )}
                          </td>
                          <td data-label="Last sign-in">{u.last}</td>
                          <td data-label="Status">{u.status === 'SUSPENDED' ? <span className="badge badge--bad">Disabled</span> : <StatusBadge status="Active" />}</td>
                          <td data-label="" className="right user-actions">
                            {!self && (
                              <span style={{ display: 'inline-flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 4 }}>
                                <button className="btn btn--ghost btn--sm" disabled={busy === u.id} onClick={() => resetPassword(u)}><KeyRound /> Reset password</button>
                                <button className="btn btn--ghost btn--sm" disabled={busy === u.id} onClick={() => toggle(u)}>{u.status === 'SUSPENDED' ? <><RotateCcw /> Enable</> : <><Ban /> Disable</>}</button>
                                {/* A member holding an office goes back to being an advocate (their member account stays);
                                    an office login with no enrolment no. is deleted. */}
                                {u.isMember
                                  ? <button className="btn btn--ghost btn--sm" style={{ color: 'var(--bad)' }} disabled={busy === u.id} onClick={() => changeRole(u, 'ADVOCATE')} title="Remove from admin users; they stay a member"><UserMinus /> Remove</button>
                                  : u.role !== 'PRESIDENT' && <button className="btn btn--ghost btn--sm" style={{ color: 'var(--bad)' }} disabled={busy === u.id} onClick={() => remove(u)}><Trash2 /> Delete</button>}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <PermissionTable roles={roles} permissions={permissions} canEdit={canEditPermissions} onSaved={q.reload} />
            {adding && (
              <AddUser roles={roles} onClose={() => setAdding(false)}
                onCreated={(r) => { setAdding(false); setTemp({ title: 'Admin user added — temporary password', who: `${r.user.name} · login ${r.user.login}`, password: r.temporaryPassword }); q.reload(); }}
                onPromoted={() => { setAdding(false); q.reload(); }} />
            )}
          </>
        )}
      </Async>
      {temp && <TempPasswordModal title={temp.title} who={temp.who} password={temp.password} onClose={() => setTemp(null)} />}
    </>
  );
}
