import { Link, useParams } from 'react-router';
import { ArrowLeft, Briefcase, Droplet, Mail, MapPin, Phone, Share2 } from 'lucide-react';
import { members } from '../../data/members';
import { StatusBadge, useToast } from '../../components/ui';
import { NoPhoto } from '../../components/PersonCard';
import NotFound from './NotFound';

export default function MemberProfile() {
  const { id } = useParams();
  const toast = useToast();
  const m = members.find((x) => x.id === id);
  if (!m) return <NotFound />;
  const related = members.filter((x) => x.area === m.area && x.id !== m.id).slice(0, 4);
  const share = () => navigator.clipboard?.writeText(window.location.href).then(() => toast('Profile link copied.'));

  return (
    <>
      <section className="page-hero jaali-bg">
        <div className="wrap" style={{ gridTemplateColumns: '1fr' }}>
          <div>
            <nav className="crumbs"><Link to="/directory"><ArrowLeft size={12} style={{ display: 'inline', marginRight: 4 }} />Back to e-Directory</Link></nav>
            <div className="profile-head">
              <NoPhoto name={m.name} className="profile-photo" />
              <div>
                <div className="eyebrow eyebrow--light">{m.area} · Enrolled {m.enrolledYear}{m.lifeMember ? ' · Life member' : ''}</div>
                <h1 style={{ fontSize: 'var(--fs-2xl)', marginBottom: 8 }}>Adv. {m.name}</h1>
                <p className="lede" style={{ margin: 0 }}>{m.focus}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section--tight">
        <div className="wrap profile-body">
          <div className="card">
            <div className="card__head"><h3>Membership details</h3><StatusBadge status={m.status} /></div>
            <div className="card__pad">
              <dl className="kv">
                <dt>Enrolment no.</dt><dd className="mono">{m.enrolment}</dd>
                <dt>Bar Council</dt><dd>Punjab &amp; Haryana</dd>
                <dt>Member of DBA since</dt><dd>{m.memberSince}</dd>
                <dt>Experience</dt><dd>{m.experience} years</dd>
                <dt>Chamber</dt><dd>{m.chamber}, Lawyers' Chambers Block</dd>
                <dt>Practice area</dt><dd>{m.area}</dd>
                <dt>Residence</dt><dd>{m.residence}</dd>
                <dt>Blood group</dt><dd><Droplet size={13} style={{ display: 'inline', color: 'var(--bad)', verticalAlign: -2 }} /> {m.bloodGroup}</dd>
                <dt>Languages</dt><dd>{m.languages.join(', ')}</dd>
              </dl>
            </div>
          </div>
          <div className="grid">
            <div className="card">
              <div className="card__head"><h3>Contact</h3><button className="btn btn--ghost btn--sm" onClick={share}><Share2 /> Share</button></div>
              <div className="card__pad">
                <ul className="contact-list" style={{ margin: 0 }}>
                  <li><Phone /><a className="mono" href={`tel:${m.phone.replace(/\s/g, '')}`}>{m.phone}</a></li>
                  <li><Mail /><a href={`mailto:${m.email}`}>{m.email}</a></li>
                  <li><MapPin /><span>{m.address}</span></li>
                </ul>
              </div>
            </div>
            {related.length > 0 && (
              <div className="card">
                <div className="card__head"><h3><Briefcase size={16} style={{ display: 'inline', verticalAlign: -2, marginRight: 6 }} />Also practising in {m.area}</h3></div>
                <div className="card__pad" style={{ display: 'grid', gap: 10 }}>
                  {related.map((r) => (
                    <Link key={r.id} to={`/directory/${r.id}`} className="mini-member">
                      <NoPhoto name={r.name} className="mini-portrait" />
                      <span><strong>Adv. {r.name}</strong><span>{r.experience} yrs · {r.chamber}</span></span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
