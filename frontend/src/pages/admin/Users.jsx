import { useState } from 'react';
import { Check, Minus, Plus, ShieldCheck, UserPlus } from 'lucide-react';
import { officeBearers } from '../../data/association';
import { AppHead, Drawer, StatusBadge, useToast } from '../../components/ui';
import { PersonPhoto } from '../../components/PersonCard';

const PERMS = ['Members', 'WhatsApp & notices', 'Subscriptions', 'Income & expenses', 'Website content', 'Admin users'];
const ROLES = {
  'Super admin': [1, 1, 1, 1, 1, 1],
  Secretary: [1, 1, 1, 0, 1, 0],
  'Finance Secretary': [0, 0, 1, 1, 0, 0],
  'Office staff': [1, 1, 1, 0, 0, 0],
  'Website editor': [0, 1, 0, 0, 1, 0],
};

const users = [
  { name: officeBearers[0].name, photo: officeBearers[0].photo, role: 'Super admin', login: 'president', last: 'Today, 9:42 am' },
  { name: officeBearers[2].name, role: 'Secretary', login: 'secretary', last: 'Today, 10:15 am' },
  { name: officeBearers[4].name, role: 'Finance Secretary', login: 'finance', last: 'Yesterday' },
  { name: 'Bar office clerk', role: 'Office staff', login: 'office', last: 'Today, 11:02 am' },
  { name: officeBearers[5].name, role: 'Website editor', login: 'library', last: '3 days ago' },
];

export default function Users() {
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <AppHead title="Admin Users" sub="Who can sign in to the admin panel, and what each role can do."
        actions={<button className="btn btn--primary" onClick={() => setAdding(true)}><UserPlus /> Add admin user</button>} />
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="table-wrap">
          <table className="table table--stack">
            <thead><tr><th>User</th><th>Login</th><th>Role</th><th>Last sign-in</th><th>Status</th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.login}>
                  <td data-label=""><div className="member-cell"><PersonPhoto name={u.name} photo={u.photo} className="mini-portrait" /><span className="strong">{u.name}</span></div></td>
                  <td data-label="Login" className="mono">{u.login}</td>
                  <td data-label="Role"><span className="badge badge--info badge--plain"><ShieldCheck size={12} /> {u.role}</span></td>
                  <td data-label="Last sign-in">{u.last}</td>
                  <td data-label="Status"><StatusBadge status="Active" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="card">
        <div className="card__head"><h3>What each role can do</h3></div>
        <div className="table-wrap">
          <table className="table perm-table">
            <thead><tr><th>Role</th>{PERMS.map((p) => <th key={p} style={{ textAlign: 'center' }}>{p}</th>)}</tr></thead>
            <tbody>
              {Object.entries(ROLES).map(([r, v]) => (
                <tr key={r}><td className="strong">{r}</td>{v.map((ok, i) => <td key={PERMS[i]} style={{ textAlign: 'center' }}>{ok ? <Check size={16} color="var(--ok)" /> : <Minus size={16} color="var(--faint)" />}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {adding && (
        <Drawer title="Add admin user" onClose={() => setAdding(false)}
          footer={<><button className="btn" onClick={() => setAdding(false)}>Cancel</button><button className="btn btn--primary" onClick={() => { setAdding(false); toast('Admin user added. Login details sent on WhatsApp.'); }}><Plus /> Add user</button></>}>
          <div className="form-grid">
            <div className="field span-2"><label>Name</label><input className="input" /></div>
            <div className="field"><label>Login name</label><input className="input mono" /></div>
            <div className="field"><label>Mobile (for OTP)</label><input className="input" type="tel" placeholder="+91" /></div>
            <div className="field span-2"><label>Role</label><select className="select">{Object.keys(ROLES).map((r) => <option key={r}>{r}</option>)}</select></div>
            <label className="check span-2"><input type="checkbox" defaultChecked /> Require OTP on every sign-in</label>
          </div>
        </Drawer>
      )}
    </>
  );
}
