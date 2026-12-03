// Courts in the database (Court table), for the e-Diary case form.
//   syncCourts() — the seeder: adds the default courts that are missing.
//   listCourts() — the API: the courts offered in the form.
import { DEFAULT_COURTS } from '../config/courts.js';
import { prisma } from '../lib/prisma.js';

/**
 * Add the default courts that the table doesn't have yet. Courts already in the
 * database — and any changes made there (order, hidden, extra courts) — are kept.
 * → { added: [names], total }
 */
export async function syncCourts(db = prisma) {
  const have = new Set((await db.court.findMany({ select: { name: true } })).map((c) => c.name));
  const added = DEFAULT_COURTS.filter((name) => !have.has(name));
  if (added.length) {
    await db.court.createMany({
      data: added.map((name) => ({ name, sortOrder: DEFAULT_COURTS.indexOf(name) })),
      skipDuplicates: true,
    });
  }
  return { added, total: await db.court.count() };
}

/** The courts offered in the form, in order. If the table is empty (seeder not run), the defaults. */
export async function listCourts(db = prisma) {
  const rows = await db.court.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: { name: true, active: true } });
  if (!rows.length) return [...DEFAULT_COURTS];
  return rows.filter((c) => c.active).map((c) => c.name);
}
