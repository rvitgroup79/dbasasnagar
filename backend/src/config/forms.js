// The official forms of the District Courts, SAS Nagar (https://sasnagar.dcourts.gov.in/forms/),
// copied into frontend/public/forms/ so they are served with the website.
// `npm run db:seed:forms` puts them on the Forms (PDF) page (prisma/seed-forms.js).
// category: one of src/config/formCategories.js.
// name: exactly as on the court's page, in the same order.
export const OFFICIAL_FORMS = [
  { name: 'COPY OF LIST OF DOCUMENTS PRODUCED BY PLANTIFF AND DEFENDANT', category: 'Court filing', file: 'list-of-documents.pdf', pages: 1 },
  { name: 'COPY OF OBJECTIONS CHECK LIST', category: 'Court filing', file: 'objections-check-list.pdf', pages: 4 },
  { name: 'COPY OF ADDRESS FORM', category: 'Court filing', file: 'address-form.pdf', pages: 1 },
  { name: 'COPY OF BAIL BOND (Form No 45)', category: 'Criminal', file: 'bail-bond-form-45.pdf', pages: 1 },
  { name: 'COPY OF MEMORANDUM OF APPEARANCE OF ADVOCATE', category: 'Court filing', file: 'memo-of-appearance.pdf', pages: 1 },
  { name: 'COPY OF OPENING SHEETS', category: 'Court filing', file: 'opening-sheets.pdf', pages: 1 },
  { name: 'COPY OF VAKALATNAMA (Power of Attorney)', category: 'Court filing', file: 'vakalatnama.pdf', pages: 1 },
  { name: 'COPY OF AADHAR HOLDER CONSENT FORM', category: 'Court filing', file: 'aadhaar-consent-form.pdf', pages: 1 },
  { name: 'COPY OF FARD TALBANA', category: 'Court filing', file: 'fard-talbana.pdf', pages: 1 },
  { name: 'COPY OF FORM FOR APPLYING COPY OF DOCUMENT', category: 'Copying agency', file: 'copy-application-form.pdf', pages: 1 },
  { name: 'COPY OF INDEX FORM OF CASE FILING', category: 'Court filing', file: 'index-form-case-filing.pdf', pages: 1 },
];
