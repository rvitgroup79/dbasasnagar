// Courts in the database (Court table), for the e-Diary case form.
//   syncCourts() — the seeder: puts the default courts in an empty table.
//   listCourts() — the API: the courts offered in the form.
//   allCourts()  — Admin → Website Content → Courts (routes/admin/courts.js): hidden ones too.
import { DEFAULT_COURTS } from '../config/courts.js';
import { prisma } from '../lib/prisma.js';

const inOrder = [{ sortOrder: 'asc' }, { name: 'asc' }];

/**
 * Put the default courts in the table if it has none. A table with courts is left as it is:
 * one renamed or deleted in the admin panel must not come back.
 * → { added: [names], total }
 */
export async function syncCourts(db = prisma) {
  const total = await db.court.count();
  if (total) return { added: [], total };
  await db.court.createMany({ data: DEFAULT_COURTS.map((name, sortOrder) => ({ name, sortOrder })), skipDuplicates: true });
  return { added: [...DEFAULT_COURTS], total: await db.court.count() };
}

/** Every court in order, hidden ones too. */
export const allCourts = (db = prisma) => db.court.findMany({ orderBy: inOrder });

/** The courts offered in the form, in order. If the table is empty (seeder not run), the defaults. */
export async function listCourts(db = prisma) {
  const rows = await allCourts(db);
  if (!rows.length) return [...DEFAULT_COURTS];
  return rows.filter((c) => c.active).map((c) => c.name);
}
