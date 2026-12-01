import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { site } from '../config/site';

/**
 * UPI QR code for paying the subscription from any UPI app (GPay, PhonePe,
 * Paytm, BHIM). The amount and a note are built into the code.
 * site.upi.id is a SAMPLE — replace with the Association's bank UPI ID.
 */
export default function UpiQr({ amount, note, size = 180 }) {
  const [svg, setSvg] = useState('');
  const uri = `upi://pay?pa=${encodeURIComponent(site.upi.id)}&pn=${encodeURIComponent(site.upi.name)}&am=${amount}&cu=INR&tn=${encodeURIComponent(note)}`;

  useEffect(() => {
    let live = true;
    QRCode.toString(uri, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#16202A', light: '#FFFFFF' } })
      .then((s) => { if (live) setSvg(s); });
    return () => { live = false; };
  }, [uri]);

  return (
    <figure className="upi-qr">
      <div className="upi-qr__code" style={{ width: size, height: size }} role="img" aria-label={`UPI QR code to pay ₹${amount}`}
        dangerouslySetInnerHTML={{ __html: svg }} />
      <figcaption>
        <strong>Scan with any UPI app</strong>
        <span>GPay · PhonePe · Paytm · BHIM</span>
        <span className="mono">{site.upi.id}</span>
      </figcaption>
    </figure>
  );
}
