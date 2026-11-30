import { Link } from 'react-router';
import { site } from '../config/site';

/**
 * The association seal (public/logo.svg). Large sizes use the full seal with
 * lettering; small sizes use the simplified mark so it stays legible.
 * Regenerate both with `node scripts/make-logo.mjs`.
 */
export function Mark({ className = 'brand__mark', full = true }) {
  return <img className={className} src={full ? '/logo.svg' : '/logo-mark.svg'} alt="" width="56" height="56" />;
}

/**
 * Public site shows the association's name; the members' area (product)
 * shows "Advocate e-Diary" as the title.
 */
export default function Brand({ light = false, to = '/', product = false, large = false }) {
  return (
    <Link to={to} className={`brand${light ? ' brand--light' : ''}${large ? ' brand--large' : ''}`} aria-label={`${site.association}, ${site.district} — home`}>
      <Mark full={large} />
      <span className="brand__text">
        <span className="brand__name">{product ? site.product : site.association}</span>
        {large && !product && <span className="brand__pa pa" lang="pa">ਜ਼ਿਲ੍ਹਾ ਬਾਰ ਐਸੋਸੀਏਸ਼ਨ, ਐਸ.ਏ.ਐਸ. ਨਗਰ</span>}
        <span className="brand__sub">{product ? 'DBA · SAS Nagar, Mohali' : 'S.A.S. Nagar (Mohali), Punjab'}</span>
      </span>
    </Link>
  );
}
