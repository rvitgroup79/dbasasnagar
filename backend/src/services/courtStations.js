// Court stations in the database (CourtStation table). Every judicial officer belongs to one (JudicialOfficer.stationId).
//   syncCourtStations()   — the seeder: adds the default stations that are missing.
//   listCourtStations()   — the API: the stations offered in Admin → Judicial Officers and shown on the public list.
//   courtStationByName()  — the station an officer is being saved with.
//   firstCourtStation()   — the station used when none is given (the first in the list).
import { DEFAULT_COURT_STATIONS } from '../config/courtStations.js';
import { prisma } from '../lib/prisma.js';

/**
 * Add the default stations that the table doesn't have yet, and give a default station its
 * address if it has none (e.g. made by the migration from the officers' old station text).
 * Stations already in the database — and changes made there (order, hidden, address, extra
 * stations) — are kept.
 * → { added: [names], filled: [names given an address], total }
 */
export async function syncCourtStations(db = prisma) {
  const rows = await db.courtStation.findMany({ select: { id: true, name: true, address: true } });
  const have = new Map(rows.map((s) => [s.name, s]));
  const added = DEFAULT_COURT_STATIONS.filter((s) => !have.has(s.name));
  if (added.length) {
    await db.courtStation.createMany({
      data: added.map((s) => ({ name: s.name, address: s.address ?? null, sortOrder: DEFAULT_COURT_STATIONS.indexOf(s) })),
      skipDuplicates: true,
    });
  }
  const filled = [];
  for (const s of DEFAULT_COURT_STATIONS) {
    const row = have.get(s.name);
    if (row && !row.address && s.address) {
      await db.courtStation.update({ where: { id: row.id }, data: { address: s.address } });
      filled.push(s.name);
    }
  }
  return { added: added.map((s) => s.name), filled, total: await db.courtStation.count() };
}

/** Officers link to CourtStation rows, so an empty table (seeder never run) is filled with the defaults. */
async function ensureFilled(db) {
  if (!(await db.courtStation.count())) await syncCourtStations(db);
}

/** The stations offered, in order: [{ name, address }]. */
export async function listCourtStations(db = prisma) {
  await ensureFilled(db);
  return db.courtStation.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: { name: true, address: true },
  });
}

/** → { id, name, active } of the station with this name, or null. */
export async function courtStationByName(name, db = prisma) {
  await ensureFilled(db);
  return db.courtStation.findUnique({ where: { name }, select: { id: true, name: true, active: true } });
}

/** → { id, name, active } of the first station offered, or null if every station is hidden. */
export async function firstCourtStation(db = prisma) {
  await ensureFilled(db);
  return db.courtStation.findFirst({
    where: { active: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: { id: true, name: true, active: true },
  });
}
