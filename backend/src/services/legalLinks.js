// The links on the Legal Resources page, in the database (LegalLink table).
//   fillLegalLinks()  — the seeder: puts the default links in an empty table (or back, with reset).
//   listLegalLinks()  — the API: the links in page order.
// Unlike courts or form categories, nothing else links to these rows, so the admin panel may
// delete them, and the seeder never adds a default back into a table that already has links.
import { DEFAULT_LEGAL_LINKS, SECTION_KEYS } from '../config/legalLinks.js';
import { prisma } from '../lib/prisma.js';

/** The defaults as table rows, numbered in order within each section. */
function defaultRows() {
  const next = {};
  return DEFAULT_LEGAL_LINKS.map((l) => {
    next[l.section] = (next[l.section] ?? -1) + 1;
    return { section: l.section, group: l.group ?? null, label: l.label, url: l.url, note: l.note ?? null, icon: l.icon ?? null, sortOrder: next[l.section] };
  });
}

/**
 * Put the default links in the table if it has none. Links already there — and changes made in
 * Admin → Legal Links — are kept. With { reset: true } every link is replaced by the defaults.
 * → { added, kept, total }
 */
export async function fillLegalLinks(db = prisma, { reset = false } = {}) {
  const have = await db.legalLink.count();
  if (have && !reset) return { added: 0, kept: have, total: have };
  const rows = defaultRows();
  await db.$transaction([
    ...(have ? [db.legalLink.deleteMany({})] : []),
    db.legalLink.createMany({ data: rows }),
  ]);
  return { added: rows.length, kept: 0, removed: have, total: rows.length };
}

/** The links in page order (section, then order within it). Hidden ones only with { all: true }. */
export function listLegalLinks(db = prisma, { all = false } = {}) {
  return db.legalLink.findMany({
    where: all ? {} : { active: true },
    orderBy: [{ section: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }], // section: the enum's order = page order
  });
}

export const legalLinkOut = (l) => ({
  id: l.id, section: l.section, group: l.group, label: l.label, url: l.url, note: l.note, icon: l.icon, active: l.active, sortOrder: l.sortOrder,
});

/** Count per section, for the seeder's summary: "search 3 · courts 5 · …". */
export async function countBySection(db = prisma) {
  const rows = await db.legalLink.groupBy({ by: ['section'], _count: { _all: true } });
  const n = Object.fromEntries(rows.map((r) => [r.section, r._count._all]));
  return SECTION_KEYS.map((k) => `${k} ${n[k] ?? 0}`).join(' · ');
}
