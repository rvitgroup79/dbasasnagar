// The official forms of the District Courts, SAS Nagar (https://sasnagar.dcourts.gov.in/forms/),
// copied into frontend/public/forms/ so they are served with the website.
// `npm run db:seed:forms` puts them on the Forms (PDF) page (prisma/seed-forms.js).
// category: one of src/config/formCategories.js.
export const OFFICIAL_FORMS = [
  { name: 'Vakalatnama (Power of Attorney)', category: 'Court filing', file: 'vakalatnama.pdf', pages: 1 },
  { name: 'Memorandum of appearance of advocate', category: 'Court filing', file: 'memo-of-appearance.pdf', pages: 1 },
  { name: 'Index form of case filing', category: 'Court filing', file: 'index-form-case-filing.pdf', pages: 1 },
  { name: 'Objections check list', category: 'Court filing', file: 'objections-check-list.pdf', pages: 4 },
  { name: 'Opening sheets', category: 'Court filing', file: 'opening-sheets.pdf', pages: 1 },
  { name: 'List of documents produced by plaintiff / defendant', category: 'Court filing', file: 'list-of-documents.pdf', pages: 1 },
  { name: 'Address form', category: 'Court filing', file: 'address-form.pdf', pages: 1 },
  { name: 'Aadhaar holder consent form', category: 'Court filing', file: 'aadhaar-consent-form.pdf', pages: 1 },
  { name: 'Fard talbana', category: 'Court filing', file: 'fard-talbana.pdf', pages: 1 },
  { name: 'Bail bond (Form No. 45)', category: 'Criminal', file: 'bail-bond-form-45.pdf', pages: 1 },
  { name: 'Form for applying copy of document', category: 'Copying agency', file: 'copy-application-form.pdf', pages: 1 },
];
