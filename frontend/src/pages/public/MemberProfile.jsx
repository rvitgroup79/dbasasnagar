import { Link, useParams } from 'react-router';
import { ArrowLeft, Briefcase, Droplet, Lock, Mail, MapPin, Phone, Share2 } from 'lucide-react';
import { qs, useApi } from '../../lib/api';
import { adv } from '../../lib/format';
import { ErrorState, HeroPhoto, Loading, useToast } from '../../components/ui';
import { PersonPhoto } from '../../components/PersonCard';
import NotFound from './NotFound';

export default function MemberProfile() {
  const { id } = useParams();
  const toast = useToast();
  const q = useApi(`/directory/${encodeURIComponent(id)}`, { keepPrevious: false });
  const m = q.data;
  const relQ = useApi(m?.area ? `/directory${qs({ area: m.area, pageSize: 5 })}` : null);
  if (q.error?.status === 404) return <NotFound />;
  if (q.error && !m) return <section className="section--tight"><div className="wrap"><ErrorState error={q.error} onRetry={q.reload} /></div></section>;
  if (!m) return <section className="section--tight"><div className="wrap"><Loading label="Loading profile…" /></div></section>;
  const related = (relQ.data?.items ?? []).filter((x) => x.id !== m.id).slice(0, 4);
  const share = () => {
    if (!navigator.clipboard) return toast.error('Copy is not supported in this browser.');
    navigator.clipboard.writeText(window.location.href).then(() => toast('Profile link copied.'), () => toast.error('Could not copy the link.'));
  };

  return (
    <>
      <section className="page-hero jaali-bg">
        <HeroPhoto />
        <div className="wrap" style={{ gridTemplateColumns: '1fr' }}>
          <div>
            <nav className="crumbs"><Link to="/directory"><ArrowLeft size={12} style={{ display: 'inline', marginRight: 4 }} />Back to e-Directory</Link></nav>
            <div className="profile-head">
              <PersonPhoto name={m.name} photo={m.photo} className="profile-photo" />
              <div>
                <div className="eyebrow eyebrow--light">{[m.area, m.enrolledYear && `Enrolled ${m.enrolledYear}`, m.lifeMember && 'Life member'].filter(Boolean).join(' · ')}</div>
                <h1 style={{ fontSize: 'var(--fs-2xl)', marginBottom: 8 }}>{adv(m.name)}</h1>
                {m.focus && <p className="lede" style={{ margin: 0 }}>{m.focus}</p>}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section--tight">
        <div className="wrap profile-body">
          <div className="card">
            {/* membership is { type: 'Regular' | 'Provisional', regularFrom }, sent only to signed-in visitors */}
            <div className="card__head"><h3>Membership details</h3>{m.membership?.type && <span className={`badge badge--plain badge--${m.membership.type === 'Regular' ? 'green' : 'gold'}`}>{m.membership.type} member</span>}</div>
            <div className="card__pad">
              <dl className="kv">
                <dt>Enrolment no.</dt><dd className="mono">{m.enrolment}</dd>
                <dt>Bar Council</dt><dd>Punjab &amp; Haryana</dd>
                {m.memberSince && <><dt>Member of DBA since</dt><dd>{m.memberSince}</dd></>}
                {m.experience != null && <><dt>Experience</dt><dd>{m.experience} years</dd></>}
                {m.chamber && <><dt>Chamber</dt><dd>{m.chamber}, Lawyers' Chambers Block</dd></>}
                <dt>Practice area</dt><dd>{m.area || '—'}</dd>
                {m.residence && <><dt>Residence</dt><dd>{m.residence}</dd></>}
                {m.bloodGroup && <><dt>Blood group</dt><dd><Droplet size={13} style={{ display: 'inline', color: 'var(--bad)', verticalAlign: -2 }} /> {m.bloodGroup}</dd></>}
                {m.languages?.length > 0 && <><dt>Languages</dt><dd>{m.languages.join(', ')}</dd></>}
              </dl>
            </div>
          </div>
          <div className="grid">
            <div className="card">
              <div className="card__head"><h3>Contact</h3><button className="btn btn--ghost btn--sm" onClick={share}><Share2 /> Share</button></div>
              <div className="card__pad">
                <ul className="contact-list" style={{ margin: 0 }}>
                  <li><Phone />{m.phone
                    ? <a className="mono" href={`tel:${m.phone.replace(/\s/g, '')}`}>{m.phone}</a>
                    : <span className="mono">{m.phoneMasked || '—'}</span>}</li>
                  {m.email && <li><Mail /><a href={`mailto:${m.email}`}>{m.email}</a></li>}
                  {m.address && <li><MapPin /><span>{m.address}</span></li>}
                  {!m.phone && <li><Lock /><span><Link to="/login">Sign in</Link> to see the full mobile number and email.</span></li>}
                </ul>
              </div>
            </div>
            {related.length > 0 && (
              <div className="card">
                <div className="card__head"><h3><Briefcase size={16} style={{ display: 'inline', verticalAlign: -2, marginRight: 6 }} />Also practising in {m.area}</h3></div>
                <div className="card__pad" style={{ display: 'grid', gap: 10 }}>
                  {related.map((r) => (
                    <Link key={r.id} to={`/directory/${r.id}`} className="mini-member">
                      <PersonPhoto name={r.name} photo={r.photo} className="mini-portrait" />
                      <span><strong>{adv(r.name)}</strong><span>{[r.experience != null && `${r.experience} yrs`, r.chamber].filter(Boolean).join(' · ')}</span></span>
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
