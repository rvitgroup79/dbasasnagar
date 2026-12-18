// The DBA's membership application form, as on paper (the office's printed form, 6 pages), filled in from the
// record: admin → member → "Membership form", the member's own e-Diary → My Profile, and the applicant's
// "View form" before they submit it (preview). A dialog shows the pages; Print (or Ctrl+P while it is open)
// prints only the form, one A4 sheet per page, and the print window's "Save as PDF" downloads it.
//   1–3  Application for provisional membership: items 1–13, the undertakings 14–17, enclosures, the declaration
//   4    Conditions of the membership, and For Office Use Only
//   5    Recommendation form: five advocates sign it
//   6    Affidavit, to be attested by a Notary / Executive Magistrate
// What is not in the record yet prints as a blank line, to fill in by hand. Signatures are always by hand.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Printer, ZoomIn, ZoomOut } from 'lucide-react';
import { site } from '../config/site';
import { fmtDate } from '../lib/dates';
import { adv, plainName } from '../lib/format';
import { Modal } from './ui';

/** Items 14–17 of the application: printed on the form (page 2). */
export const UNDERTAKINGS = [
  'I undertake that my membership with this DBA, Mohali is provisional only for a period of two years since the date of approval of this application, and I shall not claim the right to cast vote in the General Elections of DBA, Mohali and shall not claim a permanent chamber at Judicial Courts Complex, Sector 76, Mohali until and unless I get confirmation as a permanent member of DBA, Mohali after two years of continuous practice from the President of DBA, Mohali.',
  'I undertake that my membership shall cease automatically if I fail to deposit two consecutive subscriptions to the DBA, Mohali.',
  'I undertake not to indulge in any anti-bar activity in any manner. In case I am found to be part of any such activity, my provisional membership of DBA, Mohali shall be deemed to be cancelled without any notice.',
  'I shall be bound to abide by the rules and regulations of the constitution of the District Bar Association, Mohali.',
];

/** The undertaking an applicant accepts before submitting the online form (MembershipFormCard.jsx). */
export const UNDERTAKING = 'I undertake that the information provided by me in the membership form is true and correct. '
  + 'I also undertake that the scanned documents uploaded by me are the true copies of the original documents, without any tampering or editing.';

const CONDITIONS = [
  'That the membership shall be provisional for the period of two years from the date of the approval of this membership application and it shall be confirmed after the lapse of the period of two years, and till then the member shall have no right to cast vote or to claim any chamber.',
  'That the membership is the total discretion of the President of DBA, Mohali, and if the President deems fit, the application may be referred to the executive committee or the committee constituted for the purpose to consider the application or to take a decision on it, and if the application is declined the fees deposited shall be non-refundable.',
  'That the membership shall cease automatically if the member fails to deposit three consecutive subscriptions to the District Bar Association, SAS Nagar.',
  'That the recommendation for the membership must be by a regular and practising member of District Bar Association, SAS Nagar with the experience of at least 10 years.',
  'That if any information supplied in the application form or any content of it is found false, then it may lead to the cancellation of the application and the applicant may not claim the refund.',
  'That the member shall abide by all the rules and regulations of District Bar Association, SAS Nagar.',
];

const ENCLOSURES = [
  'Enrolment certificate issued by Bar Council(s)',
  'Residential proof of one local district & permanent residence (Aadhaar Card / Voter Card / Driving Licence / Ration Card)',
  'Copy of receipt issued by DBA, Mohali pertaining to annual subscription.',
  'An affidavit duly attested by Notary / Executive Magistrate (Annexure-I)',
  'Details of earlier Govt. Service / Semi Govt. / Private and, if pensioner, the details of PPO order duly certified from the bank or any other competent authority.',
];
const FEES = [
  ['(a) Within two years from the date of enrolment', 'Rs. 3000 + 1200 = Rs. 4,200/-'],
  ['(b) After two years from the date of enrolment', 'Rs. 4000 + 1200 = Rs. 5,200/-'],
  ['(c) After retirement from Govt. Service / Semi Govt. / Private, and if pensioner', 'Rs. 11000 + 1200 = Rs. 12,200/-'],
];

