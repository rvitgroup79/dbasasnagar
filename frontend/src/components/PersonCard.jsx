import { Phone } from 'lucide-react';

/** Neutral placeholder shown until the Association uploads a photograph. */
export function NoPhoto({ name, className = '' }) {
  return (
    <svg className={`portrait no-photo ${className}`} viewBox="0 0 120 140" preserveAspectRatio="xMidYMid slice" role="img" aria-label={name ? `No photo — ${name}` : 'No photo'}>
      <rect width="120" height="140" fill="#EFE9E0" />
      <circle cx="60" cy="54" r="20" fill="#D8CFC2" />
      <path d="M22 122c0-22 17-36 38-36s38 14 38 36v18H22z" fill="#D8CFC2" />
      <text className="no-photo__text" x="60" y="132" textAnchor="middle" fontSize="9" fontFamily="IBM Plex Sans, sans-serif" fontWeight="600" letterSpacing="1" fill="#8A7F72">NO PHOTO</text>
    </svg>
  );
}

/** Photo if the Association uploaded one, otherwise "No photo". */
export function PersonPhoto({ name, photo, className = '' }) {
  return photo
    ? <img className={`portrait ${className}`} src={photo} alt={name} loading="lazy" />
    : <NoPhoto name={name} className={className} />;
}

export default function PersonCard({ name, role, photo, phone, highlight = false }) {
  return (
    <article className={`bearer${highlight ? ' bearer--lead' : ''}`}>
      <PersonPhoto name={name} photo={photo} />
      <div className="bearer__body">
        <span className="bearer__role">{role}</span>
        <strong>{name}</strong>
        {phone && <span className="bearer__phone"><Phone /> {phone}</span>}
      </div>
    </article>
  );
}
