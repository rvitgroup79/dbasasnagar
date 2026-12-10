import { MessageCircle } from 'lucide-react';
import QrCode from './QrCode';

/** "Follow our WhatsApp Channel": a button, and a QR code for people reading on a computer. Nothing without a link. */
export default function FollowChannel({ url, className = '' }) {
  if (!url) return null;
  return (
    <aside className={`card follow-channel ${className}`} aria-label="WhatsApp Channel">
      <div className="follow-channel__text">
        <strong>Get notices on WhatsApp</strong>
        <p>Follow the Association’s WhatsApp Channel. It is free, and other followers can’t see your number.</p>
        <a className="btn btn--whatsapp" href={url} target="_blank" rel="noreferrer"><MessageCircle /> Follow our channel</a>
      </div>
      <div className="follow-channel__qr"><QrCode text={url} label="QR code that opens the WhatsApp Channel" size={116} /><span>Scan to follow</span></div>
    </aside>
  );
}