const AFFIDAVIT = [
  'That the deponent has applied for provisional membership of DBA, Mohali and the contents / information mentioned in the accompanying form of application are true and correct to the knowledge and belief of the deponent and nothing has been concealed therein.',
  'That the deponent undertakes that the membership of the deponent with this DBA, Mohali is provisional only for a period of two years since the date of approval of this application, and the deponent shall not claim the right to cast vote in the General Elections of DBA, Mohali and shall not claim a permanent chamber at Judicial Courts Complex, Sector 76, Mohali until and unless the deponent gets confirmation as a permanent member of DBA, Mohali after two years of continuous practice.',
  'That I have gone through and read over the contents of the membership application form and all the conditions mentioned therein, and I have signed the application form after admitting the same to be correct.',
  'That the deponent undertakes not to indulge in any anti-bar activity in any manner. In case the deponent is found to be part of any such activity, the provisional membership of the deponent shall be deemed to be cancelled without any notice.',
  'That the deponent shall be bound to abide by the rules and regulations of the constitution of the District Bar Association, Mohali.',
];

const lines = (s) => String(s ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const oneLine = (s) => lines(s).join(', ');
const day = (at) => (at ? fmtDate(String(at).slice(0, 10)) : null); // '2026-12-11 10:41' → 11 Dec 2026
/** The financial year a date falls in: '2026-12-18' → '2026-27'. */
const financialYear = (d) => {
  if (!d) return null;
  const [y, m] = d.split('-').map(Number);
  const from = m >= 4 ? y : y - 1;
  return `${from}-${String(from + 1).slice(2)}`;
};

// One A4 sheet per page: printed with no page margin (PAPER), so the browser adds no date or web address.
const PAPER = '@page { size: A4 portrait; margin: 0; }';

/** A filled-in value on its dotted line; empty: a blank line to write on. */
const Fill = ({ children, w }) => <span className="dform__fill" style={w ? { minWidth: w } : undefined}>{children || '\u00a0'}</span>;

function Page({ n, of, refNo, dense, children }) {
  return (
    <section className={`dform__page${dense ? ' dform__page--dense' : ''}`}>
      <div className="dform__body">{children}</div>
      <footer className="dform__foot"><span>{site.association}{refNo ? ` · ${refNo}` : ''}</span><span>Page {n} of {of}</span></footer>
    </section>
  );
}

/** A numbered item: its label, then the answer on a line (or a few lines for an address). */
function Item({ n, label, value, rows = 1 }) {
  const parts = rows > 1 ? lines(value) : [value];
  return (
    <div className="dform__item">
      <span className="dform__n">{n}.</span>
      <span className="dform__label">{label}</span>
      <span className="dform__colon">:</span>
      <span className="dform__answer">
        {Array.from({ length: Math.max(rows, parts.length) }, (_, i) => <Fill key={i}>{rows > 1 ? parts[i] : value}</Fill>)}
      </span>
    </div>
  );
}

/** preview: an applicant's own form before they submit it. */
function FormSheets({ m, preview }) {
  const name = plainName(m.name).toUpperCase();
  const advocate = plainName(m.name); // no "Adv": the form says "Advocate" after the name
  const paid = m.registration?.payments?.find((p) => p.statusCode === 'PAID'); // the membership fee paid when joining
  const formDate = day(m.formSubmittedAt);
  const photo = m.photoSrc ?? m.photo;
  const refNo = m.referenceNo ?? m.barMemberId;
  const relation = m.fatherName ? `S/o, D/o or W/o ${m.fatherName}` : '';
  const correspondence = oneLine(m.address) || (m.residence ? 'Same as permanent address' : '');
  const mentor = [m.mentorName && plainName(m.mentorName), m.mentorChamber && `Chamber No. ${m.mentorChamber}`].filter(Boolean).join(', ');
  // The date when we have it (the form once asked it), else the year of enrolment.
  // The enrolment no. as on the licence, with the year: P/23456/2026.
  const enrolNo = m.enrolment && m.enrolledYear && !/\/\d{4}$/.test(m.enrolment) ? `${m.enrolment}/${m.enrolledYear}` : m.enrolment;
  const enrolment = [enrolNo, m.enrolmentDate && `dated ${fmtDate(m.enrolmentDate)}`].filter(Boolean).join(', ');
  const PAGES = 6;

  return (
    <div className="dform">
      {/* ── Page 1: the application, items 1–9 ── */}
      <Page n={1} of={PAGES} refNo={refNo}>
        <header className="dform__letterhead">
          <img src="/logo.svg" alt="" />
          <div><strong>{site.association}</strong><span>Judicial Courts Complex, Sector 76, SAS Nagar (Mohali)</span></div>
        </header>
        <div className="dform__nos">
          <span>Form No. <Fill w="28mm">{m.referenceNo}</Fill> Dt. <Fill w="26mm">{formDate}</Fill></span>
          <span>Receipt No. <Fill w="26mm">{paid?.receiptNo}</Fill> Dt. <Fill w="26mm">{paid && fmtDate(paid.date)}</Fill></span>
        </div>
        <div className="dform__to">
          <div>
            <p>To</p>
            <p className="dform__addr">The President<br />District Bar Association,<br />SAS Nagar (Mohali)</p>
          </div>
          {photo ? <img className="dform__photo" src={photo} alt="" /> : <div className="dform__photo">PHOTO</div>}
        </div>
        <div className="dform__subject"><span>Subject:</span><span>Application for provisional membership of District Bar Association SAS Nagar (Mohali)</span></div>
        <p>Sir,</p>
        <p className="dform__para">I, <Fill w="70mm">{advocate}</Fill> <Fill w="70mm">{relation}</Fill>, do hereby apply for the membership of District Bar Association SAS Nagar (Mohali). My personal bio data and required information for the bar is as under:</p>
        <div className="dform__items">
          <Item n={1} label="Name (in capital letters)" value={name} />
          <Item n={2} label="Father’s / Husband’s Name" value={m.fatherName} />
          <Item n={3} label="Permanent Address" value={m.residence} rows={3} />
          <Item n={4} label="Correspondence Address" value={correspondence} rows={2} />
          <Item n={5} label="Contact No(s) (WhatsApp no. if any)" value={m.phone ?? m.mobile} />
          <Item n={6} label="E-mail ID (if any)" value={m.email} />
          <Item n={7} label="Date of Birth" value={m.dateOfBirth && fmtDate(m.dateOfBirth)} />
          <Item n={8} label="Place of practice" value={m.placeOfPractice} />
          <Item n={9} label="Enrolment No. & Date as mentioned on licence issued by Bar Council" value={enrolment} />
        </div>
      </Page>

      {/* ── Page 2: items 10–17 ── */}
      <Page n={2} of={PAGES} refNo={refNo}>
        <div className="dform__items">
          <Item n={10} label="Have you taken membership of any other Bar Association? If yes, provide particulars and certificate from the concerned Bar Association" value={m.otherBarMembership} />
          <Item n={11} label="Where would you like to cast vote, in case of confirmation of membership as permanent member of DBA, Mohali after two years? A separate application has to be filed before the President DBA Mohali for obtaining the right to vote." value={m.votePlace} />
          <Item n={12} label="Name of Advocate & Chamber No. under whom you would like to start practice (signature of said Advocate is mandatory, being one of the identifiers on this form)" value={mentor} />
          <Item n={13} label="Have you remained in any Govt / Semi Govt / Private service? If yes, provide particulars, and if pensioner then the details of PPO order duly certified from the bank or any other competent authority." value={m.pastService} />
        </div>
        <div className="dform__mentor-sign"><span>Signature of the Advocate named at item 12</span></div>
        <ol className="dform__list" start={14}>{UNDERTAKINGS.map((t) => <li key={t}>{t}</li>)}</ol>
        <h4 className="dform__h4">Enclosure(s):</h4>
        <ol className="dform__list dform__list--small"><li>{ENCLOSURES[0]}</li></ol>
      </Page>

      {/* ── Page 3: enclosures 2–6, the declaration ── */}
      <Page n={3} of={PAGES} refNo={refNo}>
        <ol className="dform__list dform__list--small" start={2}>
          {ENCLOSURES.slice(1).map((t) => <li key={t}>{t}</li>)}
          <li>
            Membership fee:
            <table className="dform__fees"><tbody>{FEES.map(([what, rs]) => <tr key={what}><td>{what}</td><td>{rs}</td></tr>)}</tbody></table>
          </li>
        </ol>
        <p className="dform__para dform__declare">
          I, <Fill w="55mm">{advocate}</Fill> Advocate, <Fill w="32mm">{enrolNo}</Fill> have deposited a membership fee plus annual subscription for the
          financial year of <Fill w="22mm">{financialYear(paid?.periodStart ?? paid?.date)}</Fill> vide receipt No. <Fill w="24mm">{paid?.receiptNo}</Fill> dated <Fill w="26mm">{paid && fmtDate(paid.date)}</Fill> and
          you are hereby requested to kindly grant me the provisional membership of the District Bar Association, SAS Nagar (Mohali).
        </p>
        <div className="dform__signrow"><span>Dated <Fill w="35mm">{preview ? '' : formDate}</Fill></span><span className="dform__sign">Signature of Applicant / Advocate</span></div>
        <p className="dform__note"><b>Note:</b> If any of the information mentioned by the applicant in the above application form or any document is found to be false or forged, then the provisional membership of the applicant shall be deemed to have ceased immediately and no notice would be sent to the applicant qua the same.</p>
        {preview && (
          <div className="dform__online">
            <b>Accepted online:</b> {UNDERTAKING}
          </div>
        )}
      </Page>

      {/* ── Page 4: conditions, office use ── */}
      <Page n={4} of={PAGES} refNo={refNo} dense>
        <h3 className="dform__title">Conditions of the Membership</h3>
        <ol className="dform__list">{CONDITIONS.map((t) => <li key={t}>{t}</li>)}</ol>
        <p className="dform__para">
          I, <Fill w="55mm">{advocate}</Fill> Advocate bearing Enrolment No. <Fill w="32mm">{enrolNo}</Fill>, R/o <Fill w="60mm">{oneLine(m.residence)}</Fill> has read over the conditions of membership and agree to the terms and conditions mentioned above.
        </p>
        <div className="dform__signrow"><span /><span className="dform__sign">Signature</span></div>
        <h4 className="dform__h4">Enclosure(s):</h4>
        <ol className="dform__list dform__list--small">{ENCLOSURES.slice(0, 4).map((t) => <li key={t}>{t}</li>)}</ol>
        <div className="dform__office">
          <h4>For Office Use Only</h4>
          <p>The form is examined and is hereby accepted / rejected: <Fill w="45mm">{m.approvedAt && !preview ? `Accepted on ${day(m.approvedAt)}` : ''}</Fill></p>
          <div className="dform__office-sign">
            <span>Signature of General Secretary</span>
            <span>President<br />District Bar Association<br />SAS Nagar Mohali</span>
          </div>
        </div>
      </Page>

      {/* ── Page 5: recommendation form ── */}
      <Page n={5} of={PAGES} refNo={refNo}>
        <h3 className="dform__title">Recommendation Form</h3>
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="dform__recommend">
            <p className="dform__para">
              I, <Fill w="50mm" /> Advocate bearing Enrolment No. <Fill w="30mm" />, R/o <Fill w="100%" /> personally
              known to <Fill w="50mm">{advocate}</Fill> Advocate bearing Enrolment No. <Fill w="30mm">{enrolNo}</Fill> since <Fill w="12mm" /> years
              and I recommend the applicant for membership with the DBA, SAS Nagar (Mohali).
            </p>
            <div className="dform__signrow"><span /><span className="dform__sign">Signature</span></div>
          </div>
        ))}
      </Page>

      {/* ── Page 6: affidavit ── */}
      <Page n={6} of={PAGES} refNo={refNo}>
        <h3 className="dform__title">Affidavit</h3>
        {/* As on the paper form: the name on one long line, then the declaration below it. */}
        <p className="dform__affiant">I, <Fill>{advocate}</Fill>,</p>
        <p className="dform__para">do hereby solemnly affirm and declare as under:</p>
        <ol className="dform__list dform__list--affidavit">{AFFIDAVIT.map((t) => <li key={t}>{t}</li>)}</ol>
        <div className="dform__signrow"><span /><span className="dform__sign">Deponent</span></div>
        <h4 className="dform__h4">Verification:</h4>
        <p className="dform__para">Verified that the contents of my above affidavit are true and correct to my knowledge and belief, and no part of it is false and nothing has been concealed therein.</p>
        <p className="dform__para">Verified at <Fill w="50mm" /></p>
        <div className="dform__signrow"><span>Dated: <Fill w="35mm" /></span><span className="dform__sign">Deponent</span></div>
      </Page>
    </div>
  );
}

