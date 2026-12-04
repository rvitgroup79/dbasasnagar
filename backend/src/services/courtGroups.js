// Groups of judicial officers in the database (CourtGroup table). Every officer belongs to one (JudicialOfficer.groupId).
//   syncCourtGroups()   — the seeder: adds the default groups that are missing.
//   listCourtGroups()   — the API: the groups offered in Admin → Judicial Officers, in order.
//   courtGroupByName()  — the group an officer is being saved with.
import { DEFAULT_COURT_GROUPS } from '../config/courtGroups.js';
import { prisma } from '../lib/prisma.js';

/**
 * Add the default groups that the table doesn't have yet, each at its place in the default list.
 * Groups already in the database — and changes made there (order, hidden, extra groups) — are kept.
 * → { added: [names], total }
 */
export async function syncCourtGroups(db = prisma) {
  const rows = await db.courtGroup.findMany({ select: { name: true } });
  const have = new Set(rows.map((g) => g.name));
  const added = DEFAULT_COURT_GROUPS.filter((name) => !have.has(name));
  if (added.length) {
    await db.courtGroup.createMany({
      data: added.map((name) => ({ name, sortOrder: DEFAULT_COURT_GROUPS.indexOf(name) })),
      skipDuplicates: true,
    });
  }
  return { added, total: await db.courtGroup.count() };
}

/** Officers link to CourtGroup rows, so an empty table (seeder never run) is filled with the defaults. */
async function ensureFilled(db) {
  if (!(await db.courtGroup.count())) await syncCourtGroups(db);
}

/** The groups offered, in order: [names]. */
export async function listCourtGroups(db = prisma) {
  await ensureFilled(db);
  const rows = await db.courtGroup.findMany({ where: { active: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: { name: true } });
  return rows.map((g) => g.name);
}

/** → { id, name, active } of the group with this name, or null. */
export async function courtGroupByName(name, db = prisma) {
  await ensureFilled(db);
  return db.courtGroup.findUnique({ where: { name }, select: { id: true, name: true, active: true } });
}
