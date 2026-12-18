// E-ticket (ticket orders) and donation receipt (donations) from the Donation & Tickets page, once the Treasurer has
// verified the payment. The same slip and printing as the subscription receipt (components/Receipt.jsx): Print prints
// only the slip, and "Save as PDF" in the print window downloads it, named after the reference no.
// Opened by the visitor from the link in the "payment verified" email (/donation-tickets/slip/:token).
import { site } from '../config/site';
import { fmtDate, inr } from '../lib/dates';
import { rupeesInWords } from '../lib/format';
import QrCode from './QrCode';

const lines = (s) => String(s ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

/** `order`: a verified order (status VERIFIED or HANDED_OVER) from /shop/status or /admin/online-orders. */
export function OrderSlip({ order: o, office }) {
  const tickets = o.kind === 'TICKETS';
  const phone = office.phone?.trim();
  const email = office.email?.trim();
  const handedOver = o.status === 'HANDED_OVER';
  return (
    <article className="receipt order-slip">
      <header className="receipt__head">
        <img className="receipt__logo" src="/logo.svg" alt="" />
        <div className="receipt__org">
          <strong>{site.association}</strong>
          <span className="receipt__pa pa" lang="pa">ਜ਼ਿਲ੍ਹਾ ਬਾਰ ਐਸੋਸੀਏਸ਼ਨ, ਐਸ.ਏ.ਐਸ. ਨਗਰ</span>
          <span>{lines(office.address).join(', ') || 'S.A.S. Nagar (Mohali), Punjab'}</span>
          {(phone || email) && <span>{[phone && `Phone ${phone}`, email].filter(Boolean).join(' · ')}</span>}
        </div>
      </header>

      <div className="receipt__titlebar">
        <h2>{tickets ? 'E-Ticket' : 'Donation receipt'}</h2>
        <dl className="receipt__meta">
          <dt>Reference no.</dt><dd className="mono">{o.refNo}</dd>
          <dt>Verified on</dt><dd>{fmtDate(o.verifiedOn)}</dd>
        </dl>
      </div>

      <section className="receipt__from">
        <span className="receipt__label">{tickets ? 'Issued to' : 'Received with thanks from'}</span>
        <p className="receipt__name">{o.name}</p>
        <div className="receipt__stamp" aria-label={handedOver ? 'Collected' : tickets ? 'Paid' : 'Received'}>
          {handedOver ? 'Collected' : tickets ? 'Paid' : 'Received'}<small>{fmtDate(o.verifiedOn)}</small>
        </div>
      </section>

      <table className="receipt__items">
        <thead>{tickets
          ? <tr><th>Ticket</th><th className="right">Qty</th><th className="right">Rate</th><th className="right">Amount</th></tr>
          : <tr><th>Description</th><th className="right">Amount</th></tr>}
        </thead>
        <tbody>{tickets
          ? o.items.map((l) => <tr key={l.type}><td>{l.name}</td><td className="right mono">{l.quantity}</td><td className="right mono">{inr(l.price)}</td><td className="right mono">{inr(l.amount)}</td></tr>)
          : <tr><td>Donation to the Association{o.purpose && <small>For: {o.purpose}</small>}</td><td className="right mono">{inr(o.amount)}</td></tr>}
        </tbody>
        <tfoot><tr><td colSpan={tickets ? 3 : 1}>Total paid</td><td className="right mono">{inr(o.amount)}</td></tr></tfoot>
      </table>
      <p className="receipt__words"><span className="receipt__label">Amount in words</span>{rupeesInWords(o.amount)}</p>

      <div className="order-slip__pay">
        <dl className="receipt__pay">
          <dt>Payment mode</dt><dd>{o.method || '—'}</dd>
          {o.reference && <><dt>UTR / reference no.</dt><dd className="mono">{o.reference}</dd></>}
          {tickets && <><dt>Status</dt><dd>{handedOver ? 'Tickets collected' : 'Ready to collect at the Bar office'}</dd></>}
        </dl>
        {/* The office scans it to find the order: the reference no. */}
        <figure className="order-slip__qr"><QrCode text={o.refNo} label={`Reference no. ${o.refNo}`} size={78} /><figcaption className="mono">{o.refNo}</figcaption></figure>
      </div>

      <footer className="receipt__foot">
        <p>{tickets
          ? <>Show this e-ticket at the Bar office to collect your tickets.<br />Computer-generated; no signature needed.</>
          : <>This is a computer-generated receipt and does not need a signature.<br />Thank you for supporting the Association.</>}</p>
        <span>{site.domain}</span>
      </footer>
    </article>
  );
}

/** Print the slip on the page (.receipt-sheet); saved as PDF, the file is named after the reference no. */
export function printSlip(order) {
  const before = document.title;
  document.title = `${order.kind === 'TICKETS' ? 'E-Ticket' : 'Donation receipt'} ${order.refNo}`;
  window.addEventListener('afterprint', () => { document.title = before; }, { once: true });
  window.print();
}

