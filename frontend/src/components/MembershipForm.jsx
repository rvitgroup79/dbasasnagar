// BAR membership form, filled in from the member's record (admin → member → "Membership form", and the member's
// own e-Diary → My Profile). A dialog shows the form; Print (or Ctrl+P while it is open) prints only the form,
// always on one page, and the print window's "Save as PDF" downloads it, named after the member.
// Details that are not in the record yet print as an empty box, to fill in by hand. The photo box is always
// empty: a passport-size photograph is pasted on the printed form.
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Printer } from 'lucide-react';
import { site } from '../config/site';
import { useApi } from '../lib/api';
import { fmtDate, inr, iso, today } from '../lib/dates';
import { feeParts } from '../lib/fees';
import { adv } from '../lib/format';
import { mergeOffice } from '../lib/office';
import { Modal } from './ui';

/** The undertaking an applicant accepts before submitting the membership form (pages/public/Registration.jsx). */
export const UNDERTAKING = 'I undertake that the information provided by me in the membership form is true and correct. '
  + 'I also undertake that the scanned documents uploaded by me are the true copies of the original documents, without any tampering or editing.';

const lines = (s) => String(s ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const day = (at) => (at ? fmtDate(at.slice(0, 10)) : null); // '2026-12-11 10:41' → 11 Dec 2026

const PAGE_HEIGHT = 258; // mm: what fits on A4 and on US Letter paper, inside the margins
const FORM_WIDTH = 186; // mm, as .mform
// The paper, while the dialog is open. For every page, not a named one (page: …): Chrome starts a new sheet where
// the page name changes, so an empty element that a browser extension adds to the page printed as a blank first sheet.
// No page margin, so the browser has no room for its own date and web address lines; the form has its own (.mform-sheet).
const PAPER = '@page { size: A4 portrait; margin: 0; }';

/** A numbered section: boxes with a label and a value, two in a row (wide: the whole row). */
function Part({ title, rows }) {
  return (
    <section className="mform__part">
      <h3>{title}</h3>
      <dl>{rows.map(([label, value, wide]) => <div key={label} className={wide ? 'is-wide' : undefined}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </section>
  );
}

/** preview: an applicant's own form before they submit it (no approvals yet; their photo; the documents and the undertaking). */
function FormSheet({ m, office, preview = false }) {
  const phone = office.phone?.trim();
  const email = office.email?.trim();
  const paid = m.registration?.payments?.find((p) => p.statusCode === 'PAID'); // the membership fee paid when joining
  const parts = paid ? feeParts(paid.amount, paid.fund) : [];
  const approvals = [
    ['Secretary', m.recommendedBy, m.recommendedAt],
    ...(paid ? [['Treasurer (payment)', paid.recordedBy, paid.verifiedAt]] : []),
    ['President', m.approvedBy, m.approvedAt],
  ];
  const sections = [
    ['Personal details', [
      ['Full name', adv(m.name), true],
      ['Father’s / husband’s name', m.fatherName, true],
      ['Date of birth', m.dateOfBirth && fmtDate(m.dateOfBirth)], ['Blood group', m.bloodGroup],
      ['Mobile', m.phone],
      ['Email', m.email], ['Languages', m.languages?.join(', ')],
      ['Residence', m.residence, true],
    ]],
    ['Enrolment and practice', [
      ['Enrolment no.', m.enrolment], ['Year of enrolment', m.enrolledYear],
      ['Chamber', m.chamberNo], ...(preview ? [] : [['Practice area', m.area]]), // not asked on the membership form
      ['Office address', m.address, true],
    ]],
    preview && m.documentList && ['Documents', m.documentList.map(([label, file]) => [label, file || 'Not uploaded'])],
    paid && ['Membership fee', [
      ...parts.map(([label, rupees]) => [label, inr(rupees)]),
      ['Total paid', inr(paid.amount)], ['Receipt no.', paid.receiptNo],
      ['Paid on', fmtDate(paid.date)], ['Valid', paid.periodStart && `${fmtDate(paid.periodStart)} – ${fmtDate(paid.periodEnd)}`],
      ['Paid by', [paid.method, paid.reference && `UTR ${paid.reference}`].filter(Boolean).join(' · '), true],
    ]],
  ].filter(Boolean);
  return (
    <article className="mform">
      <header className="mform__head">
        <img src="/logo.svg" alt="" />
        <div>
          <strong>{site.association}</strong>
          <span className="pa" lang="pa">ਜ਼ਿਲ੍ਹਾ ਬਾਰ ਐਸੋਸੀਏਸ਼ਨ, ਐਸ.ਏ.ਐਸ. ਨਗਰ</span>
          <span>{lines(office.address).join(', ') || 'S.A.S. Nagar (Mohali), Punjab'}</span>
          {(phone || email) && <span>{[phone && `Phone ${phone}`, email].filter(Boolean).join(' · ')}</span>}
        </div>
      </header>

      <div className="mform__title">
        <div>
          <h2>BAR Membership Form{preview && ' (preview)'}</h2>
          <dl>
            {!preview && <div><dt>BAR ID</dt><dd className="mono">{m.barMemberId}</dd></div>}
            {m.referenceNo && <div><dt>Reference no.</dt><dd className="mono">{m.referenceNo}</dd></div>}
            {!preview && <div><dt>Date of membership</dt><dd>{m.memberSinceDate && fmtDate(m.memberSinceDate)}</dd></div>}
          </dl>
        </div>
        {preview && m.photoSrc
          ? <img className="mform__photo" src={m.photoSrc} alt="Your photo" style={{ objectFit: 'cover', padding: 0 }} />
          : <div className="mform__photo">Paste a recent<br />passport-size<br />photograph here</div>}
      </div>

      {sections.map(([title, rows], i) => <Part key={title} title={`${i + 1}. ${title}`} rows={rows} />)}

      {!preview && (
        <section className="mform__part">
          <h3>{sections.length + 1}. Approval</h3>
          <table>
            <thead><tr><th>Approved by</th><th>Name</th><th>Date</th><th>Signature</th></tr></thead>
            <tbody>{approvals.map(([role, name, at]) => <tr key={role}><td>{role}</td><td>{at && name}</td><td>{day(at)}</td><td /></tr>)}</tbody>
          </table>
        </section>
      )}

      <p className="mform__declare">{preview ? `Undertaking: ${UNDERTAKING}` : 'I confirm that the details given above are correct.'}</p>
      <div className="mform__sign"><span>Place</span><span>Date</span><span>Signature of the member</span></div>
      <footer className="mform__foot"><span>{site.domain}</span><span>Printed on {fmtDate(iso(today()))}</span></footer>
    </article>
  );
}

/**
 * <MembershipFormModal m={GET /admin/members/:id, or GET /me/membership-form} onClose={…} /> — for members.
 * preview: an applicant's form before they submit it (m: what they typed, with photoSrc and documentList).
 */
export function MembershipFormModal({ m, onClose, preview = false }) {
  const settings = useApi('/settings/public'); // the office address saved in Site Settings
  const office = mergeOffice(settings.data?.office);
  const ready = Boolean(settings.data || settings.error); // don't print the built-in placeholders by mistake

  const previewRef = useRef(null);
  const sheetRef = useRef(null);

  // While the dialog is open, printing the page prints only the form (styles: .mform-sheet), made a little
  // smaller if long details would not fit on one page. The preview has the same shape, so it is measured.
  useEffect(() => {
    if (preview) return undefined; // the preview is only looked at: no printing
    const fit = () => {
      const { width, height } = previewRef.current.querySelector('.mform').getBoundingClientRect();
      sheetRef.current.style.setProperty('--fit', Math.min(1, PAGE_HEIGHT / ((height / width) * FORM_WIDTH)));
    };
    document.body.classList.add('print-mform');
    window.addEventListener('beforeprint', fit);
    return () => {
      document.body.classList.remove('print-mform');
      window.removeEventListener('beforeprint', fit);
    };
  }, [preview]);

  const print = () => {
    const title = document.title;
    document.title = `BAR membership form - ${adv(m.name)} (${m.barMemberId ?? m.enrolment})`; // the file name when saved as PDF
    window.addEventListener('afterprint', () => { document.title = title; }, { once: true });
    window.print();
  };

  const sheet = <FormSheet m={m} office={office} preview={preview} />;
  return (
    <Modal
      title={preview ? 'Preview of your membership form' : 'BAR membership form'} subtitle={[adv(m.name), m.barMemberId ?? m.referenceNo].filter(Boolean).join(' · ')} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>Close</button>{!preview && <button type="button" className="btn btn--primary" onClick={print} disabled={!ready}><Printer /> Print / Save as PDF</button>}</>}
    >
      <div className="mform-preview"><div className="mform-preview__page" ref={previewRef}>{sheet}</div></div>
      <p className="field__hint" style={{ margin: '14px 0 0' }}>{preview
        ? <>This is how your form reads with the details you entered. Close it to make changes, then submit the form.</>
        : <>Filled in from the member’s record, on one page. The photo box is left empty: paste a photo on the printed form. To download it, choose <b>Save as PDF</b> in the print window.</>}</p>
      {!preview && createPortal(<div className="mform-sheet" aria-hidden="true" ref={sheetRef}><style>{PAPER}</style>{sheet}</div>, document.body)}
    </Modal>
  );
}
