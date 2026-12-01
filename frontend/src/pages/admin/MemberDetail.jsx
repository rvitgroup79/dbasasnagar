import { TypeBadge } from './Members';
import { membershipType } from '../../data/admin';
import { fmtDate } from '../../lib/dates';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, Ban, Check, IndianRupee, KeyRound, MessageCircle, Pencil, Printer, Save } from 'lucide-react';
import { members, PRACTICE_AREAS } from '../../data/members';
import { inr } from '../../lib/dates';
import { Drawer, StatusBadge, useToast } from '../../components/ui';
import { NoPhoto } from '../../components/PersonCard';

const MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];

export default function MemberDetail() {
  const { id } = useParams();
  const toast = useToast();
  const m = members.find((x) => x.id === id);
  const [editing, setEditing] = useState(false);
  const [cash, setCash] = useState(false);
  if (!m) return <div className="card empty"><p>Member not found.</p><Link to="/admin/members" className="btn">Back to members</Link></div>;

  const paidTill = m.status === 'Active' ? 7 : 4; // index into MONTHS: Nov (paid up) or Aug (dues pending)
  return (
    <>
      <Link to="/admin/members" className="link-arrow" style={{ color: 'var(--muted)', marginBottom: 18 }}><ArrowLeft /> All members</Link>
      <div className="member-hero card">
        <NoPhoto name={m.name} className="member-hero__photo" />
        <div className="member-hero__info">
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><span className="mono muted">{m.enrolment}</span><StatusBadge status={m.status} />{m.lifeMember && <span className="badge badge--gold">Life member</span>}</div>
          <h1>Adv. {m.name}</h1>
          <p className="muted" style={{ margin: 0 }}>{m.area} · {m.chamber} · Member since {m.memberSince}</p>
        </div>
        <div className="toolbar member-hero__actions">
          <button className="btn" onClick={() => toast('ID card sent to printer (sample).')}><Printer /> ID card</button>
          <button className="btn" onClick={() => toast('Password reset link sent on WhatsApp.')}><KeyRound /> Reset password</button>
          <button className="btn btn--whatsapp" onClick={() => toast('WhatsApp message window opened (sample).')}><MessageCircle /> Message</button>
          <button className="btn btn--primary" onClick={() => setEditing(true)}><Pencil /> Edit</button>
        </div>
      </div>

      <div className="split" style={{ marginTop: 20 }}>
        <div className="grid">
          <div className="card">
            <div className="card__head"><h3>Subscription — FY 2026–27</h3><button className="btn btn--sm" onClick={() => setCash(true)}><IndianRupee /> Record cash payment</button></div>
            <div className="card__pad">
              <div className="months">
                {MONTHS.map((mo, i) => (
                  <div key={mo} className={`month ${i <= paidTill ? 'is-paid' : i <= 7 ? 'is-due' : ''}`}>
                    <span>{mo}</span>
                    <b>{i <= paidTill ? <Check size={14} /> : i <= 7 ? 'Due' : '—'}</b>
                  </div>
                ))}
              </div>
              <div className="totals" style={{ marginTop: 18, marginBottom: 0 }}>
                <div><span>Paid this year</span><b>{inr((paidTill + 1) * 200)}</b></div>
                <div><span>Outstanding</span><b className={paidTill < 7 ? 'amount-out' : ''}>{inr(Math.max(0, 7 - paidTill) * 200)}</b></div>
                <div><span>Plan</span><b style={{ fontSize: '1.2rem' }}>Monthly · ₹200</b></div>
              </div>
            </div>
          </div>
          <div className="card">
            <div className="card__head"><h3>Activity</h3></div>
            <div className="card__pad">
              <ol className="timeline">
                <li className="is-latest"><time>Today</time><strong>Viewed notice DBA/SAS/2026/048</strong><p>Delivered on WhatsApp, read at 10:51 am.</p></li>
                <li><time>03 Nov 2026</time><strong>Paid subscription — November</strong><p>UPI · receipt TXN-26-04417</p></li>
                <li><time>14 Oct 2026</time><strong>Updated directory profile</strong><p>Changed chamber number and practice focus.</p></li>
                <li><time>{m.memberSince}</time><strong>Joined the Association</strong><p>Admission approved by the Executive Committee.</p></li>
              </ol>
            </div>
          </div>
        </div>
        <div className="card">
          <div className="card__head"><h3>Details</h3></div>
          <div className="card__pad">
            <dl className="kv" style={{ gridTemplateColumns: '120px 1fr' }}>
              <dt>Mobile</dt><dd className="mono">+91 98140 {String(10000 + Number(m.id.slice(1)) * 37).slice(0, 5)}</dd>
              <dt>Email</dt><dd>{m.email}</dd>
              <dt>Chamber</dt><dd>{m.chamber}</dd>
              <dt>Residence</dt><dd>{m.residence}</dd>
              <dt>Blood group</dt><dd>{m.bloodGroup}</dd>
              <dt>Membership</dt><dd><TypeBadge since={m.memberSinceDate} /> <span className="muted">since {fmtDate(m.memberSinceDate)}{membershipType(m.memberSinceDate).type === 'Provisional' ? ` · Regular from ${fmtDate(membershipType(m.memberSinceDate).regularFrom)}` : ''}</span></dd>
              <dt>Enrolled</dt><dd>{m.enrolledYear} · {m.experience} yrs</dd>
              <dt>e-Diary</dt><dd><span className="badge badge--ok">Active</span></dd>
              <dt>WhatsApp</dt><dd><span className="badge badge--ok">Opted in</span></dd>
            </dl>
            <hr className="divider" />
            <button className="btn btn--ghost btn--block" style={{ color: 'var(--bad)' }} onClick={() => toast('Member suspended (sample).')}><Ban /> Suspend membership</button>
          </div>
        </div>
      </div>

      {editing && (
        <Drawer title="Edit member" subtitle={`Adv. ${m.name}`} onClose={() => setEditing(false)}
          footer={<><button className="btn" onClick={() => setEditing(false)}>Cancel</button><button className="btn btn--primary" onClick={() => { setEditing(false); toast('Member updated.'); }}><Save /> Save</button></>}>
          <div className="form-grid">
            <div className="field span-2"><label>Full name</label><input className="input" defaultValue={m.name} /></div>
            <div className="field"><label>Enrolment no.</label><input className="input mono" defaultValue={m.enrolment} /></div>
            <div className="field"><label>Chamber</label><input className="input" defaultValue={m.chamber} /></div>
            <div className="field"><label>Practice area</label><select className="select" defaultValue={m.area}>{PRACTICE_AREAS.map((a) => <option key={a}>{a}</option>)}</select></div>
            <div className="field"><label>Blood group</label><input className="input" defaultValue={m.bloodGroup} /></div>
            <div className="field span-2"><label>Residence</label><input className="input" defaultValue={m.residence} /></div>
            <label className="check span-2"><input type="checkbox" defaultChecked={m.lifeMember} /> Life member (no monthly subscription)</label>
          </div>
        </Drawer>
      )}
      {cash && (
        <Drawer title="Record cash payment" subtitle="For payments received at the Bar office counter" onClose={() => setCash(false)}
          footer={<><button className="btn" onClick={() => setCash(false)}>Cancel</button><button className="btn btn--primary" onClick={() => { setCash(false); toast('Payment recorded. Receipt sent on WhatsApp.'); }}><Save /> Save & send receipt</button></>}>
          <div className="form-grid">
            <div className="field"><label>Amount (₹)</label><input className="input mono" defaultValue="600" /></div>
            <div className="field"><label>Months covered</label><select className="select"><option>Sep – Nov 2026</option><option>Dec 2026</option><option>Full year 2026–27</option></select></div>
            <div className="field"><label>Mode</label><select className="select"><option>Cash</option><option>Cheque</option><option>UPI (at counter)</option></select></div>
            <div className="field"><label>Receipt no.</label><input className="input mono" defaultValue="R-2026-0918" /></div>
          </div>
        </Drawer>
      )}
    </>
  );
}
