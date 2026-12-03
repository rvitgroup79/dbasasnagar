// Practice areas in the database (PracticeArea table).
//   syncPracticeAreas() — the seeder: adds the default areas that are missing.
//   listPracticeAreas() — the API: the areas offered in the forms.
import { DEFAULT_PRACTICE_AREAS } from '../config/practiceAreas.js';
import { prisma } from '../lib/prisma.js';

/**
 * Add the default practice areas that the table doesn't have yet. Areas already in
 * the database — and any changes made there (order, hidden, extra areas) — are kept.
 * → { added: [names], total }
 */
export async function syncPracticeAreas(db = prisma) {
  const have = new Set((await db.practiceArea.findMany({ select: { name: true } })).map((a) => a.name));
  const added = DEFAULT_PRACTICE_AREAS.filter((name) => !have.has(name));
  if (added.length) {
    await db.practiceArea.createMany({
      data: added.map((name) => ({ name, sortOrder: DEFAULT_PRACTICE_AREAS.indexOf(name) })),
      skipDuplicates: true,
    });
  }
  return { added, total: await db.practiceArea.count() };
}

/** The areas offered in the forms, in order. If the table is empty (seeder not run), the defaults. */
export async function listPracticeAreas(db = prisma) {
  const rows = await db.practiceArea.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: { name: true, active: true } });
  if (!rows.length) return [...DEFAULT_PRACTICE_AREAS];
  return rows.filter((a) => a.active).map((a) => a.name);
}
