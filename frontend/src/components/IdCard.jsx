// Member identity card (admin → member → "ID card").
// A dialog shows the front and back; Print (or Ctrl+P while it is open) prints only
// the card, at the real card size — 85.6 × 54 mm, like a bank card — front and back
// side by side on a sheet, to cut out and laminate back to back.
// The back has the Bar office's address from Site Settings and, for members listed
// in the e-Directory, a QR code to their public profile so anyone can check the card.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { Info, Printer } from 'lucide-react';
import { site } from '../config/site';
import { useApi } from '../lib/api';
import { fmtDate, iso, today } from '../lib/dates';
import { adv } from '../lib/format';
import { mergeOffice } from '../lib/office';
import { Modal } from './ui';

/** 31 March at the end of this financial year (April–March): a card is valid till then. */
function fyEnd() {
  const t = today();
  return `${t.getMonth() >= 3 ? t.getFullYear() + 1 : t.getFullYear()}-03-31`;
}

function CardFront({ m }) {
  const membership = [m.lifeMember ? 'Life member' : m.membership?.type, m.memberSince && `since ${m.memberSince}`].filter(Boolean).join(' · ');
  return (
    <div className="idcard">
      <header className="idcard__band">
        <img className="idcard__logo" src="/logo-mark.svg" alt="" />
        <div className="idcard__org"><strong>{site.association}</strong><span>S.A.S. Nagar (Mohali), Punjab</span></div>
        <span className="idcard__tag">Member</span>
      </header>
      <div className="idcard__body">
        {m.photo
          ? <img className="idcard__photo" src={m.photo} alt="" />
          : <div className="idcard__photo idcard__photo--empty">Affix<br />photo</div>}
        <div className="idcard__info">
          <p className="idcard__name">{adv(m.name)}</p>
          <dl>
            {m.barMemberId && <><dt>Member ID</dt><dd className="idcard__mono">{m.barMemberId}</dd></>}
            <dt>Enrolment no.</dt><dd className="idcard__mono">{m.enrolment}</dd>
            {membership && <><dt>Membership</dt><dd>{membership}</dd></>}
            {m.chamber && <><dt>Chamber</dt><dd>{m.chamber}</dd></>}
            {m.bloodGroup && <><dt>Blood group</dt><dd>{m.bloodGroup}</dd></>}
            {m.phone && <><dt>Mobile</dt><dd>{m.phone}</dd></>}
          </dl>
        </div>
      </div>
      <footer className="idcard__foot">
        <span>{m.lifeMember ? <b>Valid for life</b> : <>Valid till <b>{fmtDate(fyEnd())}</b></>}</span>
        <span className="idcard__sign">Authorised signatory</span>
      </footer>
    </div>
  );
}

function CardBack({ office, qr }) {
  const address = String(office.address ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return (
    <div className="idcard idcard--back">
      <div className="idcard__back">
        <div className="idcard__back-text">
          <p className="idcard__back-title">{site.association}, {site.district}</p>
          <p>This card is the property of the Association. If found, please return it to the Bar office:</p>
          <address>{address.map((l) => <span key={l}>{l}</span>)}</address>
          {office.phone?.trim() && <p>Phone: {office.phone.trim()}</p>}
          {office.email?.trim() && <p>Email: {office.email.trim()}</p>}
        </div>
        {qr && (
          <figure className="idcard__qr">
            <div dangerouslySetInnerHTML={{ __html: qr }} />
            <figcaption>Scan to verify</figcaption>
          </figure>
        )}
      </div>
      <footer className="idcard__back-foot">{site.domain}</footer>
    </div>
  );
}

/** <IdCardModal m={member from GET /admin/members/:id} onClose={…} /> — for APPROVED members. */
export function IdCardModal({ m, onClose }) {
  const settings = useApi('/settings/public'); // the office address saved in Site Settings
  const office = mergeOffice(settings.data?.office);
  const ready = Boolean(settings.data || settings.error); // don't print the built-in placeholders by mistake
  const verifyUrl = m.showInDirectory ? `${window.location.origin}/directory/${m.id}` : null;
  const [qr, setQr] = useState('');

  useEffect(() => {
    let live = true;
    if (!verifyUrl) { setQr(''); return undefined; }
    QRCode.toString(verifyUrl, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#1A1E23', light: '#FFFFFF' } })
      .then((s) => { if (live) setQr(s); })
      .catch(() => { if (live) setQr(''); });
    return () => { live = false; };
  }, [verifyUrl]);

  // While the dialog is open, printing the page prints only the card sheet (styles: .idcard-sheet).
  useEffect(() => {
    document.body.classList.add('print-idcard');
    return () => document.body.classList.remove('print-idcard');
  }, []);

  const print = () => {
    const title = document.title;
    document.title = `ID card - ${adv(m.name)} (${m.enrolment})`; // the file name when saved as PDF
    window.addEventListener('afterprint', () => { document.title = title; }, { once: true });
    window.print();
  };

  const notes = [
    !m.photo && 'No photo yet: the member can add one in My Profile, or a passport photo can be pasted on the printed card.',
    m.duesPending && `Subscription dues are pending (${m.paidUntil ? `paid until ${fmtDate(m.paidUntil)}` : 'never paid'}).`,
    !m.showInDirectory && 'Hidden from the e-Directory, so the card has no QR code to verify it.',
  ].filter(Boolean);

  return (
    <Modal
      title="Member ID card" subtitle={`${adv(m.name)} · ${m.enrolment}`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Close</button><button className="btn btn--primary" onClick={print} disabled={!ready}><Printer /> Print</button></>}
    >
      <div className="idcard-preview">
        <span className="idcard-preview__label">Front</span>
        <div className="idcard-preview__card"><CardFront m={m} /></div>
        <span className="idcard-preview__label">Back</span>
        <div className="idcard-preview__card"><CardBack office={office} qr={qr} /></div>
      </div>
      {notes.length > 0 && <div className="note" style={{ marginTop: 18 }}><Info /><span>{notes.join(' ')}</span></div>}
      <p className="field__hint" style={{ margin: '14px 0 0' }}>Prints at the real card size (85.6 × 54 mm), both sides on one sheet: cut them out and laminate them back to back.</p>
      {createPortal(
        <div className="idcard-sheet" aria-hidden="true">
          <CardFront m={m} />
          <CardBack office={office} qr={qr} />
          <p className="idcard-sheet__note">{adv(m.name)} · {m.enrolment} · printed {fmtDate(iso(today()))}</p>
        </div>,
        document.body,
      )}
    </Modal>
  );
}
