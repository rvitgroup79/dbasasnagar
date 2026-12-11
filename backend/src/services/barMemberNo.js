// The two numbers a member can have, each given out one at a time and never used twice:
//   Reference no.  REF/0001  when they register on the website
//   Bar member ID  BAM/0001  when they become a member: the Treasurer confirms their membership fee, or added by the office
//
//   createRegistration(args)     — prisma.user.create(args) with the next reference no.
//   createMember(args)           — prisma.user.create(args) with the next Bar member ID (Add member, Excel import)
//   giveBarMemberNo(tx, userId)  — the next Bar member ID, for a registration that has just become a member
import { prisma } from '../lib/prisma.js';

const highest = async (db, field) => (await db.user.aggregate({ _max: { [field]: true } }))._max[field] ?? 0;

/** The next number. Only one at a time (Postgres advisory lock, freed when the transaction ends), so two people never get the same one. */
async function next(tx, field) {
  await tx.$queryRaw`SELECT 1 AS ok FROM pg_advisory_xact_lock(727001)`;
  return (await highest(tx, field)) + 1;
}

const createWith = (field) => (args) => prisma.$transaction(async (tx) => tx.user.create({ ...args, data: { ...args.data, [field]: await next(tx, field) } }));
export const createRegistration = createWith('registrationNo');
export const createMember = createWith('barMemberNo');

/** Keeps a number they already have: registrations from before reference numbers got theirs when they registered. */
export async function giveBarMemberNo(tx, userId) {
  const barMemberNo = await next(tx, 'barMemberNo');
  await tx.user.updateMany({ where: { id: userId, barMemberNo: null }, data: { barMemberNo } });
}

/** The Bar member ID the next new member gets. */
export const nextBarMemberNo = async () => (await highest(prisma, 'barMemberNo')) + 1;
