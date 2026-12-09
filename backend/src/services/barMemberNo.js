// Bar member IDs (BAM/0001, BAM/0002…): each new member gets the next number.
//   createMember(args)  — prisma.user.create(args) with the next number, one at a time
//   nextBarMemberNo()   — the number the next member will get (for the Register page)
import { prisma } from '../lib/prisma.js';

const highest = async (db) => (await db.user.aggregate({ _max: { barMemberNo: true } }))._max.barMemberNo ?? 0;

export const nextBarMemberNo = async (db = prisma) => (await highest(db)) + 1;

export function createMember(args, db = prisma) {
  return db.$transaction(async (tx) => {
    // One numbering at a time (Postgres advisory lock, freed when the transaction ends), so two
    // sign-ups at the same moment never get the same number.
    await tx.$queryRaw`SELECT 1 AS ok FROM pg_advisory_xact_lock(727001)`;
    const barMemberNo = (await highest(tx)) + 1;
    return tx.user.create({ ...args, data: { ...args.data, barMemberNo } });
  });
}
