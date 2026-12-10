import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** A QR code for a link. `label` says what it opens, for screen readers. */
export default function QrCode({ text, label, size = 112 }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let live = true;
    QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#16202A', light: '#FFFFFF' } })
      .then((s) => { if (live) setSvg(s); })
      .catch(() => { if (live) setSvg(''); });
    return () => { live = false; };
  }, [text]);
  return <div className="qr-code" style={{ width: size, height: size }} role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: svg }} />;
}
