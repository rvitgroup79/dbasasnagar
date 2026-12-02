import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/**
 * UPI QR code for paying the subscription from any UPI app (GPay, PhonePe,
 * Paytm, BHIM). `link` is the upi://pay… link returned by
 * POST /api/payments/order — the payee, amount and note are built into it.
 */
export default function UpiQr({ link, upiId, amount, size = 180 }) {
  const [svg, setSvg] = useState('');

  useEffect(() => {
    let live = true;
    if (!link) { setSvg(''); return undefined; }
    QRCode.toString(link, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#16202A', light: '#FFFFFF' } })
      .then((s) => { if (live) setSvg(s); })
      .catch(() => { if (live) setSvg(''); });
    return () => { live = false; };
  }, [link]);

  return (
    <figure className="upi-qr">
      <div className="upi-qr__code" style={{ width: size, height: size }} role="img" aria-label={`UPI QR code to pay ₹${amount}`}
        dangerouslySetInnerHTML={{ __html: svg }} />
      <figcaption>
        <strong>Scan with any UPI app</strong>
        <span>GPay · PhonePe · Paytm · BHIM</span>
        {upiId && <span className="mono">{upiId}</span>}
      </figcaption>
    </figure>
  );
}
