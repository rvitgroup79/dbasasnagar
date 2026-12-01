import { Link } from 'react-router';
import { Eye, Save } from 'lucide-react';
import { members, PRACTICE_AREAS, initials } from '../../data/members';
import { AppHead, useToast } from '../../components/ui';
import { membershipType } from '../../data/admin';
import { fmtDate } from '../../lib/dates';

export default function Profile() {
  const toast = useToast();
  const m = members[1];
  return (
    <>
      <AppHead
        title="My Profile"
        sub="This is how other members and the public see you in the e-Directory."
        actions={<Link to={`/directory/${m.id}`} className="btn"><Eye /> View public profile</Link>}
      />
      <form className="split" onSubmit={(e) => { e.preventDefault(); toast('Profile saved. Changes to name or enrolment need Bar office approval.'); }}>
        <div className="card">
          <div className="card__head"><h3>Your details</h3></div>
          <div className="card__pad form-grid">
            <div className="field span-2"><label htmlFor="p-n">Full name</label><input id="p-n" className="input" defaultValue={m.name} /></div>
            <div className="field"><label htmlFor="p-e">Enrolment no.</label><input id="p-e" className="input mono" defaultValue={m.enrolment} disabled /><span className="field__hint">Contact the Bar office to change this.</span></div>
            <div className="field"><label htmlFor="p-c">Chamber</label><input id="p-c" className="input" defaultValue={m.chamber} /></div>
            <div className="field"><label htmlFor="p-m">Mobile</label><input id="p-m" className="input" type="tel" defaultValue="+91 98•• •• 4521" /></div>
            <div className="field"><label htmlFor="p-em">Email</label><input id="p-em" className="input" type="email" defaultValue={m.email} /></div>
            <div className="field"><label htmlFor="p-a">Main practice area</label><select id="p-a" className="select" defaultValue={m.area}>{PRACTICE_AREAS.map((a) => <option key={a}>{a}</option>)}</select></div>
            <div className="field"><label htmlFor="p-l">Languages</label><input id="p-l" className="input" defaultValue={m.languages.join(', ')} /></div>
            <div className="field span-2"><label htmlFor="p-f">Practice focus (shown on your card)</label><textarea id="p-f" className="textarea" rows={3} defaultValue={m.focus} /></div>
          </div>
        </div>
        <div className="grid">
          <div className="card card__pad" style={{ textAlign: 'center' }}>
            <span className="avatar avatar--lg" style={{ margin: '0 auto 12px' }}>{initials(m.name)}</span>
            <strong className="serif" style={{ fontSize: '1.2rem' }}>Adv. {m.name}</strong>
            <div className="muted mono" style={{ fontSize: 12 }}>{m.enrolment}</div>
            <div style={{ marginTop: 10 }}><span className={`badge badge--plain badge--${membershipType(m.memberSinceDate).type === 'Regular' ? 'green' : 'gold'}`}>{membershipType(m.memberSinceDate).type} member</span></div>
            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>DBA member since {fmtDate(m.memberSinceDate)}</div>
            <button type="button" className="btn btn--sm" style={{ marginTop: 14 }}>Upload photo</button>
          </div>
          <div className="card card__pad">
            <h4>Privacy</h4>
            <label className="check" style={{ marginBottom: 10 }}><input type="checkbox" defaultChecked /> Show my mobile number to signed-in members</label>
            <label className="check" style={{ marginBottom: 10 }}><input type="checkbox" /> Show my email address publicly</label>
            <label className="check"><input type="checkbox" defaultChecked /> Receive Bar notices on WhatsApp</label>
          </div>
          <button className="btn btn--primary btn--lg" type="submit"><Save /> Save profile</button>
        </div>
      </form>
    </>
  );
}