const PAGE_PX = 210 * (96 / 25.4); // an A4 page's width on screen at 100%
const ZOOMS = [0.3, 0.4, 0.5, 0.6, 0.75, 0.9, 1, 1.25, 1.5];

/** The pages one under another, with Zoom out / Zoom in / Fit width. Starts at the width of the dialog. */
function ZoomView({ children }) {
  const boxRef = useRef(null);
  const [fit, setFit] = useState(0.6);
  const [zoom, setZoom] = useState(null); // null: fit the width
  useLayoutEffect(() => {
    const box = boxRef.current;
    const measure = () => setFit(Math.max(0.25, Math.min(1.5, (box.clientWidth - 32) / PAGE_PX)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, []);
  const z = zoom ?? fit;
  const step = (dir) => setZoom(dir > 0 ? (ZOOMS.find((v) => v > z + 0.001) ?? ZOOMS.at(-1)) : ([...ZOOMS].reverse().find((v) => v < z - 0.001) ?? ZOOMS[0]));
  return (
    <>
      <div className="dform-zoom" role="toolbar" aria-label="Zoom">
        <button type="button" className="btn btn--sm btn--icon" onClick={() => step(-1)} disabled={z <= ZOOMS[0]} aria-label="Zoom out" title="Zoom out"><ZoomOut /></button>
        <span className="dform-zoom__value" aria-live="polite">{Math.round(z * 100)}%</span>
        <button type="button" className="btn btn--sm btn--icon" onClick={() => step(1)} disabled={z >= ZOOMS.at(-1)} aria-label="Zoom in" title="Zoom in"><ZoomIn /></button>
        <button type="button" className="btn btn--sm" onClick={() => setZoom(null)} disabled={zoom === null}><Maximize2 /> Fit width</button>
      </div>
      <div className="dform-preview" ref={boxRef} style={{ '--zoom': z }}>{children}</div>
    </>
  );
}

/**
 * <MembershipFormModal m={GET /admin/members/:id, or GET /me/membership-form} onClose={…} /> — for members.
 * preview: an applicant's form before they submit it (m: what they typed, with photoSrc).
 */
export function MembershipFormModal({ m, onClose, preview = false }) {
  // While the dialog is open, printing the page prints only the form (styles: .dform-sheet).
  useEffect(() => {
    if (preview) return undefined; // the preview is only looked at: no printing
    document.body.classList.add('print-mform');
    return () => document.body.classList.remove('print-mform');
  }, [preview]);

  const print = () => {
    const title = document.title;
    document.title = `DBA membership form - ${adv(m.name)} (${m.barMemberId ?? m.referenceNo ?? m.enrolment})`; // the file name when saved as PDF
    window.addEventListener('afterprint', () => { document.title = title; }, { once: true });
    window.print();
  };

  const sheets = <FormSheets m={m} preview={preview} />;
  return (
    <Modal
      wide
      title={preview ? 'Preview of your membership form' : 'Membership form'} subtitle={[adv(m.name), m.barMemberId ?? m.referenceNo].filter(Boolean).join(' · ')} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>Close</button>{!preview && <button type="button" className="btn btn--primary" onClick={print}><Printer /> Print / Save as PDF</button>}</>}
    >
      <ZoomView>{sheets}</ZoomView>
      <p className="field__hint" style={{ margin: '14px 0 0' }}>{preview
        ? <>This is how your form reads with the details you entered: 6 pages, as the Bar office’s printed form. Close it to make changes, then submit the form.</>
        : <>6 pages, as the Bar office’s printed form. Signatures, the recommendation and the affidavit are done by hand on the printout. To download it, choose <b>Save as PDF</b> in the print window.</>}</p>
      {!preview && createPortal(<div className="dform-sheet" aria-hidden="true"><style>{PAPER}</style>{sheets}</div>, document.body)}
    </Modal>
  );
}
