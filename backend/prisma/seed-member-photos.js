// Member photos seeder — sets the profile photos of the sample members (seed-data/members.js) in a database that
// already has them, without loading the sample data again.
//   npm run db:seed:member-photos
// Changes only User.photoUrl, and only for a member with the same name and enrolment number. A photo uploaded on
// the website is kept. Safe to run again at any time.
import { plainName } from '../src/lib/members.js';
import { prisma } from '../src/lib/prisma.js'; // also loads backend/.env
import { members } from './seed-data/members.js';

async function seedMemberPhotos() {
  const photos = new Map(members.filter((m) => m.photo).map((m) => [m.enrolment, m]));
  const users = await prisma.user.findMany({ where: { enrolmentNo: { in: [...photos.keys()] } }, select: { id: true, name: true, enrolmentNo: true, photoUrl: true } });
  const r = { set: 0, same: 0, own: [], otherName: [] };
  for (const u of users) {
    const m = photos.get(u.enrolmentNo);
    if (plainName(u.name) !== m.name) r.otherName.push(`${u.name} (${u.enrolmentNo})`);
    else if (u.photoUrl === m.photo) r.same++;
    else if (u.photoUrl && !u.photoUrl.startsWith('/images/')) r.own.push(u.name);
    else {
      await prisma.user.update({ where: { id: u.id }, data: { photoUrl: m.photo } });
      r.set++;
    }
  }
  console.log(`\n✓ Member photos: ${r.set} set, ${r.same} already there, ${photos.size - users.length} members not in this database`);
  if (r.own.length) console.log(`  Kept the uploaded photo of: ${r.own.join(', ')}`);
  if (r.otherName.length) console.log(`  Not changed, the name is different: ${r.otherName.join(', ')}`);
}

seedMemberPhotos()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
