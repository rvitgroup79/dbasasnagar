// Form categories in the database (FormCategory table). Every form belongs to one (Form.categoryId).
//   syncFormCategories() — the seeder: adds the default categories that are missing.
//   listFormCategories() — the API: the categories offered when uploading a form.
//   formCategoryByName() — the category a form is being saved with.
import { DEFAULT_FORM_CATEGORIES } from '../config/formCategories.js';
import { prisma } from '../lib/prisma.js';

/**
 * Add the default categories that the table doesn't have yet. Categories already in the
 * database — and changes made there (order, hidden, extra categories) — are kept.
 * → { added: [names], total }
 */
export async function syncFormCategories(db = prisma) {
  const have = new Set((await db.formCategory.findMany({ select: { name: true } })).map((c) => c.name));
  const added = DEFAULT_FORM_CATEGORIES.filter((name) => !have.has(name));
  if (added.length) {
    await db.formCategory.createMany({
      data: added.map((name) => ({ name, sortOrder: DEFAULT_FORM_CATEGORIES.indexOf(name) })),
      skipDuplicates: true,
    });
  }
  return { added, total: await db.formCategory.count() };
}

/** Forms link to FormCategory rows, so an empty table (seeder never run) is filled with the defaults. */
async function ensureFilled(db) {
  if (!(await db.formCategory.count())) await syncFormCategories(db);
}

/** The categories offered when uploading a form, in order. */
export async function listFormCategories(db = prisma) {
  await ensureFilled(db);
  const rows = await db.formCategory.findMany({ where: { active: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: { name: true } });
  return rows.map((c) => c.name);
}

/** → { id, name, active } of the category with this name, or null. */
export async function formCategoryByName(name, db = prisma) {
  await ensureFilled(db);
  return db.formCategory.findUnique({ where: { name }, select: { id: true, name: true, active: true } });
}
