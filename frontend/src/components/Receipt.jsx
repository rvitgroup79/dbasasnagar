// Subscription payment receipt (e-Diary → Subscription → "Receipt").
// A dialog shows the slip; Print (or Ctrl+P while it is open) prints only the slip, and the
// print window's "Save as PDF" downloads it, named after the receipt number.
// The letterhead has the Bar office's address, phone and email from Site Settings.
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Printer } from 'lucide-react';
import { site } from '../config/site';
import { useApi } from '../lib/api';
import { fmtDate, inr } from '../lib/dates';
import { feeParts } from '../lib/fees';
import { adv, rupeesInWords } from '../lib/format';
import { mergeOffice } from '../lib/office';
import { Modal } from './ui';

const lines = (s) => String(s ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

/**
 * The slip itself. `payment` is one row of GET /payments/mine (status PAID, with a receiptNo);
 * `member` has name and enrolment.
 */
export function ReceiptSlip({ payment: x, member, office }) {
  const phone = office.phone?.trim();
  const email = office.email?.trim();
  const parts = feeParts(x.amount, x.fund); // a new member: the membership fee and the security deposit / fund on their own lines
  const items = parts.length ? parts : [[x.planName ? `${x.planName} subscription` : 'Membership subscription', x.amount]];
  const covers = x.periodStart && x.periodEnd ? `${fmtDate(x.periodStart)} – ${fmtDate(x.periodEnd)}` : null;
  return (
    <article className="receipt">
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
        <h2>Subscription receipt</h2>
        <dl className="receipt__meta">
          <dt>Receipt no.</dt><dd className="mono">{x.receiptNo}</dd>
          <dt>Date</dt><dd>{fmtDate(x.date)}</dd>
        </dl>
      </div>

      <section className="receipt__from">
        <span className="receipt__label">Received with thanks from</span>
        <p className="receipt__name">{adv(member?.name ?? '')}</p>
        {member?.enrolment && <p>Enrolment no. <b className="mono">{member.enrolment}</b></p>}
        <div className="receipt__stamp" aria-label="Paid">Paid<small>{fmtDate(x.date)}</small></div>
      </section>

      <table className="receipt__items">
        <thead><tr><th>Description</th><th>Period</th><th className="right">Amount</th></tr></thead>
        <tbody>
          {items.map(([label, rupees], i) => (
            <tr key={label}>
              <td>{label}</td>
              <td>{i === 0 && <>{x.period}{covers && <small>{covers}</small>}</>}</td>
              <td className="right mono">{inr(rupees)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot><tr><td colSpan={2}>Total received</td><td className="right mono">{inr(x.amount)}</td></tr></tfoot>
      </table>
      <p className="receipt__words"><span className="receipt__label">Amount in words</span>{rupeesInWords(x.amount)}</p>

      <dl className="receipt__pay">
        <dt>Payment mode</dt><dd>{x.method || '—'}</dd>
        {x.reference && <><dt>Reference no.</dt><dd className="mono">{x.reference}</dd></>}
      </dl>

      <footer className="receipt__foot">
        <p>This is a computer-generated receipt and does not need a signature.<br />Thank you for supporting the Association.</p>
        <span>{site.domain}</span>
      </footer>
    </article>
  );
}

/** <ReceiptModal payment={…} member={user} onClose={…} /> */
export function ReceiptModal({ payment, member, onClose }) {
  const settings = useApi('/settings/public'); // the office address saved in Site Settings
  const office = mergeOffice(settings.data?.office);
  const ready = Boolean(settings.data || settings.error); // don't print the built-in placeholders by mistake

  // While the dialog is open, printing the page prints only the slip (styles: .receipt-sheet).
  useEffect(() => {
    document.body.classList.add('print-receipt');
    return () => document.body.classList.remove('print-receipt');
  }, []);

  const print = () => {
    const title = document.title;
    document.title = `Receipt ${payment.receiptNo}`; // the file name when saved as PDF
    window.addEventListener('afterprint', () => { document.title = title; }, { once: true });
    window.print();
  };

  const slip = <ReceiptSlip payment={payment} member={member} office={office} />;
  return (
    <Modal
      title="Payment receipt" subtitle={`${payment.receiptNo} · ${payment.period}`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Close</button><button className="btn btn--primary" onClick={print} disabled={!ready}><Printer /> Print / Save as PDF</button></>}
    >
      <div className="receipt-preview">{slip}</div>
      <p className="field__hint" style={{ margin: '14px 0 0' }}>To download it, choose <b>Save as PDF</b> in the print window.</p>
      {createPortal(<div className="receipt-sheet" aria-hidden="true">{slip}</div>, document.body)}
    </Modal>
  );
}
