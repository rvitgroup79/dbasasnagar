// The form categories the database starts with (Admin → Forms, public Important Forms page).
// `npm run db:seed:form-categories` copies them into the FormCategory table, and from then
// on the table decides (see services/formCategories.js). Every form links to one of its rows,
// so if the table is still empty it is filled with these the first time it is needed.
export const DEFAULT_FORM_CATEGORIES = [
  'Court filing',
  'Criminal',
  'Family',
  'Copying agency',
  'Legal aid',
  'Association',
];
